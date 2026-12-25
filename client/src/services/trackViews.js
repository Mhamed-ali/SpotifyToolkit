import { sortTrackItems } from './playlistOrder.js';
import { isLikedSongs } from '../models/Playlist.js';
import { comparePlaylistTracks, isTrackUnplayableOrLocal } from './analysis.utils.js';
import { findCorrection } from './arabicCorrections.js';
import { countryOf } from './countries.js';
import { ArabicDetector } from './filters/ArabicDetector.js';
import { toDay } from '../utils/formatters.js';

/** Marks each song as Arabic or not, and why. What the user said about a song comes first. */
export const markArabic = (tracks, { strictMode, genreMap, corrections }) => tracks.map(item => {
    const correction = findCorrection(corrections, item.track);
    if (correction !== undefined) {
        return { ...item, _isArabic: correction, _arabicReason: correction ? 'Marked Arabic by you' : 'Marked not Arabic by you' };
    }
    const reason = ArabicDetector.detectTrack(item, { strictMode, genreMap });
    return { ...item, _isArabic: Boolean(reason), _arabicReason: reason };
});

/**
 * One row per song, although it may be in several playlists. `sourcePlaylists` names all of them,
 * `_instances` holds every copy, and `_addedAtMs` is when the first of them was added.
 */
export const mergeCopies = (tracks) => {
    const rows = new Map();
    tracks.forEach(item => {
        const key = item.track.id || item.track.uri;
        const row = rows.get(key);
        if (!row) {
            rows.set(key, { ...item, sourcePlaylists: [item.sourcePlaylist.name], _instances: [item] });
            return;
        }
        row._instances.push(item);
        if (item._addedAtMs > 0 && (item._addedAtMs < row._addedAtMs || !row._addedAtMs)) row._addedAtMs = item._addedAtMs;
        if (!row.sourcePlaylists.includes(item.sourcePlaylist.name)) row.sourcePlaylists.push(item.sourcePlaylist.name);
    });
    return [...rows.values()];
};

/**
 * The same rows, with the day the user added each song first. Songs that only others added, such as those
 * in a playlist the user follows, get no date. `isMine(copy)` says which copies the user added.
 */
export const withOwnDates = (rows, isMine) => rows.map(row => {
    const days = (row._instances ?? [row]).filter(isMine).map(copy => copy._addedAtMs).filter(at => at > 0);
    return { ...row, _addedAtMs: days.length > 0 ? Math.min(...days) : 0 };
});

/** The Liked Songs that are in no other playlist of the user. `isOwn(playlist)` says which are theirs. */
export const findUnsorted = (tracks, isOwn) => {
    const liked = tracks.filter(item => isLikedSongs(item.sourcePlaylist));
    const sorted = tracks.filter(item => !isLikedSongs(item.sourcePlaylist) && isOwn(item.sourcePlaylist));
    return comparePlaylistTracks(liked, sorted, 'diff');
};

/**
 * The songs under the playlist they are in, as `{ playlist, tracks }`. The playlists are in the order of
 * `playlists`, and the songs keep theirs.
 */
export const groupByPlaylist = (tracks, playlists) => {
    const groups = new Map();
    tracks.forEach(item => {
        const { sourcePlaylist } = item;
        if (!groups.has(sourcePlaylist.id)) groups.set(sourcePlaylist.id, { playlist: sourcePlaylist, tracks: [] });
        groups.get(sourcePlaylist.id).tracks.push(item);
    });
    const places = new Map(playlists.map(({ id }, i) => [id, i]));
    return [...groups.values()].sort((a, b) => places.get(a.playlist.id) - places.get(b.playlist.id));
};

export const NO_FILTERS = {
    search: '',
    arabicView: 'arabic', // 'arabic' | 'other', in Arabic songs only
    artist: null,
    includeCollabs: false,
    decade: null,
    genreId: null,
    country: null, // a code such as 'EG', or UNKNOWN_COUNTRY
    popularity: null, // the start of a band from popularityBand
    onlyUnavailable: false,
    day: null, // such as '2026-12-24', within the period of `added`
    added: 'any' // 'any' | 'this-year' | a number of days such as '30d' | a year or month such as '2024' or '2024-05'
};

