import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYLIST_IDS } from '../src/models/Playlist.js';
import { endLoginSession, getAccessToken, onSessionEnded } from '../src/services/auth.service.js';
import * as spotify from '../src/services/spotify.service.js';
import { createClientLogger } from '../src/utils/logger.js';
import { reply, withSpotify } from './helpers.js';

const API = 'https://api.spotify.com/v1';
const LIKED = PLAYLIST_IDS.LIKED_SONGS;
const uris = (n) => Array.from({ length: n }, (_, i) => `spotify:track:t${i}`);
const param = (url, name) => new URL(url).searchParams.get(name);

/** Answers with pages of a list of `total` entries, except where `fail(offset)` says so. */
const pagesOf = (total, { limit, fail = () => false } = {}) => (url) => {
    const offset = Number(param(url, 'offset'));
    if (fail(offset)) return reply({}, 500);
    const size = limit ?? Number(param(url, 'limit'));
    const items = uris(total).slice(offset, offset + size).map(uri => ({ track: { uri } }));
    return reply({ items, total, limit: size });
};

test('Login: an expired token is renewed once for all requests that need it', async () => {
    const used = [];
    await withSpotify((url, { headers }) => {
        used.push(headers.Authorization);
        return headers.Authorization === 'Bearer token-1' ? reply({}, 401) : reply({ id: 'me' });
    }, async () => {
        const answers = await Promise.all([spotify.fetchProfile(), spotify.fetchProfile(), spotify.fetchProfile()]);
        assert.deepEqual(answers, [{ id: 'me' }, { id: 'me' }, { id: 'me' }]);
        assert.deepEqual([...new Set(used)], ['Bearer token-1', 'Bearer token-2']);
        assert.equal(getAccessToken(), 'token-2');
    });
});

test('Login: the app hears once that the login has ended, and stops asking Spotify', async () => {
    let ended = 0;
    let requests = 0;
    const stopListening = onSessionEnded(() => ended++);
    await withSpotify(() => {
        requests++;
        return reply({}, 401);
    }, async () => {
        await Promise.all([1, 2, 3].map(() => assert.rejects(spotify.fetchProfile(), { status: 401 })));
        const before = requests;
        await assert.rejects(spotify.fetchProfile(), { status: 401 });
        assert.equal(requests, before);
    }, { session: () => reply({}, 401) });
    stopListening();
    assert.equal(ended, 1);
});

test('Login: a server that is down for a moment does not log the user out', async () => {
    let ended = 0;
    let isDown = true;
    const stopListening = onSessionEnded(() => ended++);
    await withSpotify((url, { headers }) => (headers.Authorization === 'Bearer token-1' ? reply({}, 401) : reply({ id: 'me' })), async () => {
        // Not 401, which the app takes for a login that has ended
        await assert.rejects(spotify.fetchProfile(), { status: 502, message: 'Your Spotify login could not be renewed' });
        assert.equal(getAccessToken(), 'token-1');
        isDown = false;
        assert.deepEqual(await spotify.fetchProfile(), { id: 'me' });
    }, { session: () => (isDown ? reply({}, 502) : reply({ access_token: 'token-2' })) });
    stopListening();
    assert.equal(ended, 0);
});

test('Login: nothing is sent to Spotify after logging out', async () => {
    let requests = 0;
    await withSpotify((url) => {
        if (url === '/api/auth/logout') return new Response(null, { status: 204 });
        requests++;
        return reply({});
    }, async () => {
        await endLoginSession();
        await assert.rejects(spotify.addTracksToPlaylist('p', uris(1)), { status: 401 });
        assert.equal(requests, 0);
    });
});

test('Requests: reads are repeated after a rate limit, a server error or a lost connection', async () => {
    const answers = [
        () => reply({}, 429, { 'Retry-After': '2' }),
        () => { throw new TypeError('Connection lost'); },
        () => reply({}, 503),
        () => reply({ id: 'me' })
    ];
    let sent = 0;
    await withSpotify(() => answers[sent++](), async () => {
        assert.deepEqual(await spotify.fetchProfile(), { id: 'me' });
        assert.equal(sent, 4);
    });

    sent = 0;
    await withSpotify(() => { sent++; throw new TypeError('Connection lost'); }, async () => {
        await assert.rejects(spotify.fetchProfile(), /Connection lost/);
        assert.equal(sent, 4);
    });
});

