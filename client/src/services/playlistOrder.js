import { extractReleaseYear } from '../utils/formatters.js';

const SPOTIFY_MAX_RANGE = 100;

const yearOf = (item) =>
    item._releaseYear ?? (parseInt(extractReleaseYear(item.track?.album?.release_date), 10) || 0);
const addedOf = (item) => item._addedAtMs ?? (Date.parse(item.added_at) || 0);
const lengthOf = (item) => item.track.duration_ms || 0;

// Much faster than localeCompare for thousands of songs
const { compare: compareText } = new Intl.Collator();
const byText = (read) => (a, b) => compareText(read(a) ?? '', read(b) ?? '');
const byNumber = (read) => (a, b) => (read(a) ?? 0) - (read(b) ?? 0);
/** Compares by the first of `comparators` that finds a difference. */
const inTurn = (...comparators) => (a, b) => comparators.reduce((result, compare) => result || compare(a, b), 0);

const COMPARATORS = {
    'title': byText(item => item.track.name),
    'artist': byText(item => item.track.artists?.[0]?.name),
    // Keeps albums together, each artist's oldest first, and their songs in the order of the album
    'album': inTurn(
        byText(({ track }) => (track.album?.artists ?? track.artists)?.[0]?.name),
        byText(({ track }) => track.album?.release_date),
        byText(({ track }) => track.album?.name),
        byNumber(({ track }) => track.disc_number),
        byNumber(({ track }) => track.track_number)
    ),
    'added-desc': (a, b) => addedOf(b) - addedOf(a),
    'added-asc': (a, b) => (addedOf(a) || Infinity) - (addedOf(b) || Infinity) || 0,
    'year-desc': (a, b) => (yearOf(b) || 0) - (yearOf(a) || 0),
    'year-asc': (a, b) => (yearOf(a) || 9999) - (yearOf(b) || 9999),
    'length-asc': (a, b) => lengthOf(a) - lengthOf(b),
    'length-desc': (a, b) => lengthOf(b) - lengthOf(a),
    'pop-desc': (a, b) => (b.track.popularity || 0) - (a.track.popularity || 0)
};

const SHUFFLE = 'shuffle:';

/** A new random order. It is a `sortBy` like the others, so what the user sees is what gets saved. */
export const createShuffle = () => `${SHUFFLE}${Math.random().toString(36).slice(2)}`;
export const isShuffle = (sortBy) => sortBy.startsWith(SHUFFLE);

/** A number from 0 to 2^32 that looks random, but is always the same for the same text. */
const scramble = (text) => {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
    hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
    return (hash ^ (hash >>> 16)) >>> 0;
};

/** Every copy of a song gets a place of its own, so that copies do not end up next to each other. */
const shuffle = (items, sortBy) => {
    const copies = new Map();
    return items
        .map(item => {
            const { uri } = item.track;
            const copy = copies.get(uri) ?? 0;
            copies.set(uri, copy + 1);
            return { item, place: scramble(`${sortBy} ${uri} ${copy}`) };
        })
        .sort((a, b) => a.place - b.place)
        .map(({ item }) => item);
};

/**
 * Returns a sorted copy containing every given item. Entries Spotify returns without
 * track data (e.g. removed from the catalog) go last instead of being dropped.
 */
export const sortTrackItems = (items, sortBy) => {
    const compare = COMPARATORS[sortBy];
    if (!compare && !isShuffle(sortBy)) return [...items];
    const songs = items.filter(i => i?.track);
    return [
        ...(compare ? songs.sort(compare) : shuffle(songs, sortBy)),
        ...items.filter(i => !i?.track)
    ];
};

/** Positions (into `values`) of one longest increasing subsequence. */
const longestIncreasingRun = (values) => {
    const tails = [];
    const previous = new Array(values.length).fill(-1);
    values.forEach((value, i) => {
        let lo = 0;
        let hi = tails.length;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (values[tails[mid]] < value) lo = mid + 1;
            else hi = mid;
        }
        if (lo > 0) previous[i] = tails[lo - 1];
        tails[lo] = i;
    });
    const run = new Set();
    for (let i = tails[tails.length - 1] ?? -1; i !== -1; i = previous[i]) run.add(i);
    return run;
};

