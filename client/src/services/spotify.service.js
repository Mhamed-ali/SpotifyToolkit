import { PLAYLIST_IDS } from '../models/Playlist.js';
import { createClientLogger } from '../utils/logger.js';
import { getAccessToken, renewAccessToken } from './auth.service.js';
import { inBatches } from '../utils/batches.js';

const logger = createClientLogger('SpotifyService');

const API = 'https://api.spotify.com/v1';

// Limits set by Spotify's 2026 Web API
const PLAYLIST_PAGE_SIZE = 100;
const LIBRARY_PAGE_SIZE = 50;
const PLAYLIST_BATCH_SIZE = 100;
const LIBRARY_BATCH_SIZE = 40;
const LOOKUP_BATCH_SIZE = 50;
const SEARCH_MAX_LIMIT = 10;

const PARALLEL_REQUESTS = 5;
const MAX_RETRIES = 3;
const FIRST_RETRY_WAIT_MS = 1000;
// Without a limit, a request that never gets an answer would leave the app waiting forever
const REQUEST_TIMEOUT_MS = 30000;
// Longer waits than this are reported to the user instead of leaving the app looking stuck
const MAX_RATE_LIMIT_WAIT_MS = 60000;

const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Sends one request to Spotify. Waits and retries when Spotify asks the app to slow down, and
 * renews an expired access token.
 */
const callSpotify = async (path, { method = 'GET', body } = {}) => {
    const url = path.startsWith('https://') ? path : `${API}${path}`;
    let hasRenewedToken = false;

    for (let attempt = 0; ; attempt++) {
        const backoff = FIRST_RETRY_WAIT_MS * 2 ** attempt;
        const canRetry = attempt < MAX_RETRIES;
        const token = getAccessToken();
        // Stops work that is still running after a logout
        if (!token) throw Object.assign(new Error('You are logged out'), { status: 401 });
        let response;
        try {
            response = await fetch(url, {
                method,
                headers: {
                    Authorization: `Bearer ${token}`,
                    ...(body && { 'Content-Type': 'application/json' })
                },
                ...(body && { body: JSON.stringify(body) }),
                signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
            });
        } catch (err) {
            // A POST may have gone through before the connection dropped, and sending it again would
            // add the songs twice. Callers check the playlist and decide.
            if (!canRetry || method === 'POST') throw err;
            logger.warn(`Network error. Retrying in ${backoff}ms...`, err);
            await wait(backoff);
            continue;
        }

        if (response.status === 401 && !hasRenewedToken) {
            hasRenewedToken = true;
            try {
                await renewAccessToken(token);
                continue;
            } catch (err) {
                logger.warn('Could not renew the Spotify access token', err);
                if (err.status === 401) return response;
                // The login may still be good, so this is not the 401 that Spotify sent
                throw Object.assign(new Error('Your Spotify login could not be renewed'), { status: err.status });
            }
        }

        if (response.status === 429 && canRetry) {
            const retryAfterSeconds = Number(response.headers?.get('Retry-After'));
            const waitMs = retryAfterSeconds > 0 ? retryAfterSeconds * 1000 : backoff;
            if (waitMs > MAX_RATE_LIMIT_WAIT_MS) return response;
            logger.warn(`Rate limit hit. Retrying in ${waitMs}ms...`);
            await wait(waitMs);
            continue;
        }

        // Only reads are repeated: after a server error, a change may or may not have been made
        if (response.status >= 500 && method === 'GET' && canRetry) {
            logger.warn(`Spotify error ${response.status}. Retrying in ${backoff}ms...`);
            await wait(backoff);
            continue;
        }

        return response;
    }
};

/** Sends a request and returns the answer, or throws an error that carries Spotify's `status`. */
const requestJson = async (path, options) => {
    const res = await callSpotify(path, options);
    if (!res.ok) {
        const body = await res.json().catch(() => null);
        const message = body?.error?.message || res.statusText || `Spotify error ${res.status}`;
        throw Object.assign(new Error(message), { status: res.status });
    }
    // Some changes are answered with no content
    return options?.method ? res.json().catch(() => ({})) : res.json();
};

/**
 * Playlist objects now carry their contents under `items` (previously `tracks`).
 * Exposes them as `tracks` so the rest of the app reads one shape for old and new responses.
 */
const normalizePlaylist = (playlist) => {
    if (!playlist?.items || Array.isArray(playlist.items)) return playlist;
    return { ...playlist, tracks: playlist.items };
};

/**
 * Playlist entries now carry the song under `item` (previously `track`, which may now be a boolean).
 */
const normalizePlaylistEntry = (entry) => {
    if (!entry) return entry;
    const legacyTrack = entry.track && typeof entry.track === 'object' ? entry.track : null;
    return { ...entry, track: entry.item ?? legacyTrack };
};

/**
 * Accepts track URIs or bare track IDs. Drops anything Liked Songs cannot hold, such as local files.
 */
const toTrackUris = (uris) => uris
    .map(uri => String(uri).replace(/^spotify:track:/, '').trim())
    .filter(id => id && !id.startsWith('spotify:'))
    .map(id => `spotify:track:${id}`);

