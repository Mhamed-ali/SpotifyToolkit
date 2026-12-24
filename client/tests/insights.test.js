import assert from 'node:assert/strict';
import test from 'node:test';
import {
    PERIODS, busiestMonth, countArtists, countBefore, countByPlaylist, countOverTime, describeLongTime, describePopularity,
    explainUnknown, findPeriod, middleYear
} from '../src/services/insights.js';
import { PLAYLIST_IDS, isAddedBy } from '../src/models/Playlist.js';
import { ADDED_OPTIONS, addedDuring, mergeCopies, withOwnDates } from '../src/services/trackViews.js';
import { loaded, song } from './helpers.js';

const NOW = new Date(2026, 11, 24, 12).getTime();
const DAY = 24 * 60 * 60 * 1000;
const ago = (days, id = `d${days}`, extra) => ({ track: song(id, extra), _addedAtMs: NOW - days * DAY });
const undated = { track: song('undated'), _addedAtMs: 0 };
const songs = [ago(1), ago(20), ago(50), ago(100), ago(300), ago(800), undated];
const total = (columns) => columns.reduce((sum, { count }) => sum + count, 0);

test('Dashboard: every period is also a choice in the list of songs, and holds the right songs', () => {
    const values = ADDED_OPTIONS.map(({ value }) => value);
    assert.ok(PERIODS.every(({ id }) => values.includes(id)));
    const sizes = Object.fromEntries(PERIODS.map(({ id }) => [id, addedDuring(songs, id, NOW).length]));
    assert.deepEqual(sizes, { any: 7, '365d': 5, '180d': 4, '90d': 3, '30d': 2 });
});

test('Dashboard: each period uses the closest list that Spotify has', () => {
    assert.deepEqual(PERIODS.map(({ topRange }) => topRange), ['long_term', 'long_term', 'medium_term', 'medium_term', 'short_term']);
    assert.equal(findPeriod('2024').text, 'Songs you added in 2024.');
    assert.equal(findPeriod('this-year').text, 'Songs you added this year.');
});

test('Dashboard: the chart over time counts every song of the period once', () => {
    const units = { any: 'year', '365d': 'month', '180d': 'month', '90d': 'days', '30d': 'days', 'this-year': 'month', 2024: 'month' };
    Object.entries(units).forEach(([added, unit]) => {
        const tracks = addedDuring(songs, added, NOW);
        const chart = countOverTime(tracks, added, NOW);
        assert.equal(chart.unit, unit, added);
        assert.equal(total(chart.columns), tracks.filter(item => item._addedAtMs > 0).length, added);
        assert.equal(new Set(chart.columns.map(({ id }) => id)).size, chart.columns.length, added);
    });
    const columnsOf = (added) => countOverTime([], added, NOW).columns.length;
    assert.deepEqual(['any', '365d', '180d', '90d', '30d', '2024', 'this-year'].map(columnsOf), [0, 13, 7, 9, 10, 12, 12]);
});

test('Dashboard: a period is compared with the same number of days before it', () => {
    assert.equal(countBefore(songs, '30d', NOW), 1);
    assert.equal(countBefore(songs, '90d', NOW), 1);
    assert.equal(countBefore(songs, '365d', NOW), 0);
    assert.equal(countBefore(songs, 'any', NOW), null);
    assert.equal(countBefore(songs, '2024', NOW), null);
});

test('Dashboard: artists, and those that are new in the period', () => {
    const by = (name) => ({ artists: [{ name }, { name: 'Guest' }] });
    const all = [ago(1, 'a', by('Old')), ago(2, 'b', by('New')), ago(3, 'c', by('New')), ago(400, 'd', by('Old'))];
    assert.deepEqual(countArtists(addedDuring(all, '30d', NOW), all), { total: 2, fresh: 1 });
    assert.deepEqual(countArtists([], all), { total: 0, fresh: 0 });
});

test('Dashboard: middle release year and busiest month', () => {
    assert.equal(middleYear([1990, 0, 2020, 2001].map(year => ({ _releaseYear: year }))), 2001);
    assert.equal(middleYear([]), null);
    const at = (...date) => ({ _addedAtMs: new Date(...date).getTime() });
    const { name, count } = busiestMonth([at(2020, 4, 1), at(2020, 4, 30), at(2024, 4, 2), undated]);
    assert.match(name, /2020/);
    assert.equal(count, 2);
    assert.equal(busiestMonth([undated]), null);
});

test('Dashboard: playlists count the copies that were added in the period', () => {
    const at = (days) => (item) => ({ ...item, _addedAtMs: NOW - days * DAY });
    const rows = mergeCopies([
        ...loaded('a', [song('1'), song('2')]).map(at(200)), ...loaded('b', [song('1')]).map(at(5)), ...loaded('c', [song('3'), song('4')]).map(at(5))
    ]);
    assert.deepEqual(countByPlaylist(rows, '30d', () => true, NOW).map(({ id, count }) => [id, count]), [['c', 2], ['b', 1]]);
    assert.deepEqual(countByPlaylist(rows, 'any', () => true, NOW).map(({ id, count }) => [id, count]), [['a', 2], ['c', 2], ['b', 1]]);
    const isMine = ({ sourcePlaylist }) => sourcePlaylist.id !== 'c';
    assert.deepEqual(countByPlaylist(rows, 'any', isMine, NOW).map(({ id }) => id), ['a', 'b']);
});

test('Dashboard: only the days the user added a song count, not those of other people', () => {
    const copy = (playlist, days, addedBy) => ({
        track: song('1'), sourcePlaylist: playlist, added_by: addedBy && { id: addedBy }, _addedAtMs: NOW - days * DAY
    });
    const mine = { id: 'mine', owner: { id: 'me' } };
    const shared = { id: 'shared', owner: { id: 'you' }, collaborative: true };
    const followed = { id: 'followed', owner: { id: 'you' } };
    const isMine = (item) => isAddedBy(item, 'me');
    const daysAgo = (...copies) => {
        const [{ _addedAtMs: at }] = withOwnDates(mergeCopies(copies), isMine);
        return at && Math.round((NOW - at) / DAY);
    };
    assert.equal(daysAgo(copy(followed, 900, 'you'), copy(mine, 5, 'me')), 5);
    assert.equal(daysAgo(copy(shared, 50, 'you'), copy(shared, 20, 'me'), copy(mine, 5)), 20);
    assert.equal(daysAgo(copy(followed, 900, 'you'), copy(shared, 50, 'you')), 0);
    assert.equal(daysAgo(copy({ id: PLAYLIST_IDS.LIKED_SONGS }, 7)), 7);
});

test('Dashboard: a long playing time also in days, months and years', () => {
    const hour = 60;
    const day = 24 * hour;
    assert.equal(describeLongTime(23 * hour + 59), null);
    assert.equal(describeLongTime(day), '1 day');
    assert.equal(describeLongTime(184 * hour + 29), '7 days, 16 hr');
    assert.equal(describeLongTime(30 * day + 5), '1 month');
    assert.equal(describeLongTime((2 * 365 + 60 + 1) * day + hour), '2 years, 2 months, 1 day, 1 hr');
});

test('Dashboard: popularity in words, and why genres are unknown', () => {
    assert.deepEqual([null, 10, 40, 80].map(describePopularity), [
        'Spotify did not share it', 'Mostly lesser-known songs', 'Hits and lesser-known songs', 'Mostly hits'
    ]);
    const tracks = ['x', 'y', 'z'].map(id => ({ track: song(id) }));
    assert.deepEqual(explainUnknown(tracks, new Set(['artist-y'])), { failed: 1, unlisted: 2 });
});
