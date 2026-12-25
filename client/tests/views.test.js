import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_OPTIONS, restoreOptions } from '../src/config/options.js';
import { PLAYLIST_IDS, canEditPlaylist, createLikedSongs, isLikedSongs } from '../src/models/Playlist.js';
import { getMusicProvider } from '../src/providers/ProviderFactory.js';
import {
    calculatePlaylistStats,
    calculateTopArtists,
    comparePlaylistTracks,
    countByDecade,
    genreNameOf,
    guessGenres,
    splitByGenre
} from '../src/services/analysis.utils.js';
import { NO_CORRECTIONS, correct } from '../src/services/arabicCorrections.js';
import { findLastCopies, planRemoval, planReplacements, sortUnavailable } from '../src/services/changePlans.js';
import { DuplicateDetector } from '../src/services/DuplicateDetector.js';
import { describeScan } from '../src/services/scanStatus.js';
import { findRange, summarizeTicks } from '../src/services/tickSummary.js';
import { NO_FILTERS, countByYearAdded, filterTracks, findUnsorted, groupByPlaylist, markArabic, mergeCopies } from '../src/services/trackViews.js';
import { describeAgo, describeDate, extractReleaseYear, formatDuration, plural, toDay } from '../src/utils/formatters.js';
import { pickImage } from '../src/utils/images.js';
import { normalizeRecordingTitle, normalizeTitle, remasterOf } from '../src/utils/textMatch.js';
import { loaded, song } from './helpers.js';

const idsOf = (items) => items.map(item => item.track.id);

test('Formatters', () => {
    assert.equal(formatDuration(215000), '3:35');
    assert.equal(formatDuration(65000), '1:05');
    assert.equal(formatDuration(0), '0:00');
    assert.equal(formatDuration(-10), '0:00');
    assert.equal(extractReleaseYear('2022-09-20'), '2022');
    assert.equal(extractReleaseYear(null), '');
    assert.equal(plural(1, 'song'), '1 song');
    assert.equal(plural(0, 'song'), '0 songs');
});