// =============================================================================
// Reading the library
// =============================================================================

export const fetchProfile = () => requestJson('/me');

/** Returns `isPartial: true` when Spotify stopped answering before the last page. */
export const fetchUserPlaylists = async () => {
    const first = await requestJson('/me/playlists?limit=50');
    const items = [...(first.items || [])];
    let next = first.next || null;
    let isPartial = false;
    while (next) {
        try {
            const page = await requestJson(next);
            items.push(...(page.items || []));
            next = page.next || null;
        } catch (err) {
            logger.warn('Could not list all playlists', err);
            isPartial = true;
            break;
        }
    }
    return { items: items.filter(Boolean).map(normalizePlaylist), isPartial };
};

export const fetchPlaylist = async (playlistId) => normalizePlaylist(await requestJson(`/playlists/${playlistId}`));

export const fetchPlaylistTracks = async (playlistId, offset = 0, limit = PLAYLIST_PAGE_SIZE) => {
    const page = await requestJson(`/playlists/${playlistId}/items?offset=${offset}&limit=${limit}`);
    return { ...page, items: (page.items || []).map(normalizePlaylistEntry) };
};

export const fetchSavedTracks = (offset = 0, limit = LIBRARY_PAGE_SIZE) =>
    requestJson(`/me/tracks?offset=${offset}&limit=${limit}`);

const isSameEntry = (a, b) => a?.track?.uri === b?.track?.uri && a?.added_at === b?.added_at;

/**
 * Loads a playlist or Liked Songs. Throws if the first page fails. When a later page fails, the
 * rest is still returned, and `missing` says how many of the `total` entries are not in `items`.
 *
 * `known` holds the Liked Songs of an earlier visit. A new song goes to the first page and removing
 * one changes the total, so if both are the same, the known songs are returned (`isKnown: true`).
 */
export const fetchAllTracksForPlaylist = async (playlistId, onProgress = null, known = null) => {
    const isLiked = playlistId === PLAYLIST_IDS.LIKED_SONGS;
    const fetchPage = (offset, limit) =>
        isLiked ? fetchSavedTracks(offset, limit) : fetchPlaylistTracks(playlistId, offset, limit);

    const first = await fetchPage(0, isLiked ? LIBRARY_PAGE_SIZE : PLAYLIST_PAGE_SIZE);
    const pages = [first.items || []];
    const total = first.total ?? pages[0].length;
    // If Spotify returns smaller pages than requested, step by the size it used so no songs are skipped.
    const pageSize = first.limit || (isLiked ? LIBRARY_PAGE_SIZE : PLAYLIST_PAGE_SIZE);
    let loaded = pages[0].length;
    let missing = 0;
    if (known && known.total === total && pages[0].every((entry, i) => isSameEntry(entry, known.items[i]))) {
        return { items: known.items, total, missing: 0, isKnown: true };
    }
    onProgress?.(loaded, total);

    const offsets = [];
    for (let offset = pageSize; offset < total; offset += pageSize) offsets.push(offset);

    for (const group of inBatches(offsets, PARALLEL_REQUESTS)) {
        pages.push(...await Promise.all(group.map(async (offset) => {
            try {
                const { items = [] } = await fetchPage(offset, pageSize);
                loaded += items.length;
                onProgress?.(Math.min(loaded, total), total);
                return items;
            } catch (err) {
                logger.warn(`Could not load the page that starts at ${offset}`, err);
                missing += Math.min(pageSize, total - offset);
                return [];
            }
        })));
    }
    return { items: pages.flat().filter(Boolean), total, missing };
};

/** Reads all of Liked Songs, or throws. */
export const fetchCompleteLikedSongs = async () => {
    const { items, missing } = await fetchAllTracksForPlaylist(PLAYLIST_IDS.LIKED_SONGS);
    if (missing > 0) throw new Error('Spotify did not return all of Liked Songs');
    return { items };
};

/**
 * Reads every entry of a playlist, or throws. Unlike fetchAllTracksForPlaylist, a failed or
 * short page is an error, as is the playlist changing while it is being read.
 */
export const fetchCompletePlaylist = async (playlistId) => {
    const readSnapshot = async () => (await requestJson(`/playlists/${playlistId}?fields=snapshot_id`)).snapshot_id;

    const snapshotId = await readSnapshot();
    const items = [];
    let total;
    do {
        const page = await requestJson(`/playlists/${playlistId}/items?offset=${items.length}&limit=${PLAYLIST_PAGE_SIZE}`);
        total = page.total;
        if (!Number.isInteger(total) || !Array.isArray(page.items) || (page.items.length === 0 && items.length < total)) {
            throw new Error('Spotify did not return the whole playlist');
        }
        items.push(...page.items.map(normalizePlaylistEntry));
    } while (items.length < total);

    if (!snapshotId || items.length !== total || await readSnapshot() !== snapshotId) {
        throw new Error('The playlist changed while it was being read');
    }
    return { items, snapshotId };
};

/**
 * Looks up artists, mainly for their genres. Returns `{ artists, failedIds }`, where `failedIds` are the
 * artists that could not be loaded.
 */
