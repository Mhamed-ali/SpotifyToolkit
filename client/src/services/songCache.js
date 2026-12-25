/**
 * Remembers the songs of playlists in this browser, so that the app does not load them from Spotify
 * again while nothing changed. Uses IndexedDB, because localStorage is too small for thousands of
 * songs. Without IndexedDB, or when it fails, nothing is remembered and everything is loaded.
 */
const DATABASE = 'toolkit_songs';
const STORE = 'playlists';
const PLAYABILITY = 'playability';
// Spotify does not say when a song stops playing or gets more popular, so loaded songs are not kept for long
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

let database = null;

const open = () => {
    database ??= new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        // Another tab has an older version open
        request.onblocked = () => reject(new Error('The song storage is in use'));
    });
    return database;
};

/** Runs `use(store)` and waits until it is saved. Returns undefined when the browser cannot do it. */
const withStore = async (mode, use) => {
    try {
        const transaction = (await open()).transaction(STORE, mode);
        const request = use(transaction.objectStore(STORE));
        return await new Promise((resolve, reject) => {
            transaction.oncomplete = () => resolve(request?.result);
            transaction.onerror = () => reject(transaction.error);
            transaction.onabort = () => reject(transaction.error);
        });
    } catch {
        return undefined;
    }
};

const unlessOld = (entry) => (entry && Date.now() - entry.savedAt < MAX_AGE_MS ? entry : null);

const read = async (key) => unlessOld(await withStore('readonly', store => store.get(key)));

/** A song without the long country lists. The app only looks at whether a list is empty. */
const withoutMarkets = (item) => {
    if (!item?.track) return item;
    const { available_markets: markets, ...track } = item.track;
    const { available_markets: _, ...album } = track.album ?? {};
    return {
        ...item,
        track: { ...track, ...(track.album && { album }), ...(markets?.length === 0 && { available_markets: [] }) }
    };
};

/** `{ version, total, items }` as writeSongs got it, or null. */
export const readSongs = (playlistId) => read(playlistId);

/** `version` is Spotify's `snapshot_id`, which changes whenever the playlist does. */
export const writeSongs = (playlistId, { version, total, items }) => withStore('readwrite', store =>
    store.put({ version, total, items: items.map(withoutMarkets), savedAt: Date.now() }, playlistId));

export const forgetSongs = (playlistIds) => withStore('readwrite', store => {
    playlistIds.forEach(id => store.delete(id));
});

/** What is remembered about artists: a Map of artist id to the value. `kind` is 'genres' or 'countries'. */
export const readArtists = async (kind) => (await read(kind))?.values ?? new Map();

/** Adds to what is remembered. A kind is forgotten as a whole, when the oldest of it is too old. */
export const writeArtists = (kind, added) => withStore('readwrite', store => {
    const request = store.get(kind);
    request.onsuccess = () => {
        const saved = unlessOld(request.result);
        store.put({ values: new Map([...(saved?.values ?? []), ...added]), savedAt: saved?.savedAt ?? Date.now() }, kind);
    };
});

/** What Spotify last said about songs that may not play: a Map of track id to true or false. */
export const readPlayability = async () => (await read(PLAYABILITY))?.answers ?? new Map();

export const writePlayability = (answers) => withStore('readwrite', store =>
    store.put({ answers, savedAt: Date.now() }, PLAYABILITY));

export const forgetEverything = () => withStore('readwrite', store => store.clear());