/**
 * Plans the "move" requests that turn the current order into the target order.
 * `targetOrder` lists current positions in their desired sequence, so duplicate songs stay
 * distinct. Songs already in the right relative order are left alone to save requests.
 */
export const planReorderMoves = (targetOrder) => {
    const staysPut = new Set(
        [...longestIncreasingRun(targetOrder)].map(i => targetOrder[i])
    );
    const current = targetOrder.map((_, i) => i);
    const moves = [];

    let i = 0;
    while (i < targetOrder.length) {
        if (staysPut.has(targetOrder[i])) {
            i++;
            continue;
        }
        const rangeStart = current.indexOf(targetOrder[i]);
        const insertBefore = i === 0 ? 0 : current.indexOf(targetOrder[i - 1]) + 1;

        // Neighbours that travel together can share one request
        let rangeLength = 1;
        while (
            rangeLength < SPOTIFY_MAX_RANGE &&
            i + rangeLength < targetOrder.length &&
            !staysPut.has(targetOrder[i + rangeLength]) &&
            current[rangeStart + rangeLength] === targetOrder[i + rangeLength]
        ) {
            rangeLength++;
        }

        if (insertBefore !== rangeStart) {
            moves.push({ rangeStart, insertBefore, rangeLength });
            const block = current.splice(rangeStart, rangeLength);
            current.splice(insertBefore > rangeStart ? insertBefore - rangeLength : insertBefore, 0, ...block);
        }
        i += rangeLength;
    }
    return moves;
};

const uriOf = (item) => item?.track?.uri ?? null;

const sameSequence = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);

// The app does not keep entries that Spotify returns without a song
const sameSongs = (loadedItems, fullItems) =>
    sameSequence(
        loadedItems.map(uriOf).sort(),
        fullItems.map(uriOf).filter(Boolean).sort()
    );

/**
 * Saves a sort order to a Spotify playlist without ever removing a song.
 *
 * The order is computed from a fresh, complete read of the playlist (never from the filtered
 * view), and is applied only with Spotify's "move" request, which cannot add or delete songs.
 * If a request fails midway the playlist is partly sorted but still whole.
 *
 * Throws before writing anything if the playlist cannot be read completely.
 *
 * @returns {{ status: 'saved' | 'not-fully-loaded' | 'incomplete', items: Array | null, error?: any }}
 *   - saved: Spotify was re-read and has the new order (`items`)
 *   - not-fully-loaded: nothing was written, because the app's copy differs from Spotify's (`items`)
 *   - incomplete: some moves were not applied or could not be confirmed
 */
export const savePlaylistOrder = async ({ provider, playlistId, loadedItems, sortBy, backup, onProgress }) => {
    const { items, snapshotId } = await provider.fetchCompletePlaylist(playlistId);
    if (!sameSongs(loadedItems, items)) {
        return { status: 'not-fully-loaded', items };
    }

    const positions = new Map(items.map((item, i) => [item, i]));
    const sorted = sortTrackItems(items, sortBy);
    const moves = planReorderMoves(sorted.map(item => positions.get(item)));

    // Throws if it cannot save, which stops here with nothing changed
    if (moves.length > 0) backup?.(items);

    try {
        let snapshot = snapshotId;
        for (let i = 0; i < moves.length; i++) {
            snapshot = await provider.movePlaylistItems(playlistId, moves[i], snapshot);
            onProgress?.(i + 1, moves.length);
        }
        const after = await provider.fetchCompletePlaylist(playlistId);
        if (!sameSequence(after.items.map(uriOf), sorted.map(uriOf))) {
            return { status: 'incomplete', items: after.items };
        }
        return { status: 'saved', items: after.items };
    } catch (error) {
        return { status: 'incomplete', items: null, error };
    }
};
