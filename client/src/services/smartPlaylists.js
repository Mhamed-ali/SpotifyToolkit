import { splitByGenre } from './analysis.utils.js';
import {
    ADDED_OPTIONS, NO_FILTERS, describeBand, filterTracks, findUnsorted, markArabic, mergeCopies, withOwnDates
} from './trackViews.js';
import { describeDate } from '../utils/formatters.js';

/**
 * Smart playlists: normal playlists on Spotify, with a rule that this browser remembers. The rule
 * is the view that the user saved: a tool, its filters, and the playlists it looked at.
 *
 * A rule is `{ id, playlistId, playlistName, workflow, filters, scope, scopeName, seen, updatedAt }`.
 * `scope` is a list of playlist ids, or null for the whole library. `seen` holds the ids of all songs
 * the rule has added, so that a song the user takes out of the playlist does not come back.
 */

export const rulesKey = (userId) => `toolkit_smart_${userId}`;

/** The tools whose lists can be saved as a rule. */
const SMART_WORKFLOWS = ['songs', 'arabic', 'insights', 'unsorted'];

/**
 * Whether a view can be a rule. Countries are only looked up when the user opens them, so a rule would not
 * find new songs, and to a day in the past no songs are added.
 */
export const canBeRule = (workflow, filters) =>
    SMART_WORKFLOWS.includes(workflow) && filters.country === null && filters.day === null;

const isRule = (rule) =>
    [rule?.id, rule?.playlistId, rule?.playlistName, rule?.scopeName].every(value => typeof value === 'string') &&
    SMART_WORKFLOWS.includes(rule.workflow) &&
    (rule.scope === null || Array.isArray(rule.scope)) &&
    Array.isArray(rule.seen);

/** Entries that are damaged, or that a later version wrote, are left out. */
export const loadRules = (userId, storage = localStorage) => {
    try {
        const saved = JSON.parse(storage.getItem(rulesKey(userId)));
        return Array.isArray(saved)
            ? saved.filter(isRule).map(rule => ({ ...rule, filters: { ...NO_FILTERS, ...rule.filters } }))
            : [];
    } catch {
        return [];
    }
};

/** Throws if the browser cannot save them. */
export const saveRules = (userId, rules, storage = localStorage) => {
    storage.setItem(rulesKey(userId), JSON.stringify(rules));
};

const idOf = (item) => item.track.id || item.track.uri;

export const createRule = ({ playlist, workflow, filters, scope, scopeName, items }, now = new Date()) => ({
    id: playlist.id,
    playlistId: playlist.id,
    playlistName: playlist.name,
    workflow,
    filters,
    scope,
    scopeName,
    seen: [...new Set(items.map(idOf))],
    updatedAt: now.toISOString()
});

/** The rule after `items` were added to its playlist. */
export const markUpdated = (rule, items, now = new Date()) => ({
    ...rule,
    seen: [...new Set([...rule.seen, ...items.map(idOf)])],
    updatedAt: now.toISOString()
});

/** The rule after an update was undone, which took the songs with these `uris` out of its playlist again. */
export const markUndone = (rule, uris) => {
    const undone = new Set(uris.map(uri => uri.split(':')[2]));
    return { ...rule, seen: rule.seen.filter(id => !undone.has(id)) };
};

/**
 * The songs that fit the rule and are not in its playlist yet. `songs` maps playlist ids to their
 * songs, `detection` is what markArabic needs, and `genreGuesses` comes from guessGenres.
 * `isMine(copy)` says which copies the user added, because Insights looks at those days only. For
 * playlists of others it looks at the days of everybody.
 */
export const findNewSongs = (rule, { songs, detection, genreGuesses, canEdit, isMine, now }) => {
    const inPlaylist = new Set((songs[rule.playlistId] || []).map(idOf));
    const seen = new Set(rule.seen);
    const sources = Object.entries(songs)
        .filter(([id]) => id !== rule.playlistId && (rule.scope === null || rule.scope.includes(id)))
        .flatMap(([, items]) => items);

    const candidates = rule.workflow === 'unsorted' ? findUnsorted(sources, canEdit) : sources;
    const merged = mergeCopies(markArabic(candidates, detection));
    const isOnlyOfOthers = !sources.some(item => canEdit(item.sourcePlaylist));
    const rows = rule.workflow === 'insights' && !isOnlyOfOthers ? withOwnDates(merged, isMine) : merged;
    const genre = rule.filters.genreId &&
        splitByGenre(rows, detection.genreMap, genreGuesses).find(bucket => bucket.id === rule.filters.genreId);

    return filterTracks(rows, {
        filters: rule.filters,
        genreTracks: genre ? genre.tracks : null,
        isArabicView: rule.workflow === 'arabic',
        sortBy: 'default',
        now
    }).filter(item => !item.track.is_local && !inPlaylist.has(idOf(item)) && !seen.has(idOf(item)));
};

/** The rule in words, such as "Arabic songs, added this year, from All songs". */
export const describeRule = ({ workflow, filters, scopeName }, genreName = null) => {
    const kind = {
        arabic: filters.arabicView === 'other' ? 'Songs that are not Arabic' : 'Arabic songs',
        unsorted: 'Liked songs in no playlist'
    }[workflow] ?? 'Songs';
    const added = ADDED_OPTIONS.find(option => option.value === filters.added)?.label ?? `Added in ${describeDate(filters.added)}`;
    return [
        kind,
        genreName && `genre ${genreName}`,
        filters.artist && `by ${filters.artist}`,
        filters.decade !== null && `from the ${filters.decade}s`,
        filters.popularity !== null && `popularity ${describeBand(filters.popularity)}`,
        filters.onlyUnavailable && 'unavailable only',
        filters.search.trim() && `matching "${filters.search.trim()}"`,
        filters.added !== 'any' && added.charAt(0).toLowerCase() + added.slice(1),
        workflow !== 'unsorted' && `from ${scopeName}`
    ].filter(Boolean).join(', ');
};
