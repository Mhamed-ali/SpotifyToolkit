import { PLAYLIST_IDS } from '../src/models/Playlist.js';
import { requestAccessToken } from '../src/services/auth.service.js';

export const song = (id, extra = {}) => ({
    id,
    uri: `spotify:track:${id}`,
    name: `Song ${id}`,
    duration_ms: 200000,
    artists: [{ id: `artist-${id}`, name: `Artist ${id}` }],
    ...extra
});

/** Songs as the app keeps them after loading a playlist. */
export const loaded = (playlistId, tracks) => tracks.map((track, i) => ({
    track,
    sourcePlaylist: { id: playlistId, name: playlistId },
    _selectionKey: `${playlistId}::${track.uri}::${i}`
}));

// In-memory Spotify library. Like Spotify, it deletes every copy of a URI. `fail(call)` returns
// 'refused' (nothing happened) or 'lost' (it happened, but the answer never arrived).
export const fakeSpotify = (playlists, fail = () => null) => {
    const state = Object.fromEntries(Object.entries(playlists).map(([id, tracks]) => [id, [...tracks]]));
    const catalog = new Map(Object.values(playlists).flat().map(t => [t.uri, t]));
    const calls = [];
    const write = (name, playlistId, details, apply) => {
        const call = { name, playlistId, ...details, index: calls.length };
        calls.push(call);
        const failure = fail(call);
        if (failure === 'refused') throw { status: 403, message: 'Forbidden' };
        apply();
        if (failure === 'lost') throw new TypeError('Connection lost');
    };
    const provider = {
        fetchCompletePlaylist: async (id) => {
            if (fail({ name: 'read', playlistId: id, after: calls.length }) === 'refused') throw new Error('Read failed');
            return { items: state[id].map(track => ({ track })), snapshotId: 's' };
        },
        fetchCompleteLikedSongs: async () => {
            if (fail({ name: 'read', playlistId: PLAYLIST_IDS.LIKED_SONGS, after: calls.length }) === 'refused') {
                throw new Error('Read failed');
            }
            return { items: state[PLAYLIST_IDS.LIKED_SONGS].map(track => ({ track })) };
        },
        removeTracksFromPlaylist: async (id, uris) => write('delete', id, { uris }, () => {
            state[id] = state[id].filter(t => !uris.includes(t.uri));
        }),
        addTracksToPlaylist: async (id, uris) => write('add', id, { uris }, () => {
            uris.forEach(uri => state[id].push(catalog.get(uri) || song(uri.split(':')[2])));
        }),
        movePlaylistItems: async (id, { rangeStart, insertBefore, rangeLength }) => write('move', id, {}, () => {
            const block = state[id].splice(rangeStart, rangeLength);
            state[id].splice(insertBefore > rangeStart ? insertBefore - rangeLength : insertBefore, 0, ...block);
        }),
        createPlaylist: async (name) => {
            state.created = [];
            return { id: 'created', name };
        }
    };
    const backups = [];
    const ctx = { provider, backup: entry => backups.push(entry), wait: async () => {} };
    return { ctx, calls, backups, ids: id => state[id].map(t => t.id) };
};

/** Like localStorage, with room for `limit` characters. */
export const memoryStorage = (limit = Infinity) => {
    const data = {};
    return {
        getItem: key => data[key] ?? null,
        setItem: (key, value) => {
            const others = Object.entries(data).filter(([other]) => other !== key);
            if (others.reduce((sum, [, text]) => sum + text.length, value.length) > limit) throw new Error('Quota');
            data[key] = value;
        },
        removeItem: key => delete data[key]
    };
};

export const reply = (body, status = 200, headers = {}) => Response.json(body, { status, headers });

/**
 * Runs `run` while `respond(url, options)` answers every request, already logged in. The first
 * session request returns "token-1", the next "token-2", and so on; `session` can replace that.
 * Waiting takes no time.
 */
export const withSpotify = async (respond, run, { session } = {}) => {
    const originals = { fetch: globalThis.fetch, setTimeout: globalThis.setTimeout };
    let issued = 0;
    globalThis.setTimeout = (fn, _ms, ...args) => originals.setTimeout(fn, 0, ...args);
    globalThis.fetch = async (url, options = {}) => {
        if (url !== '/api/auth/session') return respond(url, options);
        issued++;
        return issued > 1 && session ? session() : reply({ access_token: `token-${issued}` });
    };
    try {
        await requestAccessToken();
        await run();
    } finally {
        Object.assign(globalThis, originals);
    }
};