test('Requests: a change is not sent again when it may have gone through', async () => {
    for (const answer of [() => { throw new TypeError('Connection lost'); }, () => reply({}, 500)]) {
        let sent = 0;
        await withSpotify(() => { sent++; return answer(); }, async () => {
            await assert.rejects(spotify.addTracksToPlaylist('p', uris(1)));
            assert.equal(sent, 1);
        });
    }
});

test('Requests: have a time limit, do not sit out a long rate limit, and pass on what Spotify said', async () => {
    let sent = 0;
    await withSpotify((_url, options) => {
        sent++;
        assert.ok(options.signal instanceof AbortSignal);
        return reply({ error: { status: 429, message: 'Slow down' } }, 429, { 'Retry-After': '3600' });
    }, async () => {
        await assert.rejects(spotify.addTracksToPlaylist('p', uris(1)), { status: 429, message: 'Slow down' });
        assert.equal(sent, 1);
    });
    // An error page instead of JSON
    await withSpotify(() => new Response('User not registered', { status: 403 }), async () => {
        await assert.rejects(spotify.fetchProfile(), { status: 403 });
    });
});

test('Playlists: all pages are listed, and a missing one is reported', async () => {
    const next = `${API}/me/playlists?offset=50&limit=50`;
    const first = () => reply({ items: [{ id: 'a', items: { total: 7 } }, { id: 'b', tracks: { total: 3 } }, null], next });
    await withSpotify(url => (url === next ? reply({ items: [{ id: 'c' }], next: null }) : first()), async () => {
        const { items, isPartial } = await spotify.fetchUserPlaylists();
        assert.deepEqual(items.map(p => [p.id, p.tracks?.total]), [['a', 7], ['b', 3], ['c', undefined]]);
        assert.equal(isPartial, false);
    });
    await withSpotify(url => (url === next ? reply({}, 500) : first()), async () => {
        const { items, isPartial } = await spotify.fetchUserPlaylists();
        assert.equal(items.length, 2);
        assert.equal(isPartial, true);
    });
    await withSpotify(() => reply({}, 403), () => assert.rejects(spotify.fetchUserPlaylists(), { status: 403 }));
});

test('Songs: every page loads, also when Spotify uses smaller pages than asked for', async () => {
    const progress = [];
    await withSpotify(pagesOf(120, { limit: 50 }), async () => {
        const { items, total, missing } = await spotify.fetchAllTracksForPlaylist('p', (done, all) => progress.push([done, all]));
        assert.deepEqual(items.map(i => i.track.uri), uris(120));
        assert.deepEqual([total, missing], [120, 0]);
    });
    assert.deepEqual(progress.at(-1), [120, 120]);
});

test('Songs: all of Liked Songs are read when no page fails', async () => {
    await withSpotify(pagesOf(120), async () => {
        assert.deepEqual((await spotify.fetchCompleteLikedSongs()).items.map(i => i.track.uri), uris(120));
    });
});

test('Songs: a page that fails is counted as missing, and never as an empty playlist', async () => {
    await withSpotify(pagesOf(250, { fail: offset => offset === 200 }), async () => {
        const { items, total, missing } = await spotify.fetchAllTracksForPlaylist('p');
        assert.deepEqual([items.length, total, missing], [200, 250, 50]);
    });
    await withSpotify(pagesOf(120, { fail: offset => offset === 50 }), async () => {
        assert.equal((await spotify.fetchAllTracksForPlaylist(LIKED)).missing, 50);
        await assert.rejects(spotify.fetchCompleteLikedSongs(), /all of Liked Songs/);
    });
    await withSpotify(() => reply({}, 403), () => assert.rejects(spotify.fetchAllTracksForPlaylist('p'), { status: 403 }));
});