export const fetchArtistsBatch = async (artistIds, onProgress = null) => {
    const ids = [...new Set(artistIds.filter(Boolean))];
    const artists = [];
    const failedIds = [];
    let done = 0;
    for (const group of inBatches(inBatches(ids, LOOKUP_BATCH_SIZE), PARALLEL_REQUESTS)) {
        await Promise.all(group.map(async (batch) => {
            try {
                const answer = await requestJson(`/artists?ids=${batch.join(',')}`);
                artists.push(...(answer.artists || []).filter(Boolean));
            } catch (err) {
                logger.warn('Could not load a group of artists', err);
                failedIds.push(...batch);
            }
            done += batch.length;
            onProgress?.(done, ids.length);
        }));
    }
    return { artists, failedIds };
};

/**
 * Asks Spotify which songs this user can play. An empty `available_markets` list does not answer
 * that, because Spotify may play another copy of the same song ("track relinking").
 * Returns a Map of track id to true or false. A song that Spotify no longer knows cannot be played, and
 * one whose request failed is left out.
 */
export const fetchPlayability = async (trackIds) => {
    const playability = new Map();
    for (const batch of inBatches(trackIds, LOOKUP_BATCH_SIZE)) {
        let tracks;
        try {
            ({ tracks = [] } = await requestJson(`/tracks?ids=${batch.join(',')}&market=from_token`));
        } catch (err) {
            logger.warn('Could not check which songs are playable', err);
            continue;
        }
        // Matched by position: when Spotify plays another copy, the answer carries that copy's id
        batch.forEach((id, idx) => {
            if (tracks[idx] === null) playability.set(id, false);
            else if (typeof tracks[idx]?.is_playable === 'boolean') playability.set(id, tracks[idx].is_playable);
        });
    }
    return playability;
};

/**
 * Searches Spotify's catalog (by ISRC, or by title and artist). `market=from_token` makes Spotify
 * say which results this user can play.
 */
export const searchTracks = async (query, limit = SEARCH_MAX_LIMIT) => {
    const text = String(query || '').trim();
    if (!text) return [];
    const data = await requestJson(
        `/search?type=track&market=from_token&limit=${Math.min(limit, SEARCH_MAX_LIMIT)}&q=${encodeURIComponent(text)}`
    );
    return data?.tracks?.items || [];
};

/** `timeRange` is 'short_term', 'medium_term' or 'long_term'. */
export const fetchTopTracks = async (timeRange, limit = 50) => {
    const data = await requestJson(`/me/top/tracks?time_range=${timeRange}&limit=${limit}`);
    return (data.items || []).map(track => ({ track, added_at: null }));
};

export const fetchTopArtists = async (timeRange, limit = 50) =>
    (await requestJson(`/me/top/artists?time_range=${timeRange}&limit=${limit}`)).items || [];

export const fetchRecentlyPlayed = async (limit = 50) => {
    const data = await requestJson(`/me/player/recently-played?limit=${limit}`);
    return (data.items || []).map(entry => ({ track: entry.track, added_at: entry.played_at || null }));
};

// =============================================================================
// Changing the library
// =============================================================================

export const createPlaylist = async (name, description, isPublic = false) =>
    normalizePlaylist(await requestJson('/me/playlists', {
        method: 'POST',
        body: { name, description, public: isPublic }
    }));

const changeLikedSongs = async (method, trackUris) => {
    for (const batch of inBatches(toTrackUris(trackUris), LIBRARY_BATCH_SIZE)) {
        await requestJson(`/me/library?uris=${batch.map(encodeURIComponent).join(',')}`, { method });
    }
};

export const addTracksToPlaylist = async (playlistId, trackUris) => {
    if (playlistId === PLAYLIST_IDS.LIKED_SONGS) return changeLikedSongs('PUT', trackUris);
    for (const uris of inBatches(trackUris, PLAYLIST_BATCH_SIZE)) {
        await requestJson(`/playlists/${playlistId}/items`, { method: 'POST', body: { uris } });
    }
};

/** Removes every copy of the given songs. */
export const removeTracksFromPlaylist = async (playlistId, trackUris) => {
    if (playlistId === PLAYLIST_IDS.LIKED_SONGS) return changeLikedSongs('DELETE', trackUris);
    for (const batch of inBatches(trackUris, PLAYLIST_BATCH_SIZE)) {
        await requestJson(`/playlists/${playlistId}/items`, {
            method: 'DELETE',
            body: { items: batch.map(uri => ({ uri })) }
        });
    }
};

/**
 * Moves a block of songs within a playlist. This request cannot add or remove songs.
 * Returns the playlist's new snapshot id.
 */
export const movePlaylistItems = async (playlistId, { rangeStart, insertBefore, rangeLength }, snapshotId) => {
    const answer = await requestJson(`/playlists/${playlistId}/items`, {
        method: 'PUT',
        body: {
            range_start: rangeStart,
            insert_before: insertBefore,
            range_length: rangeLength,
            snapshot_id: snapshotId
        }
    });
    return answer.snapshot_id;
};