export const ADDED_OPTIONS = [
    { value: 'any', label: 'Added any time' },
    { value: '30d', label: 'Added in the last 30 days' },
    { value: '90d', label: 'Added in the last 3 months' },
    { value: '180d', label: 'Added in the last 6 months' },
    { value: '365d', label: 'Added in the last 12 months' },
    { value: 'this-year', label: 'Added this year' }
];

const DAY_MS = 24 * 60 * 60 * 1000;

const wasAddedIn = (addedAtMs, added, now) => {
    if (added === 'any') return true;
    if (!addedAtMs) return false;
    if (added.endsWith('d')) return now - addedAtMs <= parseInt(added, 10) * DAY_MS;
    const start = added === 'this-year' ? String(new Date(now).getFullYear()) : added;
    return toDay(new Date(addedAtMs)).startsWith(start);
};

/** The songs that were added in a period, which is a value of `filters.added`. */
export const addedDuring = (tracks, added, now = Date.now()) =>
    (added === 'any' ? tracks : tracks.filter(item => wasAddedIn(item._addedAtMs, added, now)));

/** How many songs were added in each year, from the first to the last, with the empty years between. */
export const countByYearAdded = (tracks) => {
    const counts = new Map();
    tracks.filter(item => item._addedAtMs > 0).forEach(item => {
        const year = new Date(item._addedAtMs).getFullYear();
        counts.set(year, (counts.get(year) || 0) + 1);
    });
    if (counts.size === 0) return [];
    const first = Math.min(...counts.keys());
    const last = Math.max(...counts.keys());
    return Array.from({ length: last - first + 1 }, (_, i) => ({ year: first + i, count: counts.get(first + i) || 0 }));
};

const BAND_SIZE = 20;

/** Where the popularity of a song belongs: 0, 20, 40, 60 or 80. Null when Spotify did not share it. */
export const popularityBand = ({ popularity }) =>
    (Number.isFinite(popularity) ? Math.min(80, Math.floor(popularity / BAND_SIZE) * BAND_SIZE) : null);

/** The band in numbers, such as "20 to 39". */
export const describeBand = (band) => `${band} to ${band === 80 ? 100 : band + BAND_SIZE - 1}`;

const matchesSearch = ({ track, _arabicReason, sourcePlaylist, sourcePlaylists }, query) => [
    track.name,
    ...(track.artists || []).map(a => a.name),
    track.album?.name,
    _arabicReason,
    ...(sourcePlaylists || [sourcePlaylist?.name])
].join(' ').toLowerCase().includes(query);

/**
 * The songs that pass the filters, sorted. `genreTracks` is the genre bucket the user chose, or null, and
 * `countryMap` is only needed for a country.
 */
export const filterTracks = (tracks, { filters, genreTracks, countryMap, isArabicView, sortBy, now = Date.now() }) => {
    const query = filters.search.trim().toLowerCase();
    const genreKeys = genreTracks && new Set(genreTracks.map(item => item._selectionKey));

    return sortTrackItems(tracks.filter(item => {
        if (isArabicView && item._isArabic !== (filters.arabicView === 'arabic')) return false;
        if (filters.onlyUnavailable && !isTrackUnplayableOrLocal(item)) return false;
        if (genreKeys && !genreKeys.has(item._selectionKey)) return false;
        if (filters.artist) {
            const artists = item.track.artists || [];
            const considered = filters.includeCollabs ? artists : artists.slice(0, 1);
            if (!considered.some(a => a.name === filters.artist)) return false;
        }
        if (filters.decade !== null && Math.floor(item._releaseYear / 10) * 10 !== filters.decade) return false;
        if (filters.country !== null && countryOf(item, countryMap) !== filters.country) return false;
        if (filters.popularity !== null && popularityBand(item.track) !== filters.popularity) return false;
        if (!wasAddedIn(item._addedAtMs, filters.added, now)) return false;
        if (filters.day !== null && !wasAddedIn(item._addedAtMs, filters.day, now)) return false;
        return !query || matchesSearch(item, query);
    }), sortBy);
};
