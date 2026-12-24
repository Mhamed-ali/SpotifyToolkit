import { matchGenre } from './genres.js';
import { extractReleaseYear } from '../utils/formatters.js';
import { normalizeText, normalizeTitle } from '../utils/textMatch.js';

/**
 * Pure helper to rank top artists from a track list (primary only or including collaborations).
 */
export const calculateTopArtists = (tracks = [], includeCollabs = false) => {
    if (!tracks || tracks.length === 0) return [];

    const artistCounts = {};
    tracks.forEach(item => {
        if (!item?.track?.artists) return;

        if (includeCollabs) {
            item.track.artists.forEach(artist => {
                if (artist?.name) {
                    artistCounts[artist.name] = (artistCounts[artist.name] || 0) + 1;
                }
            });
        } else {
            const primaryArtist = item.track.artists[0]?.name;
            if (primaryArtist) {
                artistCounts[primaryArtist] = (artistCounts[primaryArtist] || 0) + 1;
            }
        }
    });

    return Object.entries(artistCounts)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);
};

/** Counts songs per release decade, newest first. Songs without a release date are left out. */
export const countByDecade = (tracks = []) => {
    const counts = new Map();
    tracks.forEach(item => {
        const year = parseInt(extractReleaseYear(item?.track?.album?.release_date), 10);
        if (!year) return;
        const decade = Math.floor(year / 10) * 10;
        counts.set(decade, (counts.get(decade) || 0) + 1);
    });
    return [...counts].map(([decade, count]) => ({ decade, count })).sort((a, b) => b.decade - a.decade);
};

const average = (numbers) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;

/** Total length, share of explicit songs, and average popularity (null when Spotify gave none). */
export const calculatePlaylistStats = (tracks = []) => {
    const songs = tracks.map(item => item?.track).filter(Boolean);
    const popularities = songs.map(t => t.popularity).filter(Number.isFinite);
    const totalMinutes = Math.floor(songs.reduce((sum, t) => sum + (t.duration_ms || 0), 0) / 60000);
    const hours = Math.floor(totalMinutes / 60);

    return {
        duration: hours > 0 ? `${hours} hr ${totalMinutes % 60} min` : `${totalMinutes} min`,
        explicitPercent: songs.length > 0 ? Math.round((songs.filter(t => t.explicit).length / songs.length) * 100) : 0,
        avgPopularity: popularities.length > 0 ? Math.round(average(popularities)) : null
    };
};

/**
 * Detects whether a track item is a local file or one Spotify says this user cannot play.
 */
export const isTrackUnplayableOrLocal = (item) => {
    const t = item?.track;
    if (!t) return true;
    if (t.is_local === true) return true;
    if (t.is_playable === false) return true;
    if (!t.id && !t.uri) return true;
    return false;
};

/**
 * An empty country list means a song may be unavailable, but Spotify often plays another copy of
 * it. These songs must be checked with `fetchPlayability` before the app calls them unavailable.
 */
export const needsPlayabilityCheck = (track) =>
    Boolean(track?.id) &&
    typeof track.is_playable !== 'boolean' &&
    Array.isArray(track.available_markets) &&
    track.available_markets.length === 0;