test('Formatters: days, and how long ago', () => {
    assert.equal(toDay(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
    assert.equal(describeDate('2024'), '2024');
    assert.match(describeDate('2024-05'), /2024/);
    assert.notEqual(describeDate('2024-05'), describeDate('2024-06'));
    assert.match(describeDate('2024-05-17'), /17/);
    const now = Date.parse('2026-12-25T12:00:00Z');
    const words = (minutes) => describeAgo(now - minutes * 60000, now);
    assert.match(words(5), /5/);
    assert.match(words(59), /59/);
    assert.match(words(125), /2/);
    assert.match(words(3 * 24 * 60 + 30), /3/);
    // The clock of this computer can be behind the one of Spotify
    assert.equal(words(-5), words(0));
});

test('Pictures: the smallest one that is large enough', () => {
    const images = [640, 300, 64].map(width => ({ url: `${width}`, width }));
    assert.deepEqual([64, 100, 300, 600, 2000].map(width => pickImage(images, width)), ['64', '300', '300', '640', '640']);
    assert.equal(pickImage([], 64), undefined);
    assert.equal(pickImage(undefined, 64), undefined);
});

test('Playlists: Liked Songs, own and shared playlists can be edited', () => {
    const liked = createLikedSongs(42);
    assert.equal(liked.id, PLAYLIST_IDS.LIKED_SONGS);
    assert.equal(liked.tracks.total, 42);
    assert.equal(isLikedSongs(liked), true);
    assert.equal(canEditPlaylist(liked, 'me'), true);
    assert.equal(canEditPlaylist({ id: 'p', owner: { id: 'me' } }, 'me'), true);
    assert.equal(canEditPlaylist({ id: 'p', owner: { id: 'x' } }, 'me'), false);
    assert.equal(canEditPlaylist({ id: 'p', owner: { id: 'x' }, collaborative: true }, 'me'), true);
    assert.equal(canEditPlaylist({ id: 'p' }, undefined), false);
    assert.equal(canEditPlaylist(undefined, 'me'), false);
});

test('Playlist links: every form that Spotify gives is understood, and nothing else', () => {
    const { extractPlaylistIdFromInput: parse } = getMusicProvider();
    const id = '37i9dQZF1DXcBWIGoYBM5M';
    [
        `https://open.spotify.com/playlist/${id}?si=123`,
        `open.spotify.com/playlist/${id}`,
        `https://open.spotify.com/intl-de/playlist/${id}`,
        `https://open.spotify.com/embed/playlist/${id}?utm_source=generator`,
        `https://open.spotify.com/user/someone/playlist/${id}`,
        `spotify:playlist:${id}`,
        `  ${id} `
    ].forEach(text => assert.equal(parse(text), id, text));
    [
        '', null, 'hello', `https://open.spotify.com/track/${id}`, `https://open.spotify.com/album/${id}`,
        `https://open.spotify.com/playlist/${id}extra`, `spotify:track:${id}`, '../me/tracks'
    ].forEach(text => assert.equal(parse(text), null, String(text)));
});

test('Options: damaged or outdated saved options fall back to the defaults', () => {
    assert.deepEqual(restoreOptions(null), DEFAULT_OPTIONS);
    assert.deepEqual(restoreOptions({ keepStrategy: 'newest', strictArabic: true }), {
        ...DEFAULT_OPTIONS, keepStrategy: 'newest', strictArabic: true
    });
    assert.deepEqual(restoreOptions({ keepStrategy: 'gone', durationTolerance: 'x', scope: 5, extra: 1 }), DEFAULT_OPTIONS);
});

test('Insights: top artists, decades and totals', () => {
    const tracks = [
        song('1', { name: 'Old', duration_ms: 180000, popularity: 70, artists: [{ name: 'Amr' }, { name: 'Guest' }], album: { release_date: '1996-06-01' } }),
        song('2', { name: 'New', duration_ms: 3540000, popularity: 90, explicit: true, artists: [{ name: 'Amr' }], album: { release_date: '2024' } }),
        song('3', { duration_ms: 0, artists: [], album: {} })
    ].map(track => ({ track }));
    assert.deepEqual(calculateTopArtists([]), []);
    assert.deepEqual(calculateTopArtists(tracks), [{ name: 'Amr', count: 2 }]);
    assert.equal(calculateTopArtists(tracks, true).length, 2);
    assert.deepEqual(countByDecade(tracks), [{ decade: 2020, count: 1 }, { decade: 1990, count: 1 }]);
    // The song without a popularity does not pull the average down
    assert.deepEqual(calculatePlaylistStats(tracks), { minutes: 62, duration: '1 hr 2 min', averageMs: 1240000, explicitPercent: 33, avgPopularity: 80 });
    assert.deepEqual(calculatePlaylistStats([]), { minutes: 0, duration: '0 min', averageMs: 0, explicitPercent: 0, avgPopularity: null });
});

test('Insights: genres split every song into one group, with unknown genres apart', () => {
    const genreMap = new Map([['r', ['hip hop', 'trap']], ['o', ['indie rock']]]);
    const by = (id) => ({ track: song(id, { artists: [{ id }] }) });
    const buckets = splitByGenre([{ ...by('r'), _isArabic: true }, by('r'), by('o'), by('nobody')], genreMap);
    const counts = Object.fromEntries(buckets.map(b => [b.id, b.count]));
    assert.deepEqual(counts, {
        'gen-arabic': 1, 'gen-hiphop': 1, 'gen-pop': 0, 'gen-rock': 1, 'gen-electronic': 0, 'gen-chill': 0, 'gen-unknown': 1
    });
    // The largest first, and the unknown ones last
    assert.equal(buckets.at(-1).id, 'gen-unknown');
    assert.equal(splitByGenre([by('o'), by('o'), by('r')], genreMap)[0].id, 'gen-rock');
    assert.ok(buckets.every(b => b.pct === b.count * 25));
});

test('Insights: a song without a genre gets the one of other songs by the artist', () => {
    const genreMap = new Map([['rapper', ['hip hop']], ['rocker', ['rock']], ['nobody', []]]);
    const by = (id, ...artists) => ({ track: song(id, { artists: artists.map(a => ({ id: a })) }) });
    const library = [
        by('1', 'nobody', 'rapper'), by('2', 'nobody', 'rapper'), by('3', 'nobody', 'rocker'), by('4', 'nobody'),
        { ...by('5', 'singer'), _isArabic: true }, by('6', 'singer'),
        by('7', 'torn', 'rapper'), by('8', 'torn', 'rocker'), by('9', 'torn'), by('10', 'alone')
    ];
    const guesses = guessGenres(library, genreMap);
    assert.deepEqual([...guesses], [['nobody', 'hiphop'], ['singer', 'arabic']]);

    const show = (buckets) => Object.fromEntries(buckets.filter(b => b.count > 0).map(b => [b.id, [b.count, b.guessed]]));
    assert.deepEqual(show(splitByGenre(library, genreMap, guesses)), {
        'gen-arabic': [2, 1], 'gen-hiphop': [4, 1], 'gen-rock': [2, 0], 'gen-unknown': [2, 0]
    });
    assert.equal(show(splitByGenre(library, genreMap))['gen-unknown'][0], 4);
});

test('Insights: a genre has the same name in a chart and in a rule', () => {
    const buckets = splitByGenre([], new Map());
    assert.ok(buckets.length >= 7);
    buckets.forEach(({ id, name }) => assert.equal(genreNameOf(id), name));
    assert.equal(genreNameOf(null), null);
    assert.equal(genreNameOf('gen-gone'), null);
});

test('Compare: missing, shared and merged songs', () => {
    const [a, b] = [[song('1'), song('2')], [song('2'), song('3')]].map(list => list.map(track => ({ track })));
    assert.deepEqual(idsOf(comparePlaylistTracks(a, b, 'diff')), ['1']);
    assert.deepEqual(idsOf(comparePlaylistTracks(a, b, 'shared')), ['2']);
    assert.deepEqual(idsOf(comparePlaylistTracks(a, b, 'union')), ['1', '2', '3']);
});

test('Views: one row per song, with every playlist it is in', () => {
    const tracks = [...loaded('p', [song('a'), song('b')]), ...loaded('q', [song('a'), song('a')])];
    const rows = mergeCopies(tracks);
    assert.deepEqual(idsOf(rows), ['a', 'b']);
    assert.deepEqual(rows[0].sourcePlaylists, ['p', 'q']);
    assert.equal(rows[0]._instances.length, 3);
});

test('Views: what the user said about a song wins over the detection', () => {
    const tracks = loaded('p', [song('a', { name: 'Habibi' }), song('b', { name: 'Yellow' })]);
    let corrections = correct(NO_CORRECTIONS, [tracks[0].track], false);
    corrections = correct(corrections, [tracks[1].track], true);
    const marked = markArabic(tracks, { strictMode: false, genreMap: new Map(), corrections });
    assert.deepEqual(marked.map(t => [t._isArabic, t._arabicReason]), [
        [false, 'Marked not Arabic by you'],
        [true, 'Marked Arabic by you']
    ]);
    const show = (arabicView) => idsOf(filterTracks(marked, {
        filters: { ...NO_FILTERS, arabicView }, genreTracks: null, isArabicView: true, sortBy: 'default'
    }));
    assert.deepEqual(show('arabic'), ['b']);
    assert.deepEqual(show('other'), ['a']);
});

test('Views: filters combine, and sorting comes last', () => {
    const tracks = loaded('Mix', [
        song('1', { name: 'Zed', artists: [{ name: 'Main' }, { name: 'Guest' }] }),
        song('2', { name: 'Alpha', artists: [{ name: 'Guest' }] }),
        song('3', { name: 'Beta', artists: [{ name: 'Guest' }], is_playable: false })
    ]).map((item, i) => ({ ...item, _releaseYear: 1999 + i }));
    const show = (filters, genreTracks = null) => idsOf(filterTracks(tracks, {
        filters: { ...NO_FILTERS, ...filters }, genreTracks, isArabicView: false, sortBy: 'title'
    }));
    assert.deepEqual(show({}), ['2', '3', '1']);
    assert.deepEqual(show({ artist: 'Guest' }), ['2', '3']);
    assert.deepEqual(show({ artist: 'Guest', includeCollabs: true }), ['2', '3', '1']);
    assert.deepEqual(show({ decade: 2000 }), ['2', '3']);
    assert.deepEqual(show({ decade: 2000, onlyUnavailable: true }), ['3']);
    assert.deepEqual(show({ search: ' GUEST ' }, [tracks[0]]), ['1']);
    assert.deepEqual(show({ search: 'mix' }), ['2', '3', '1']);
});

test('Views: songs by country, popularity and day', () => {
    const tracks = loaded('Mix', [
        song('1', { popularity: 0 }), song('2', { popularity: 39 }), song('3', { popularity: 100 }), song('4')
    ]).map((item, i) => ({ ...item, _addedAtMs: new Date(2026, 11, 20 + i, 23).getTime() }));
    const countryMap = new Map([['artist-1', 'EG'], ['artist-2', 'EG'], ['artist-3', null]]);
    const show = (filters) => idsOf(filterTracks(tracks, {
        filters: { ...NO_FILTERS, ...filters }, genreTracks: null, countryMap, isArabicView: false, sortBy: 'default'
    }));
    assert.deepEqual(show({ country: 'EG' }), ['1', '2']);
    assert.deepEqual(show({ country: 'unknown' }), ['3', '4']);
    assert.deepEqual([0, 20, 40, 80].map(popularity => show({ popularity })), [['1'], ['2'], [], ['3']]);
    assert.deepEqual(show({ day: '2026-12-21' }), ['2']);
    assert.deepEqual(show({ added: '2026-12' }), ['1', '2', '3', '4']);
    assert.deepEqual(show({ added: '2026-11' }), []);
    assert.deepEqual(show({ added: '2026-12', day: '2026-12-22', country: 'EG' }), []);
});

const addedOn = (item, date) => ({ ...item, _addedAtMs: date ? Date.parse(date) : 0 });

test('Views: songs by when they were added, counted from the first copy', () => {
    const [a, b, c, d] = loaded('p', [song('a'), song('b'), song('c'), song('d')]);
    const [again] = loaded('q', [song('a')]);
    const rows = mergeCopies([
        addedOn(a, '2026-06-01'), addedOn(b, '2026-02-10'), addedOn(c, '2023-12-30'), addedOn(d, null),
        addedOn(again, '2024-05-05')
    ]);
    const show = (added) => idsOf(filterTracks(rows, {
        filters: { ...NO_FILTERS, added }, genreTracks: null, isArabicView: false, sortBy: 'default', now: Date.parse('2026-03-01')
    }));
    assert.deepEqual(show('any'), ['a', 'b', 'c', 'd']);
    assert.deepEqual(show('30d'), ['b']);
    assert.deepEqual(show('this-year'), ['b']);
    assert.deepEqual(show('2024'), ['a']);
    assert.deepEqual(countByYearAdded(rows), [
        { year: 2023, count: 1 }, { year: 2024, count: 1 }, { year: 2025, count: 0 }, { year: 2026, count: 1 }
    ]);
    assert.deepEqual(countByYearAdded([]), []);
});

test('Views: unsorted songs are liked, and in none of the playlists the user owns', () => {
    const tracks = [
        ...loaded(PLAYLIST_IDS.LIKED_SONGS, [song('a'), song('b'), song('c')]),
        ...loaded('mine', [song('a')]),
        ...loaded('theirs', [song('b')])
    ];
    assert.deepEqual(idsOf(findUnsorted(tracks, playlist => playlist.id === 'mine')), ['b', 'c']);
});

test('Songs by playlist: every song is there, in the order of the playlists and of the list', () => {
    const [a, b, c, d] = [
        ...loaded('q', [song('a'), song('b')]),
        ...loaded(PLAYLIST_IDS.LIKED_SONGS, [song('c')]),
        ...loaded('p', [song('d')])
    ];
    const playlists = [createLikedSongs(4), { id: 'empty' }, { id: 'p' }, { id: 'q' }];
    const groups = groupByPlaylist([b, d, c, a], playlists);
    assert.deepEqual(groups.map(({ playlist, tracks }) => [playlist.id, idsOf(tracks)]), [
        [PLAYLIST_IDS.LIKED_SONGS, ['c']],
        ['p', ['d']],
        ['q', ['b', 'a']]
    ]);
    assert.deepEqual(groupByPlaylist([], playlists), []);
});

test('Duplicates: within one playlist or across them, by id or by title, artist and length', () => {
    const wegz = (id, duration, name = 'El Bakht') => song(id, { name, duration_ms: duration, artists: [{ name: 'Wegz' }] });
    const tracks = [...loaded('p', [wegz('1', 215000)]), ...loaded('q', [wegz('2', 217000, 'el bakht')])];
    const count = (options) => DuplicateDetector.clusterTracks(tracks, options).length;
    assert.equal(count({ matchCriteria: 'fuzzy', durationTolerance: 2, scope: 'cross' }), 1);
    assert.equal(count({ matchCriteria: 'fuzzy', durationTolerance: 1, scope: 'cross' }), 0);
    assert.equal(count({ matchCriteria: 'fuzzy', durationTolerance: 2, scope: 'per' }), 0);
    assert.equal(count({ matchCriteria: 'strict', scope: 'cross' }), 0);
    const sameId = [...loaded('p', [wegz('1', 215000)]), ...loaded('q', [wegz('1', 215000)])];
    const inBoth = DuplicateDetector.clusterTracks(sameId, { matchCriteria: 'strict', scope: 'cross' });
    assert.deepEqual(inBoth.map(copies => copies.map(copy => copy.sourcePlaylist.id)), [['p', 'q']]);
    assert.deepEqual(DuplicateDetector.clusterTracks(sameId, { matchCriteria: 'strict', scope: 'per' }), []);

    const twoLengths = loaded('p', [wegz('a', 200000), wegz('b', 201000), wegz('c', 260000), wegz('d', 261000)]);
    assert.equal(DuplicateDetector.clusterTracks(twoLengths, { scope: 'per' }).length, 2);
    assert.deepEqual(DuplicateDetector.clusterTracks([]), []);
});

test('Duplicates: editions are the same song, live versions and remixes are not', () => {
    const find = (...names) => DuplicateDetector.clusterTracks(
        loaded('p', names.map((name, i) => song(`${i}`, { name, artists: [{ name: 'Artist' }] }))), { scope: 'per' }
    ).length;
    assert.equal(find('Yellow', 'Yellow - Remastered 2011'), 1);
    assert.equal(find('Yellow', 'Yellow (feat. Someone)'), 1);
    assert.equal(find('Yellow', 'Yellow (Live)'), 0);
    assert.equal(find('Yellow', 'Yellow - Remix'), 0);
    // Titles without any letters
    assert.equal(find('+', '÷'), 0);
    assert.equal(find('+', '+'), 1);
    assert.equal(normalizeRecordingTitle('Hello (Live at Wembley)') === normalizeTitle('Hello'), false);
});

test('Duplicates: a playable copy is kept first, then the chosen one. Local files are left out', () => {
    const copy = (id, addedAt, popularity, extra) => ({
        _selectionKey: id,
        _addedAtMs: addedAt,
        sourcePlaylist: { id: 'p' },
        track: song(id, { name: 'Roma', popularity, artists: [{ name: 'Cairokee' }], ...extra })
    });
    const copies = [
        copy('dead', 1000, 99, { is_playable: false }),
        copy('first', 2000, 50),
        copy('popular', 3000, 85),
        copy('last', 4000, 10),
        copy('local', 500, 0, { is_local: true })
    ];
    const kept = (keepStrategy) => {
        const { duplicateStatusMap, duplicateRemoveCount } = DuplicateDetector.resolveDuplicateClusters(copies, { keepStrategy });
        assert.equal(duplicateRemoveCount, 3);
        assert.equal(duplicateStatusMap.local, undefined);
        return Object.keys(duplicateStatusMap).filter(key => duplicateStatusMap[key] === 'KEEP');
    };
    assert.deepEqual(kept('oldest'), ['first']);
    assert.deepEqual(kept('newest'), ['last']);
    assert.deepEqual(kept('popular'), ['popular']);
});

test('Duplicates: a remaster is a copy or another song, as the user chooses', () => {
    const names = ['Yellow', 'Yellow - 2011 Remaster', 'Yellow (Remastered 2011)', 'Yellow - Remastered', 'Yellow (2021 Digital Remaster)', 'Yellow - Radio Edit'];
    const find = (remastersMatch) => DuplicateDetector.clusterTracks(
        loaded('p', names.map((name, i) => song(`${i}`, { name, artists: [{ name: 'Coldplay' }] }))), { scope: 'per', remastersMatch }
    ).map(cluster => idsOf(cluster).sort().join());
    assert.deepEqual(find(true), ['0,1,2,3,4,5']);
    // The original and the radio edit are the same, and so are the two remasters of 2011
    assert.deepEqual(find(false), ['0,5', '1,2']);
    assert.deepEqual(['Remaster', 'The Remastered Heart', 'Yellow (Live)', 'Song (Remaster of Puppets) Live', null].map(remasterOf), ['', '', '', 'remaster', '']);
});

test('Duplicates: the original release is the earliest one that is not a remaster', () => {
    const copy = (id, name, released, added, extra) => ({
        _selectionKey: id,
        _addedAtMs: added,
        sourcePlaylist: { id: 'p' },
        track: song(id, { name, artists: [{ name: 'Queen' }], album: { release_date: released }, ...extra })
    });
    const kept = (...copies) => {
        const { duplicateStatusMap } = DuplicateDetector.resolveDuplicateClusters(copies, { keepStrategy: 'original' });
        return Object.keys(duplicateStatusMap).filter(key => duplicateStatusMap[key] === 'KEEP').join();
    };
    const remaster = copy('remaster', 'Song - Remastered 2011', '1975-11-21', 1);
    const hits = copy('hits', 'Song', '1981-10-26', 2);
    const single = copy('single', 'Song', '1975', 3);
    const undated = copy('undated', 'Song', undefined, 0);
    assert.equal(kept(remaster, hits, undated, single), 'single');
    assert.equal(kept(undated, remaster), 'undated');
    assert.equal(kept(copy('later', 'Song', '1975', 9), single), 'single');
    // A copy that plays still comes first
    assert.equal(kept(hits, copy('dead', 'Song', '1975', 1, { is_playable: false })), 'hits');
});

test('Removing: the user chooses when a song is in several playlists, unless the copies were picked', () => {
    const local = song('l', { is_local: true });
    const rows = mergeCopies([...loaded('mine', [song('a'), local]), ...loaded('mine2', [song('a')]), ...loaded('theirs', [song('a')])]);
    const canEdit = ({ id }) => id !== 'theirs';
    const show = (plan) => plan.map(group => [group.playlist.id, group.isEditable, group.isChecked, group.copies.length]);

    assert.deepEqual(show(planRemoval(rows, { canEdit, isPickedByCopy: false })), [
        ['mine', true, false, 1], ['mine2', true, false, 1], ['theirs', false, false, 1]
    ]);
    assert.deepEqual(show(planRemoval(rows, { canEdit, isPickedByCopy: true })), [
        ['mine', true, true, 1], ['mine2', true, true, 1], ['theirs', false, false, 1]
    ]);
    // Nothing to choose with one playlist, and nothing to do for local files
    assert.deepEqual(show(planRemoval(loaded('mine', [song('a')]), { canEdit, isPickedByCopy: false })), [['mine', true, true, 1]]);
    assert.deepEqual(planRemoval(loaded('mine', [local]), { canEdit, isPickedByCopy: false }), []);
});

test('Removing duplicates: finds the songs of which every copy is ticked', () => {
    const tracks = loaded('p', [song('a'), song('a'), song('a'), song('b'), song('b')]);
    const { duplicateGroups } = DuplicateDetector.resolveDuplicateClusters(tracks, { scope: 'per' });
    const [a1, a2, a3, b1, b2] = tracks;
    const last = (...items) => [...findLastCopies(items, duplicateGroups)];
    assert.deepEqual(last(a1, a2, a3, b1, b2), [a1._selectionKey, b1._selectionKey]);
    assert.deepEqual(last(a1, a2, b1, b2), [b1._selectionKey]);
    // The extra copies alone, or the copy to keep instead of an extra one
    assert.deepEqual(last(a2, a3, b2), []);
    assert.deepEqual(last(a1, a2, b1), []);
    assert.deepEqual([...findLastCopies(tracks, [])], []);
});

test('Select all: ticks only the extra copies in Duplicates, and every song in the other tools', () => {
    const tracks = loaded('p', [song('a'), song('a'), song('a'), song('b'), song('b')]);
    const { duplicateStatusMap } = DuplicateDetector.resolveDuplicateClusters(tracks, { scope: 'per' });
    const [a1, a2, a3, b1, b2] = tracks;
    const summary = (ticked, items = tracks, status = duplicateStatusMap) => {
        const { targets, count, isAll, text } = summarizeTicks(items, item => ticked.includes(item), status);
        return [targets.length, count, isAll, text];
    };
    assert.deepEqual(summarizeTicks(tracks, () => false, duplicateStatusMap).targets, [a2, a3, b2]);
    assert.deepEqual(summary([a2]), [3, 1, false, '1 of 3 extra copies selected']);
    assert.deepEqual(summary([a2, a3, b2]), [3, 3, true, '3 of 3 extra copies selected']);
    assert.deepEqual(summary([a1, a2, a3, b2]), [3, 4, true, '3 of 3 extra copies and 1 to keep selected']);
    assert.deepEqual(summary([b2], [b1, b2]), [1, 1, true, '1 of 1 extra copy selected']);
    // A filter can hide the extra copies
    assert.deepEqual(summary([], [a1]), [0, 0, false, '0 of 0 extra copies selected']);
    assert.deepEqual(summary([a1, a2], tracks, null), [5, 2, false, '2 of 5 selected']);
    assert.deepEqual(summary(tracks, tracks, null), [5, 5, true, '5 of 5 selected']);
});

test('Replacing: in a bulk replace only exact matches start ticked', () => {
    const rows = mergeCopies([...loaded('mine', [song('d1'), song('d2'), song('ok')]), ...loaded('theirs', [song('d1')])]);
    const replacements = { d1: { track: song('n1'), isExact: true }, d2: { track: song('n2'), isExact: false } };
    const plan = (isBulk) => planReplacements(rows, { replacements, canEdit: ({ id }) => id === 'mine', isBulk })
        .map(row => [row.dead.id, row.match.track.id, row.playlists.map(p => p.id).join(), row.isChecked]);
    assert.deepEqual(plan(true), [['d1', 'n1', 'mine', true], ['d2', 'n2', 'mine', false]]);
    assert.deepEqual(plan(false).map(row => row[3]), [true, true]);

    // Adding to Liked Songs is a choice, so it is never ticked for many songs at once
    const locked = (isBulk) => planReplacements(loaded('theirs', [song('d1')]), { replacements, canEdit: () => false, isBulk })[0];
    assert.equal(locked(true).isChecked, false);
    assert.equal(locked(false).isChecked, true);
    assert.deepEqual(locked(true).lockedPlaylists.map(p => p.id), ['theirs']);
});

test('Unavailable songs: those in playlists of others are solved once the user has a version that plays', () => {
    const rows = mergeCopies([
        ...loaded('mine', [song('both'), song('own')]), ...loaded('theirs', [song('both'), song('had'), song('other'), song('none')])
    ]);
    const replacements = {
        own: { track: song('n'), tier: 3 }, both: { track: song('n'), tier: 3 }, had: { track: song('n'), tier: 1 },
        other: { track: song('n'), tier: 0.5 }, none: { track: song('m'), tier: 3 }
    };
    const { lockedIds, solvedIds } = sortUnavailable(rows, { replacements, canEdit: ({ id }) => id === 'mine', ownIds: new Set(['n']) });
    assert.deepEqual([...lockedIds], ['had', 'other', 'none']);
    assert.deepEqual([...solvedIds], ['had']);
});

test('Loading banner: the playlists, their songs, the genres, then nothing', () => {
    const playlists = [{ id: 'a', name: 'A', count: 100 }, { id: 'b', name: 'B', count: 100 }];
    const songs = { a: loaded('a', Array.from({ length: 100 }, (_, i) => song(`${i}`))) };
    const list = describeScan({ isListLoading: true, playlists: [], songs: {}, progress: {}, genreProgress: null });
    const first = describeScan({ playlists, songs: {}, progress: {}, genreProgress: null });
    const second = describeScan({ playlists, songs, progress: { b: { loaded: 50, total: 100 } }, genreProgress: null });
    assert.equal(list.title, 'Loading your playlists');
    assert.ok(list.percent < first.percent);
    assert.equal(first.title, 'Loading A');
    assert.equal(first.detail, 'Playlist 1 of 2, 0 of 100 songs');
    assert.equal(second.title, 'Loading B');
    assert.equal(second.detail, 'Playlist 2 of 2, 50 of 100 songs');
    assert.ok(second.percent > first.percent);

    const all = { ...songs, b: [] };
    const last = describeScan({ playlists, songs: all, progress: {}, genreProgress: { done: 5, total: 10 } });
    assert.equal(last.title, 'Looking up genres');
    assert.equal(last.detail, '5 of 10 artists');
    assert.ok(last.percent > second.percent);
    assert.equal(describeScan({ playlists, songs: all, progress: {}, genreProgress: null }), null);
});

test('Ticks: a range goes from one song to another, both ways, without the copies to keep', () => {
    const rows = ['a', 'b', 'c', 'd'].map(_selectionKey => ({ _selectionKey }));
    const range = (from, to, status = null) => findRange(rows, from, rows[to], status).map(row => row._selectionKey).join('');
    assert.equal(range('b', 3), 'bcd');
    assert.equal(range('d', 1), 'bcd');
    assert.equal(range('a', 3, { a: 'REMOVE', b: 'KEEP', c: 'REMOVE', d: 'KEEP' }), 'acd');
    // Without a first song on the screen, only the clicked one
    assert.equal(range('gone', 2), 'c');
    assert.equal(range(null, 2), 'c');
});