test('Songs: Liked Songs of an earlier visit are used when the newest songs and the total are the same', async () => {
    const entry = (n) => ({ added_at: `2026-01-${String(n % 28 + 1).padStart(2, '0')}T00:00:00Z`, track: { id: `t${n}`, uri: `spotify:track:t${n}` } });
    const items = Array.from({ length: 120 }, (_, i) => entry(i));
    const load = async (known) => {
        let requests = 0;
        let answer;
        await withSpotify(url => {
            requests++;
            const offset = Number(param(url, 'offset'));
            return reply({ items: items.slice(offset, offset + 50), total: items.length, limit: 50 });
        }, async () => {
            answer = await spotify.fetchAllTracksForPlaylist('LIKED_SONGS', null, known);
        });
        return { requests, isKnown: answer.isKnown === true, count: answer.items.length };
    };
    const everything = { requests: 3, isKnown: false, count: 120 };
    assert.deepEqual(await load({ total: 120, items }), { requests: 1, isKnown: true, count: 120 });
    assert.deepEqual(await load(null), everything);
    assert.deepEqual(await load({ total: 121, items: [...items, entry(200)] }), everything);
    assert.deepEqual(await load({ total: 120, items: [entry(200), ...items.slice(0, 119)] }), everything);
    // Removed and liked again: the same song with another date
    assert.deepEqual(await load({ total: 120, items: items.map((item, i) => (i === 3 ? { ...item, added_at: '2020-01-01T00:00:00Z' } : item)) }), everything);
    assert.deepEqual(await load({ total: 120, items: [] }), everything);
});

test('Songs: entries are read in the new and the old shape', async () => {
    await withSpotify(url => {
        assert.equal(url, `${API}/playlists/p/items?offset=0&limit=100`);
        return reply({
            total: 4,
            items: [
                { added_at: 'd', item: { id: 'a' }, track: true },
                { track: { id: 'b' } },
                { item: null, track: true },
                null
            ]
        });
    }, async () => {
        const { items } = await spotify.fetchPlaylistTracks('p');
        assert.deepEqual(items.map(i => i && i.track), [{ id: 'a' }, { id: 'b' }, null, null]);
        assert.equal(items[0].added_at, 'd');
    });
});

test('Artists: looked up once each, and a group that fails leaves the rest', async () => {
    const asked = [];
    const progress = [];
    const ids = Array.from({ length: 60 }, (_, i) => `a${i}`);
    await withSpotify(url => {
        const group = param(url, 'ids').split(',');
        asked.push(...group);
        return group.includes('a0') ? reply({}, 404) : reply({ artists: group.map(id => ({ id, genres: ['raï'] })) });
    }, async () => {
        const { artists, failedIds } = await spotify.fetchArtistsBatch([...ids, ...ids, null], (done, total) => progress.push([done, total]));
        assert.equal(artists.length, 10);
        assert.deepEqual(failedIds, ids.slice(0, 50));
        assert.deepEqual(asked.sort(), [...ids].sort());
        assert.deepEqual(progress.at(-1), [60, 60]);
        assert.deepEqual(await spotify.fetchArtistsBatch([]), { artists: [], failedIds: [] });
    });
});

test('Playability: answers are matched by position, and a failed check claims nothing', async () => {
    await withSpotify(url => {
        const asked = param(url, 'ids').split(',');
        if (asked.includes('t50')) return reply({}, 403);
        // t0 plays through another copy, t1 cannot be played, t2 is no longer on Spotify, t3 has no answer
        const answers = asked.map(id => ({ id: id === 't0' ? 'other-copy' : id, is_playable: id !== 't1' }));
        if (asked.includes('t2')) {
            answers[2] = null;
            delete answers[3].is_playable;
        }
        return reply({ tracks: answers });
    }, async () => {
        const playability = await spotify.fetchPlayability(Array.from({ length: 130 }, (_, i) => `t${i}`));
        assert.equal(playability.get('t0'), true);
        assert.equal(playability.get('t1'), false);
        assert.equal(playability.get('t2'), false);
        assert.equal(playability.has('t3'), false);
        assert.equal(playability.get('t120'), true);
        assert.equal(playability.has('t50'), false);
    });
});

