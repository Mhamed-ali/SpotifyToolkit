import test from 'node:test';
import assert from 'node:assert/strict';
import { getMusicProvider } from '../src/providers/ProviderFactory.js';
import { ArabicDetector } from '../src/services/filters/ArabicDetector.js';
import { createShuffle, isShuffle, planReorderMoves, savePlaylistOrder, sortTrackItems } from '../src/services/playlistOrder.js';
import { reply, withSpotify } from './helpers.js';

// In-memory Spotify playlist. Any request other than a read or a move fails the test.
const withFakePlaylist = async (items, run, { failRead = () => false, failMove = () => false, total } = {}) => {
    const state = { items: [...items], moves: 0, version: 1 };
    await withSpotify(async (url, { method, body } = {}) => {
        const { pathname, searchParams } = new URL(url);
        if (method === 'GET' && pathname === '/v1/playlists/pl') return reply({ snapshot_id: `s${state.version}` });
        assert.equal(pathname, '/v1/playlists/pl/items');
        if (method === 'GET') {
            const offset = Number(searchParams.get('offset'));
            if (failRead(offset, state)) return reply({}, 500);
            const page = state.items.slice(offset, offset + 100).map(({ track, ...rest }) => ({ ...rest, item: track }));
            return reply({ items: page, total: total ?? state.items.length });
        }
        assert.equal(method, 'PUT', 'Save Order must never POST or DELETE');
        const move = JSON.parse(body);
        assert.equal(move.uris, undefined, 'Save Order must never replace the playlist contents');
        assert.equal(move.snapshot_id, `s${state.version}`);
        if (failMove(state.moves)) return reply({}, 500);
        const { range_start: from, insert_before: to, range_length: length } = move;
        const block = state.items.splice(from, length);
        state.items.splice(to > from ? to - length : to, 0, ...block);
        state.moves++;
        state.version++;
        return reply({ snapshot_id: `s${state.version}` });
    }, () => run(state));
};

const makeSong = (n, name = `Song ${String((n * 7919) % 1000).padStart(4, '0')}`) => ({
    added_at: '2026-01-01T00:00:00Z',
    track: { id: `t${n}`, uri: `spotify:track:t${n}`, name, artists: [{ name: 'A' }], popularity: n % 100 }
});
const saveOrder = (loadedItems, sortBy = 'title') => savePlaylistOrder({
    provider: getMusicProvider(), playlistId: 'pl', loadedItems, sortBy
});
const contents = (items) => items.map(i => JSON.stringify(i)).sort();

test('Save Order: sorts the whole playlist and keeps every entry', async () => {
    const local = { track: { id: null, uri: 'spotify:local:a:b:c:1', name: 'Song 0500 local', artists: [] } };
    const items = Array.from({ length: 250 }, (_, i) => makeSong(i));
    // A duplicate, a local file and an entry with no track data must all survive
    items.splice(40, 0, makeSong(3), local, { track: null });
    const loadedItems = items.filter(i => i.track);

    await withFakePlaylist(items, async (state) => {
        const result = await saveOrder(loadedItems);
        assert.equal(result.status, 'saved');
        assert.deepEqual(contents(state.items), contents(items));
        assert.deepEqual(state.items, sortTrackItems(items, 'title'));

        // Saving an already sorted playlist sends no writes
        const movesBefore = state.moves;
        assert.equal((await saveOrder(loadedItems)).status, 'saved');
        assert.equal(state.moves, movesBefore);
    });
});

test('Save Order: a filtered list is refused, never written as the playlist', async () => {
    const items = [makeSong(1, 'Zed'), makeSong(2, 'حبيبي'), makeSong(3, 'Alpha'), makeSong(4, 'يا ليل')];
    const arabicOnly = items.filter(i => ArabicDetector.detectTrack(i));
    assert.equal(arabicOnly.length, 2);

    await withFakePlaylist(items, async (state) => {
        const refused = await saveOrder(arabicOnly);
        assert.equal(refused.status, 'not-fully-loaded');
        assert.equal(state.moves, 0);
        assert.deepEqual(state.items, items);
    });
});

test('Save Order: refuses when the app loaded only some pages', async () => {
    const items = Array.from({ length: 250 }, (_, i) => makeSong(i));
    await withFakePlaylist(items, async (state) => {
        const missingPage = [...items.slice(0, 100), ...items.slice(200)];
        const result = await saveOrder(missingPage);
        assert.equal(result.status, 'not-fully-loaded');
        assert.equal(result.items.length, 250); // the full list, so the app can repair its view
        assert.equal((await saveOrder([])).status, 'not-fully-loaded');
        assert.equal(state.moves, 0);
        assert.deepEqual(state.items, items);
    });
});

test('Save Order: refuses when Spotify cannot return the whole playlist', async () => {
    const items = Array.from({ length: 250 }, (_, i) => makeSong(i));
    const cases = [
        { failRead: offset => offset === 100 },
        { total: 300 },
        // Playlist edited elsewhere during the read
        { failRead: (offset, state) => { if (offset === 100) state.version++; return false; } }
    ];
    for (const options of cases) {
        await withFakePlaylist(items, async (state) => {
            await assert.rejects(saveOrder(items));
            assert.equal(state.moves, 0);
            assert.deepEqual(state.items, items);
        }, options);
    }
});

