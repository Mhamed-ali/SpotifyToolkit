import test from 'node:test';
import assert from 'node:assert/strict';
import { compareRanking, rankGenres, rememberRanking } from '../src/services/topCharts.js';
import { memoryStorage } from './helpers.js';

const on = (day, hour = 12) => new Date(2026, 11, day, hour);

test('Rankings: genres count more when their artists are played more', () => {
    const artists = [
        { name: 'A', genres: ['rock'] },
        { name: 'B', genres: ['pop', 'indie'] },
        { name: 'C', genres: ['pop'] },
        { name: 'D', genres: [] },
        { name: 'E' }
    ];
    assert.deepEqual(rankGenres(artists), [
        { id: 'pop', name: 'pop', artists: ['B', 'C'] },
        { id: 'rock', name: 'rock', artists: ['A'] },
        { id: 'indie', name: 'indie', artists: ['B'] }
    ]);
    assert.deepEqual(rankGenres([]), []);
});

test('Rankings: compared with the last visit on an earlier day, per user and per list', () => {
    const storage = memoryStorage();
    const visit = (day, ids, { user = 'me', name = 'songs', hour } = {}) => rememberRanking(user, name, ids, on(day, hour), storage);

    assert.equal(visit(1, ['a', 'b']), null);
    assert.equal(visit(1, ['b', 'a'], { hour: 23 }), null);
    assert.deepEqual(visit(2, ['c'], { hour: 0 }), { day: '2026-12-01', ids: ['b', 'a'] });
    assert.deepEqual(visit(2, ['d']), { day: '2026-12-01', ids: ['b', 'a'] });
    assert.deepEqual(visit(9, ['e']), { day: '2026-12-02', ids: ['d'] });
    assert.equal(visit(9, ['x'], { user: 'other' }), null);
    assert.equal(visit(9, ['x'], { name: 'artists' }), null);
    // Only the last earlier ranking is kept, so the storage does not grow
    assert.ok(storage.getItem('toolkit_rankings_me').length < 300);
});

test('Rankings: damaged or full storage means nothing to compare with', () => {
    for (const saved of ['{', 'null', '[1]', '"x"', '{"songs":{"day":3}}', '{"songs":{"day":"2026-12-01","ids":"a"}}']) {
        const storage = memoryStorage();
        storage.setItem('toolkit_rankings_me', saved);
        assert.equal(rememberRanking('me', 'songs', ['a'], on(5), storage), null, saved);
        assert.deepEqual(rememberRanking('me', 'songs', ['a'], on(6), storage), { day: '2026-12-05', ids: ['a'] });
    }
    assert.equal(rememberRanking('me', 'songs', ['a'], on(5), memoryStorage(3)), null);
});

test('Rankings: places up, places down, and new', () => {
    const changes = compareRanking(['c', 'a', 'b', 'x'], { day: '2026-12-01', ids: ['a', 'b', 'c'] });
    assert.deepEqual([...changes], [['c', 2], ['a', -1], ['b', -1], ['x', 'new']]);
    assert.equal(compareRanking(['a'], null).size, 0);
});
