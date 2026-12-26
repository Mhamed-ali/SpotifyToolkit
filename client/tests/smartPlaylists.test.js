import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYLIST_IDS } from '../src/models/Playlist.js';
import { NO_CORRECTIONS } from '../src/services/arabicCorrections.js';
import {
    canBeRule, createRule, describeRule, findNewSongs, loadRules, markUndone, markUpdated, saveRules
} from '../src/services/smartPlaylists.js';
import { NO_FILTERS } from '../src/services/trackViews.js';
import { loaded, memoryStorage, song } from './helpers.js';

const LIKED = PLAYLIST_IDS.LIKED_SONGS;
const habibi = (id) => song(id, { name: `Habibi ${id}` });
const context = (songs) => ({
    songs: Object.fromEntries(Object.entries(songs).map(([id, tracks]) => [id, loaded(id, tracks)])),
    detection: { strictMode: false, genreMap: new Map(), corrections: NO_CORRECTIONS },
    canEdit: () => true,
    isMine: () => true
});
const rule = (extra = {}) => createRule({
    playlist: { id: 'smart', name: 'My Arabic' },
    workflow: 'arabic',
    filters: NO_FILTERS,
    scope: null,
    scopeName: 'All songs',
    items: [],
    ...extra
});
const idsOf = (items) => items.map(item => item.track.id);

test('Smart playlists: find songs that fit and are not there yet, each once', () => {
    const songs = { [LIKED]: [habibi('1'), habibi('2'), song('3')], other: [habibi('2'), habibi('4')], smart: [habibi('1')] };
    assert.deepEqual(idsOf(findNewSongs(rule(), context(songs))), ['2', '4']);
    assert.deepEqual(idsOf(findNewSongs(rule({ scope: ['other'] }), context(songs))), ['2', '4']);
    assert.deepEqual(idsOf(findNewSongs(rule({ scope: [LIKED] }), context(songs))), ['2']);
    assert.deepEqual(idsOf(findNewSongs(rule({ workflow: 'songs', filters: { ...NO_FILTERS, search: 'song 3' } }), context(songs))), ['3']);
});

test('Smart playlists: a song that the user took out does not come back', () => {
    const first = rule({ items: loaded(LIKED, [habibi('1')]) });
    const songs = { [LIKED]: [habibi('1'), habibi('2')], smart: [] };
    const found = findNewSongs(first, context(songs));
    assert.deepEqual(idsOf(found), ['2']);
    assert.deepEqual(findNewSongs(markUpdated(first, found), context(songs)), []);
});

test('Smart playlists: a period counts the songs that others add, if the rule only looks at playlists of others', () => {
    const now = Date.parse('2026-12-25T12:00:00Z');
    const old = Date.parse('2020-01-01T00:00:00Z');
    const added = (items, at) => items.map(item => ({ ...item, _addedAtMs: at }));
    const others = {
        ...context({}),
        songs: { friend: [...added(loaded('friend', [song('1')]), now - 1000), ...added(loaded('friend', [song('2')]), old)], smart: [] },
        canEdit: playlist => playlist.id !== 'friend',
        isMine: copy => copy.sourcePlaylist.id !== 'friend',
        now
    };
    const recent = { workflow: 'insights', filters: { ...NO_FILTERS, added: '30d' } };
    assert.deepEqual(idsOf(findNewSongs(rule({ ...recent, scope: ['friend'] }), others)), ['1']);
    // With playlists of the user, only the days of the user count, as in Insights
    const both = { ...others, songs: { ...others.songs, mine: added(loaded('mine', [song('3')]), now - 1000) } };
    assert.deepEqual(idsOf(findNewSongs(rule(recent), both)), ['3']);
});

test('Smart playlists: songs of an update that was undone are offered again', () => {
    const first = rule({ items: loaded(LIKED, [habibi('1')]) });
    const updated = markUpdated(first, loaded(LIKED, [habibi('2')]));
    const songs = { [LIKED]: [habibi('1'), habibi('2')], smart: [] };
    assert.deepEqual(findNewSongs(updated, context(songs)), []);
    const undone = markUndone(updated, ['spotify:track:2']);
    assert.deepEqual(idsOf(findNewSongs(undone, context(songs))), ['2']);
    assert.deepEqual(undone.seen, ['1']);
});

test('Smart playlists: genres and unsorted songs work as rules, and local files are left out', () => {
    const local = habibi('local');
    const songs = {
        [LIKED]: [habibi('1'), song('2'), { ...local, uri: 'spotify:local:a:b:c:1', is_local: true }],
        mine: [song('2')]
    };
    assert.deepEqual(idsOf(findNewSongs(rule(), context(songs))), ['1']);
    assert.deepEqual(idsOf(findNewSongs(rule({ workflow: 'unsorted' }), context(songs))), ['1']);
    const byGenre = (genreId) => idsOf(findNewSongs(rule({ workflow: 'insights', filters: { ...NO_FILTERS, genreId } }), context(songs)));
    assert.deepEqual(byGenre('gen-arabic'), ['1']);
    assert.deepEqual(byGenre('gen-unknown'), ['2']);
});

test('Smart playlists: rules are remembered per user, and damaged ones are dropped', () => {
    const storage = memoryStorage();
    const saved = rule({ filters: { ...NO_FILTERS, added: 'this-year' } });
    saveRules('me', [saved, { id: 'broken' }], storage);
    assert.deepEqual(loadRules('me', storage), [saved]);
    assert.deepEqual(loadRules('someone', storage), []);
    storage.setItem('toolkit_smart_me', '{oops');
    assert.deepEqual(loadRules('me', storage), []);
    assert.throws(() => saveRules('me', [saved], memoryStorage(10)));
});

test('Smart playlists: a rule reads as a sentence', () => {
    assert.equal(describeRule(rule()), 'Arabic songs, from All songs');
    assert.equal(
        describeRule(rule({ filters: { ...NO_FILTERS, artist: 'Fairuz', decade: 1970, added: 'this-year' } })),
        'Arabic songs, by Fairuz, from the 1970s, added this year, from All songs'
    );
    assert.equal(describeRule(rule({ workflow: 'unsorted' })), 'Liked songs in no playlist');
    assert.equal(describeRule(rule({ workflow: 'insights', filters: { ...NO_FILTERS, added: '2024' } }), 'Pop & Dance'),
        'Songs, genre Pop & Dance, added in 2024, from All songs');
});

test('Smart playlists: not from a view that finds no new songs', () => {
    assert.equal(canBeRule('insights', { ...NO_FILTERS, popularity: 80 }), true);
    assert.equal(canBeRule('insights', { ...NO_FILTERS, country: 'EG' }), false);
    assert.equal(canBeRule('insights', { ...NO_FILTERS, day: '2026-12-24' }), false);
    assert.equal(canBeRule('duplicates', NO_FILTERS), false);
    const text = describeRule(rule({ workflow: 'insights', filters: { ...NO_FILTERS, popularity: 80, added: '2024-05' } }));
    assert.match(text, /popularity 80 to 100/);
    assert.match(text, /added in .*2024/);
});