test('Save Order: a failure midway loses nothing and saving again finishes', async () => {
    const items = Array.from({ length: 150 }, (_, i) => makeSong(i));
    let broken = true;
    await withFakePlaylist(items, async (state) => {
        assert.equal((await saveOrder(items)).status, 'incomplete');
        assert.equal(state.moves, 10);
        assert.deepEqual(contents(state.items), contents(items));

        broken = false;
        assert.equal((await saveOrder(items)).status, 'saved');
        assert.deepEqual(state.items, sortTrackItems(items, 'title'));
    }, { failMove: moves => broken && moves === 10 });
});

test('Save Order: a song that someone adds meanwhile stays, and the order is not called saved', async () => {
    const items = Array.from({ length: 30 }, (_, i) => makeSong(i));
    const late = makeSong(500, 'Added meanwhile');
    await withFakePlaylist(items, async (state) => {
        const result = await saveOrder(items);
        assert.equal(result.status, 'incomplete');
        const ids = (list) => list.map(item => item.track.id).sort();
        assert.deepEqual(ids(result.items), ids([...items, late])); // what the app shows from now on
        assert.deepEqual(ids(state.items), ids([...items, late]));
    }, {
        failRead: (offset, state) => {
            if (state.moves > 0 && !state.items.includes(late)) state.items.push(late);
            return false;
        }
    });
});

test('Save Order: planned moves reach the target for every order of up to 6 songs', () => {
    const permutations = (list) => list.length < 2
        ? [list]
        : list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map(p => [x, ...p]));
    for (let n = 0; n <= 6; n++) {
        for (const target of permutations(Array.from({ length: n }, (_, i) => i))) {
            const list = target.map((_, i) => i);
            for (const { rangeStart, insertBefore, rangeLength } of planReorderMoves(target)) {
                const block = list.splice(rangeStart, rangeLength);
                list.splice(insertBefore > rangeStart ? insertBefore - rangeLength : insertBefore, 0, ...block);
            }
            assert.deepEqual(list, target);
        }
    }
});

test('Sorting: by date added, length and album, with unknown dates last', () => {
    const item = (id, { added = null, album = {}, ...track } = {}) => ({
        added_at: added,
        track: { id, uri: `spotify:track:${id}`, name: id, artists: [{ name: 'B' }], album, ...track }
    });
    const order = (items, sortBy) => sortTrackItems(items, sortBy).map(i => i.track.id).join(' ');

    const dated = [item('none'), item('new', { added: '2026-05-01T00:00:00Z' }), item('old', { added: '2020-01-01T00:00:00Z' }), item('none2')];
    assert.equal(order(dated, 'added-asc'), 'old new none none2');
    assert.equal(order(dated, 'added-desc'), 'new old none none2');
    // The lists on screen carry the date as a number, because copies are merged there
    assert.equal(order([{ ...dated[1], _addedAtMs: 5 }, { ...dated[2], _addedAtMs: 9 }], 'added-asc'), 'new old');

    const lengths = [item('mid', { duration_ms: 200 }), item('long', { duration_ms: 900 }), item('short', { duration_ms: 90 })];
    assert.equal(order(lengths, 'length-asc'), 'short mid long');
    assert.equal(order(lengths, 'length-desc'), 'long mid short');

    const first = { name: 'First', release_date: '1999-05-01' };
    const second = { name: 'Second', release_date: '2004-01-01' };
    const mixtape = { name: 'Aaa', release_date: '2010', artists: [{ name: 'Various' }] };
    assert.equal(order([
        item('second1', { album: second, disc_number: 1, track_number: 1 }),
        item('guest', { album: mixtape, artists: [{ name: 'A' }], track_number: 1 }),
        item('first2-1', { album: first, disc_number: 2, track_number: 1 }),
        item('first1-10', { album: first, disc_number: 1, track_number: 10 }),
        item('other', { album: first, artists: [{ name: 'A' }], track_number: 5 }),
        item('first1-9', { album: first, disc_number: 1, track_number: 9 })
    ], 'album'), 'other first1-9 first1-10 first2-1 second1 guest');
});

test('Shuffle: a fair random order that stays the same until the next shuffle, and loses nothing', async () => {
    const items = Array.from({ length: 200 }, (_, i) => makeSong(i));
    const sortBy = createShuffle();
    assert.equal(isShuffle(sortBy), true);
    assert.equal(isShuffle('title'), false);
    const once = sortTrackItems(items, sortBy);
    assert.deepEqual(sortTrackItems([...items].reverse(), sortBy), once);
    assert.notDeepEqual(sortTrackItems(items, createShuffle()), once);
    assert.deepEqual(contents(once), contents(items));

    // Every song is equally likely to come first, whatever its name or old place
    const five = items.slice(0, 5);
    const firsts = new Map(five.map(i => [i.track.id, 0]));
    for (let i = 0; i < 5000; i++) {
        const { id } = sortTrackItems(five, `shuffle:${i}`)[0].track;
        firsts.set(id, firsts.get(id) + 1);
    }
    for (const [id, count] of firsts) assert.ok(count > 850 && count < 1150, `${id} came first ${count} times`);

    // Copies of a song are spread, and entries without a song go last
    const copies = [...Array.from({ length: 10 }, () => makeSong(1)), ...items.slice(10, 60), { track: null }];
    const spread = sortTrackItems(copies, sortBy);
    assert.equal(spread.length, copies.length);
    assert.equal(spread.at(-1).track, null);
    const places = spread.flatMap((item, i) => (item.track?.id === 't1' ? [i] : []));
    assert.ok(places.at(-1) - places[0] > 15, `the copies are at ${places}`);

    await withFakePlaylist(items, async (state) => {
        assert.equal((await saveOrder(items, sortBy)).status, 'saved');
        assert.deepEqual(state.items, once);
    });
});