test('Search, top songs and history', async () => {
    const asked = [];
    await withSpotify(url => {
        asked.push(url);
        if (url.includes('/search')) return reply({ tracks: { items: [{ id: 'found' }] } });
        if (url.includes('/recently-played')) return reply({ items: [{ track: { id: 'r' }, played_at: '2026-11-14T12:00:00Z' }] });
        return reply({ items: [{ id: 'top' }] });
    }, async () => {
        assert.deepEqual(await spotify.searchTracks('isrc:EG12', 50), [{ id: 'found' }]);
        await spotify.searchTracks('x', 3);
        // Spotify refuses a search for more than 10
        assert.deepEqual(asked.map(url => param(url, 'limit')), ['10', '3']);
        assert.deepEqual(await spotify.searchTracks(' '), []);
        assert.equal(asked.length, 2);
        assert.deepEqual(await spotify.fetchTopTracks('short_term'), [{ track: { id: 'top' }, added_at: null }]);
        assert.deepEqual(await spotify.fetchTopArtists('short_term'), [{ id: 'top' }]);
        assert.deepEqual(await spotify.fetchRecentlyPlayed(), [{ track: { id: 'r' }, added_at: '2026-11-14T12:00:00Z' }]);
    });
});

test('Changes: use the requests of the 2026 Web API', async () => {
    let calls = [];
    const take = () => calls.splice(0);
    await withSpotify((url, { method, headers, body }) => {
        calls.push({ url, method, type: headers['Content-Type'], body: body && JSON.parse(body) });
        return method === 'POST' && url.endsWith('/me/playlists') ? reply({ id: 'new', items: { total: 0 } }) : reply({ snapshot_id: 's2' });
    }, async () => {
        await spotify.addTracksToPlaylist('p1', uris(101));
        assert.deepEqual(take().map(c => [c.method, c.url, c.body.uris.length]), [
            ['POST', `${API}/playlists/p1/items`, 100],
            ['POST', `${API}/playlists/p1/items`, 1]
        ]);

        await spotify.removeTracksFromPlaylist('p1', uris(1));
        assert.deepEqual(take(), [{
            url: `${API}/playlists/p1/items`,
            method: 'DELETE',
            type: 'application/json',
            body: { items: [{ uri: 'spotify:track:t0' }] }
        }]);

        const move = { rangeStart: 5, insertBefore: 1, rangeLength: 2 };
        assert.equal(await spotify.movePlaylistItems('p1', move, 's1'), 's2');
        assert.deepEqual(take()[0].body, { range_start: 5, insert_before: 1, range_length: 2, snapshot_id: 's1' });

        const created = await spotify.createPlaylist('Name', 'Desc');
        assert.deepEqual(created.tracks, { total: 0 });
        assert.deepEqual(take().map(c => [c.method, c.url, c.body]), [
            ['POST', `${API}/me/playlists`, { name: 'Name', description: 'Desc', public: false }]
        ]);

        // Liked Songs: URIs in the address, 40 at most, no body, and no local files
        for (const [change, method] of [[spotify.addTracksToPlaylist, 'PUT'], [spotify.removeTracksFromPlaylist, 'DELETE']]) {
            await change(LIKED, ['spotify:local:a:b:c:1', 'bareId', ...uris(80)]);
            const sent = take();
            assert.deepEqual(sent.map(c => param(c.url, 'uris').split(',').length), [40, 40, 1]);
            assert.deepEqual(sent.flatMap(c => param(c.url, 'uris').split(',')), ['spotify:track:bareId', ...uris(80)]);
            assert.ok(sent.every(c => c.method === method && c.url.startsWith(`${API}/me/library?uris=`) && !c.body && !c.type));
            await change(LIKED, ['spotify:local:a:b:c:1']);
            assert.equal(take().length, 0);
        }
    });
});

test('Log: quiet for users, and tokens never appear', () => {
    const lines = [];
    const originals = { warn: console.warn, error: console.error };
    console.warn = (...args) => lines.push(args.join(' '));
    console.error = (...args) => lines.push(args.join(' '));
    try {
        const logger = createClientLogger('Test');
        logger.warn('Only in development');
        logger.error('Failed ?access_token=secret1&x=1', new Error('Bearer secret2'));
    } finally {
        Object.assign(console, originals);
    }
    assert.equal(lines.length, 1);
    assert.ok(!/secret/.test(lines[0]), lines[0]);
});