// normalizeTitle drops "(Live ...)", but a live version is a different recording
const isLiveVersion = (str = '') => /[([]\s*live\b/i.test(String(str));

const extractCoreReplacementTitle = (str = '') => {
    const stripped = String(str)
        .toLowerCase()
        .replace(/\s*[([].*$/, '')
        .replace(/\s+-\s+.*$/, '')
        .replace(/^(?:اغنية|أغنية|اغنيه|مهرجان)\s+/i, '');
    return normalizeText(stripped) || normalizeTitle(str);
};

const sanitizeSpotifySearchQuery = (str = '') =>
    String(str)
        .replace(/[()[\]"':\-–—/\\]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

/**
 * Multi-Tier Replacement Matcher for Unavailable / Locked Tracks:
 * Given a dead/locked track item and a pool of candidate tracks (either library `{ track }` items
 * from Stage 1 or raw Spotify track objects from Stage 2 ISRC / Stage 3 Fuzzy Search),
 * returns the highest-confidence playable replacement track. `isExact` is true only for the same
 * recording (ISRC), or the same title and artist within 3 seconds. Anything else needs the user's approval.
 */
export const findBestPlayableReplacement = (deadItem, candidates = [], defaultSourceLabel = 'Spotify Search') => {
    const deadTrack = deadItem?.track || deadItem;
    if (!deadTrack || !deadTrack.name) return null;

    const deadId = deadTrack.id || '';
    const deadUri = deadTrack.uri || '';
    const deadIsrc = deadTrack.external_ids?.isrc || null;
    const deadNormTitle = normalizeTitle(deadTrack.name);
    const deadCoreTitle = extractCoreReplacementTitle(deadTrack.name);
    const deadPrimaryArtist = normalizeText(deadTrack.artists?.[0]?.name || '');
    const deadAllArtists = Array.from(
        new Set((deadTrack.artists || []).map(a => normalizeText(a?.name || '')).filter(Boolean))
    );
    const deadDuration = Number(deadTrack.duration_ms) || 0;

    if (!deadNormTitle) return null;

    let bestMatch = null;

    for (const rawCand of candidates) {
        const candTrack = rawCand?.track || rawCand;
        if (!candTrack || !candTrack.id || !candTrack.uri) continue;
        if (candTrack.id === deadId || candTrack.uri === deadUri) continue;
        if (isTrackUnplayableOrLocal({ track: candTrack })) continue;

        const candIsrc = candTrack.external_ids?.isrc || null;
        const candNormTitle = normalizeTitle(candTrack.name);
        const candCoreTitle = extractCoreReplacementTitle(candTrack.name);
        const candPrimaryArtist = normalizeText(candTrack.artists?.[0]?.name || '');
        const candAllArtists = (candTrack.artists || [])
            .map(a => normalizeText(a?.name || ''))
            .filter(Boolean);
        const candDuration = Number(candTrack.duration_ms) || 0;
        const hasDurations = deadDuration > 0 && candDuration > 0;
        const durationDiff = hasDurations ? Math.abs(candDuration - deadDuration) : 0;
        const isSameVersion = isLiveVersion(candTrack.name) === isLiveVersion(deadTrack.name);

        const isExactTitle = candNormTitle === deadNormTitle;
        const isCoreTitleMatch = Boolean(deadCoreTitle && candCoreTitle && candCoreTitle === deadCoreTitle);
        const isContainedCoreTitle = Boolean(
            deadCoreTitle.length >= 4 &&
            candCoreTitle.length >= 4 &&
            (deadCoreTitle.includes(candCoreTitle) || candCoreTitle.includes(deadCoreTitle))
        );

        const primaryMatches = Boolean(deadPrimaryArtist && candPrimaryArtist === deadPrimaryArtist);
        const sharedArtist = candAllArtists.some(ca =>
            deadAllArtists.some(da =>
                ca === da || (ca.length >= 4 && da.length >= 4 && (da.includes(ca) || ca.includes(da)))
            )
        );

        let tier = 0;
        let bonus = 0;
        let matchReason = defaultSourceLabel;

        // Tier 3: Exact ISRC studio master match
        if (deadIsrc && candIsrc && deadIsrc === candIsrc) {
            tier = 3;
            matchReason = defaultSourceLabel === 'Library Cache'
                ? 'Playable in Library (ISRC)'
                : 'Exact ISRC Master Match';
        } else if (isExactTitle && isSameVersion && primaryMatches && hasDurations && durationDiff <= 3000) {
            // Tier 2: Exact normalized title, not live vs studio, + primary artist + duration within ±3s
            tier = 2;
            matchReason = defaultSourceLabel === 'Library Cache'
                ? 'Playable Copy in Your Library'
                : 'Exact Title, Artist & Duration (±3s)';
        } else if ((isExactTitle || isCoreTitleMatch || isContainedCoreTitle) && (primaryMatches || sharedArtist)) {
            // Tier 1: Same/shared artist with exact, core, or contained title
            tier = 1;
            if (isExactTitle && isSameVersion && hasDurations && durationDiff <= 5000) {
                bonus = 200;
                matchReason = defaultSourceLabel === 'Library Cache'
                    ? 'Playable Copy in Your Library'
                    : 'Title & Artist Match (±5s)';
            } else {
                const matchedArtistDisplay = candTrack.artists?.[0]?.name || '';
                matchReason = defaultSourceLabel === 'Library Cache'
                    ? 'Playable Copy in Your Library'
                    : matchedArtistDisplay
                        ? `Same Artist & Title (${matchedArtistDisplay})`
                        : 'Same Artist & Title Match';
            }
        } else if ((isExactTitle || isCoreTitleMatch) && deadCoreTitle.length >= 3) {
            // Tier 0.5: Exact/Core Title match by an alternative/original artist when the dead uploader is delisted
            const allowInLibrary = isExactTitle && durationDiff <= 2500;
            const allowInSearch = defaultSourceLabel !== 'Library Cache' && durationDiff <= 15000;
            if (allowInLibrary || allowInSearch) {
                tier = 0.5;
                const altArtistDisplay = candTrack.artists?.[0]?.name || 'Spotify';
                matchReason = durationDiff <= 3000
                    ? `Same Title & Duration (${altArtistDisplay})`
                    : `Alternative Version (${altArtistDisplay})`;
            }
        }

        if (tier > 0) {
            const pop = Number(candTrack.popularity) || 0;
            const score = tier * 1000 + bonus + pop - Math.round(durationDiff / 100);
            if (!bestMatch || score > bestMatch.score) {
                bestMatch = {
                    track: candTrack,
                    matchReason,
                    tier,
                    isExact: tier >= 2,
                    score,
                    durationDiffMs: durationDiff
                };
            }
        }
    }

    return bestMatch;
};

/**
 * Stage 1 (0 API Calls): Cross-matches dead/locked tracks in `scopeTracks` against a pool of
 * playable tracks already cached in the user's library.
 */
export const matchLocalLibraryReplacements = (scopeTracks = [], candidatePool = []) => {
    const deadItems = (scopeTracks || []).filter(
        item => isTrackUnplayableOrLocal(item) && !item?.track?.is_local && item?.track?.id
    );
    if (deadItems.length === 0) return {};

    const playablePool = (candidatePool || []).filter(item => !isTrackUnplayableOrLocal(item));
    if (playablePool.length === 0) return {};

    const matched = {};
    deadItems.forEach(deadItem => {
        const tid = deadItem.track.id;
        const found = findBestPlayableReplacement(deadItem, playablePool, 'Library Cache');
        if (found) {
            matched[tid] = found;
        }
    });
    return matched;
};

/**
 * Chain-of-Responsibility + Dependency Inversion (Stage 2 ISRC -> Stage 3 Multi-Pass Free-Text & Core Title):
 * Resolves a playable replacement for a single dead track using an injected `searchTracksFn(query, limit)`.
 */
export const resolveSpotifyTrackReplacement = async (deadItem, searchTracksFn) => {
    const t = deadItem?.track || deadItem;
    if (!t || !t.name || typeof searchTracksFn !== 'function') return null;

    // Stage 2: Exact ISRC master recording lookup
    const isrc = t.external_ids?.isrc;
    if (isrc) {
        try {
            const isrcCandidates = await searchTracksFn(`isrc:${isrc}`, 10);
            const isrcMatch = findBestPlayableReplacement(deadItem, isrcCandidates, 'Spotify ISRC');
            if (isrcMatch) return isrcMatch;
        } catch (_) {
            // Fall through to Stage 3 Multi-Pass Search
        }
    }

    // Stage 3: Multi-Pass Free-Text & Core-Title Search (avoids unescaped '-' NOT operator & includes co-artists)
    try {
        const cleanTitle = sanitizeSpotifySearchQuery(t.name);
        const coreSearchTitle = sanitizeSpotifySearchQuery(
            String(t.name)
                .replace(/\s*[([].*$/, '')
                .replace(/\s+-\s+.*$/, '')
                .replace(/^(?:اغنية|أغنية|اغنيه|مهرجان)\s+/i, '')
        ) || cleanTitle;

        const artistList = (t.artists || []).map(a => sanitizeSpotifySearchQuery(a?.name || '')).filter(Boolean);
        const allArtistsQuery = artistList.slice(0, 3).join(' ');
        const primaryQuery = allArtistsQuery ? `${cleanTitle} ${allArtistsQuery}` : cleanTitle;

        const collectedCandidates = [];
        const primaryCandidates = await searchTracksFn(primaryQuery, 10);
        if (Array.isArray(primaryCandidates)) {
            collectedCandidates.push(...primaryCandidates);
        }

        const initialMatch = findBestPlayableReplacement(deadItem, collectedCandidates, 'Spotify Search');
        if (initialMatch && initialMatch.tier >= 1) {
            return initialMatch;
        }

        // Fallback pass: if title had suffixes/prefixes or multiple collaborators (e.g., sponsor in artists[0]),
        // or if the cover uploader was delisted and only core title matches exist on Spotify
        const fallbackQueries = new Set();
        if (artistList.length > 1) {
            fallbackQueries.add(`${coreSearchTitle} ${artistList.slice(1, 3).join(' ')}`);
        }
        if (coreSearchTitle !== primaryQuery) {
            fallbackQueries.add(coreSearchTitle);
        }

        for (const fbQuery of fallbackQueries) {
            const fbCandidates = await searchTracksFn(fbQuery, 10);
            if (Array.isArray(fbCandidates)) {
                collectedCandidates.push(...fbCandidates);
            }
            const fbMatch = findBestPlayableReplacement(deadItem, collectedCandidates, 'Spotify Search');
            if (fbMatch && fbMatch.tier >= 1) {
                return fbMatch;
            }
        }

        return findBestPlayableReplacement(deadItem, collectedCandidates, 'Spotify Search');
    } catch (_) {
        return null;
    }
};

/**
 * Sorts a track into a genre family, using the Spotify genres of its artists and Arabic detection.
 * Returns 'unknown' when Spotify has no genres for any of its artists.
 */
const classifyGenreBucket = (item, genreMap = new Map()) => {
    if (item?._isArabic) return 'arabic';
    const genres = (item?.track?.artists || []).flatMap(a => genreMap.get(a?.id) || a?.genres || []);
    return matchGenre(genres);
};

const GENRE_BUCKETS = {
    arabic: { name: 'Arabic & MENA', playlistTitle: 'Arabic & MENA Mix' },
    hiphop: { name: 'Hip-Hop & R&B', playlistTitle: 'Hip-Hop & R&B Mix' },
    pop: { name: 'Pop & Dance', playlistTitle: 'Pop & Dance Mix' },
    rock: { name: 'Rock & Indie', playlistTitle: 'Rock & Indie Mix' },
    electronic: { name: 'Electronic & House', playlistTitle: 'Electronic & House Mix' },
    chill: { name: 'Chill, Acoustic & Other', playlistTitle: 'Chill & Acoustic Mix' },
    unknown: { name: 'Unknown Genre', playlistTitle: 'Unknown Genre Mix' }
};

/** The name of a genre family from splitByGenre, or null. */
export const genreNameOf = (id) => GENRE_BUCKETS[id?.replace('gen-', '')]?.name ?? null;

/** Groups tracks into genre families, with the size of each. */
export const splitByGenre = (tracks = [], genreMap = new Map()) => {
    const groups = Object.fromEntries(Object.keys(GENRE_BUCKETS).map(key => [key, []]));
    tracks.forEach(item => groups[classifyGenreBucket(item, genreMap)].push(item));
    return Object.entries(GENRE_BUCKETS).map(([key, bucket]) => ({
        id: `gen-${key}`,
        ...bucket,
        tracks: groups[key],
        count: groups[key].length,
        pct: Math.round((groups[key].length / Math.max(1, tracks.length)) * 100)
    }));
};

/**
 * Normalized track comparison key (by Spotify ID/URI or normalized title + primary artist).
 */
const getTrackCompareIdentity = (item) => {
    const t = item?.track;
    if (!t) return '';
    const title = (t.name || '').toLowerCase().trim();
    const artist = (t.artists?.[0]?.name || '').toLowerCase().trim();
    if (title && artist) return `${title}::${artist}`;
    return t.id || t.uri || '';
};

/**
 * Compares two playlist track arrays:
 * - 'diff' (A - B): Tracks in A that are NOT in B
 * - 'shared' (A ∩ B): Tracks in BOTH A and B
 * - 'union' (A ∪ B): Combined deduplicated union of A and B
 */
export const comparePlaylistTracks = (tracksA = [], tracksB = [], operation = 'diff') => {
    const keysB = new Set(tracksB.map(getTrackCompareIdentity).filter(Boolean));
    const seen = new Set();

    if (operation === 'diff') {
        return tracksA.filter(item => {
            const k = getTrackCompareIdentity(item);
            if (!k || keysB.has(k) || seen.has(k)) return false;
            seen.add(k);
            return true;
        });
    }

    if (operation === 'shared') {
        return tracksA.filter(item => {
            const k = getTrackCompareIdentity(item);
            if (!k || !keysB.has(k) || seen.has(k)) return false;
            seen.add(k);
            return true;
        });
    }

    // 'union' (A ∪ B)
    const combined = [];
    [...tracksA, ...tracksB].forEach(item => {
        const k = getTrackCompareIdentity(item);
        if (!k || seen.has(k)) return;
        seen.add(k);
        combined.push(item);
    });
    return combined;
};
