import test from 'node:test';
import assert from 'node:assert/strict';
import xlsx from 'xlsx';
import { describeGenre, guessGenres, splitByGenre } from '../src/services/analysis.utils.js';
import { createExcelFile } from '../src/services/excelFile.js';
import {
    ALL_FIELD_KEYS, MAIN_FIELD_KEYS, buildTables, findFilledFields, nameSheets, restoreExportFields
} from '../src/services/ExcelExporter.js';

const MIX = { id: 'mix', name: 'Mix', owner: { display_name: 'Me' } };
const PARTY = { id: 'party', name: "Dad's party / 2024", owner: { display_name: 'Dad' } };
const LIKED = { id: 'LIKED_SONGS', name: 'Liked Songs' };

const track = {
    id: 't1',
    uri: 'spotify:track:t1',
    name: '=1+1 "A" & <b>',
    popularity: 0,
    duration_ms: 200900,
    explicit: true,
    artists: [{ id: 'a1', name: 'عمرو دياب' }, { id: 'a2', name: 'Artist 2' }],
    album: { id: 'al1', name: 'Album 1', release_date: '2024-01-31', album_type: 'single' },
    external_ids: { isrc: 'US12345' }
};
const copy = (playlist, place, changes = {}) => ({
    sourcePlaylist: playlist,
    _place: place,
    _addedAtMs: new Date(2026, 0, 15, 23, 30).getTime(),
    _selectionKey: `${playlist.id}::${place}`,
    track: { ...track, ...changes }
});
const row = (...copies) => ({ ...copies[0], sourcePlaylists: copies.map(one => one.sourcePlaylist.name), _instances: copies });

/** Writes the file and reads it back: its sheets, and the rows of each as objects. */
const roundTrip = async (items, options) => {
    const file = await (await createExcelFile(buildTables(items, { fieldKeys: ALL_FIELD_KEYS, ...options }))).arrayBuffer();
    const { Sheets: sheets, SheetNames: names, files } = xlsx.read(file, { cellNF: true, bookFiles: true });
    const rows = Object.fromEntries(names.map(name => [name, xlsx.utils.sheet_to_json(sheets[name])]));
    const xml = (number) => new TextDecoder().decode(files[`xl/worksheets/sheet${number}.xml`].content);
    return { sheets, names, rows, xml };
};

/** The cell under a heading, in the first row of songs. */
const cellOf = (sheet, label) => {
    const { e: { c: last } } = xlsx.utils.decode_range(sheet['!ref']);
    const column = Array.from({ length: last + 1 }, (_, c) => c).find(c => sheet[xlsx.utils.encode_cell({ r: 0, c })]?.v === label);
    return sheet[xlsx.utils.encode_cell({ r: 1, c: column })];
};

test('Excel: every column is filled, and a name that starts with "=" stays text with a link', async () => {
    const item = { ...row(copy(MIX, 0), copy(LIKED, 4)), _isArabic: true, _arabicReason: 'Arabic script in artist' };
    const { sheets, names, rows: { Songs: [song] } } = await roundTrip([item], { genreOf: () => 'Pop & Dance' });
    assert.deepEqual(names, ['Songs']);
    assert.equal(song['#'], 1);
    assert.equal(song.Song, '=1+1 "A" & <b>');
    const title = cellOf(sheets.Songs, 'Song');
    assert.equal(title.f, undefined);
    assert.equal(title.l.Target, 'https://open.spotify.com/track/t1');
    assert.equal(song.Playlists, 'Mix, Liked Songs');
    assert.equal(song.Artists, 'عمرو دياب, Artist 2');
    assert.equal(song.Genre, 'Pop & Dance');
    assert.equal(song.Popularity, 0);
    assert.equal(song.Explicit, 'Yes');
    assert.equal(song.ISRC, 'US12345');
    assert.equal(song['Why Arabic'], 'Arabic script in artist');
});

test('Excel: lengths and dates are real ones, so that Excel can sort them and add them up', async () => {
    const { sheets: { Songs: sheet } } = await roundTrip([copy(MIX, 0)]);
    const length = cellOf(sheet, 'Length');
    assert.equal(length.t, 'n');
    assert.equal(Math.round(length.v * 24 * 60 * 60), 200);
    assert.equal(length.z, '[m]:ss');
    const dayOf = (cell) => xlsx.SSF.format('yyyy-mm-dd', cell.v);
    assert.equal(dayOf(cellOf(sheet, 'Released')), '2024-01-31');
    // Late in the evening, which is the next day elsewhere
    assert.equal(xlsx.SSF.format('yyyy-mm-dd hh:mm', cellOf(sheet, 'Added').v), '2026-01-15 23:30');
});

test('Excel: a release date shows only what Spotify knows', async () => {
    const release = async (date) => {
        const { sheets } = await roundTrip([copy(MIX, 0, { album: { release_date: date } })]);
        const cell = cellOf(sheets.Songs, 'Released');
        return cell && xlsx.SSF.format(cell.z, cell.v);
    };
    assert.equal(await release('1996'), '1996');
    assert.equal(await release('1996-05'), 'May 1996');
    assert.equal(await release('1996-05-14'), '14 May 1996');
    assert.equal(await release('0000'), undefined);
    assert.equal(await release(undefined), undefined);
});

test('Excel: the heading stays in view, has filters, and is wide enough', async () => {
    const { sheets: { Songs: sheet }, xml } = await roundTrip([copy(MIX, 0)], { fieldKeys: ['track_name', 'artist_names'] });
    assert.equal(sheet['!autofilter'].ref, 'A1:B2');
    assert.match(xml(1), /<pane [^>]*ySplit="1"[^>]*state="frozen"/);
    assert.match(xml(1), /<cols>/);
});

test('Excel: only the chosen columns, and none that would be empty', async () => {
    const { rows } = await roundTrip([copy(MIX, 0, { popularity: undefined })], { fieldKeys: ['album_name', 'track_name', 'track_popularity', 'status'] });
    assert.deepEqual(Object.keys(rows.Songs[0]), ['Song', 'Album']);
    const filled = findFilledFields([copy(MIX, 0, { popularity: undefined })], {}).map(field => field.key);
    ['track_popularity', 'status', 'duplicate', 'genre', 'played_at', 'arabic_reason'].forEach(key => assert.ok(!filled.includes(key), key));
});

test('Excel: says which copies are extra, what does not play, and when a song was played', async () => {
    const items = [copy(MIX, 0), copy(MIX, 1, { is_playable: false }), copy(MIX, 2, { is_local: true, id: null })];
    const { rows, sheets } = await roundTrip(items, { duplicateStatus: { 'mix::0': 'KEEP', 'mix::1': 'REMOVE' } });
    assert.deepEqual(rows.Songs.map(song => song.Duplicate), ['Keep', 'Extra copy', undefined]);
    assert.deepEqual(rows.Songs.map(song => song.Status), [undefined, 'Unavailable', 'Local file']);
    assert.equal(sheets.Songs.B4.l, undefined);

    const played = await roundTrip([copy({ id: 'TOP_recent', name: 'Recent 50', isHistory: true }, 0)]);
    assert.ok(cellOf(played.sheets.Songs, 'Played'));
    assert.ok(!('Added' in played.rows.Songs[0]));
});

test('Excel: a sheet for each playlist, in its own order and with every copy, and an overview that links to them', async () => {
    const one = row(copy(PARTY, 1), copy(MIX, 2), copy(MIX, 0));
    const other = row(copy(MIX, 1, { id: 't2', name: 'Other', duration_ms: 3600000 }));
    const { sheets, names, rows } = await roundTrip([one, other], { hasPlaylistSheets: true, playlists: [MIX, PARTY] });
    assert.deepEqual(names, ['Songs', 'Playlists', 'Mix', "Dad's party 2024"]);
    assert.equal(rows.Songs.length, 2);
    assert.deepEqual(rows.Mix.map(song => song.Song), [track.name, 'Other', track.name]);
    assert.deepEqual(rows.Mix.map(song => song['#']), [1, 2, 3]);
    assert.ok(!('Playlists' in rows.Mix[0]));
    assert.deepEqual(rows.Playlists.map(playlist => [playlist.Playlist, playlist.Songs, playlist.Owner]), [
        ['Mix', 3, 'Me'],
        [PARTY.name, 1, 'Dad']
    ]);
    assert.equal(xlsx.SSF.format(sheets.Playlists.C2.z, sheets.Playlists.C2.v), '1:06:41');
    assert.equal(sheets.Playlists.A3.l.Target, "#'Dad''s party 2024'!A1");
    assert.equal(sheets.Playlists.E2.l.Target, 'https://open.spotify.com/playlist/mix');
});

test('Excel: any playlist name becomes a name that Excel accepts', () => {
    assert.deepEqual(
        nameSheets(['Songs', 'songs', '[a]/b:c*?\\', "'quoted'", '', '???', 'History']),
        ['Songs', 'songs (2)', 'a b c', 'quoted', 'Playlist', 'Playlist (2)', 'History (2)']
    );
    const long = 'A very long playlist name that goes on';
    assert.deepEqual(nameSheets([long, long]), ['A very long playlist name that', 'A very long playlist name t (2)']);
    assert.deepEqual(nameSheets([`${'a'.repeat(30)}'s songs`, undefined]), ['a'.repeat(30), 'Playlist']);
    // The limit falls in the middle of the emoji
    assert.deepEqual(nameSheets([`${'a'.repeat(30)}🎵`]), ['a'.repeat(30)]);
});

test('Excel: a genre that comes from other songs of the artist is marked, and is the one Insights shows', () => {
    const song = (...ids) => ({ track: { artists: ids.map(id => ({ id, name: id })) } });
    const songs = [song('known'), song('unknown', 'known'), song('unknown'), song('nobody')];
    const genres = new Map([['known', ['indie rock']]]);
    const guesses = guessGenres(songs, genres);
    assert.deepEqual(songs.map(item => describeGenre(item, genres, guesses)), ['Rock & Indie', 'Rock & Indie', 'Rock & Indie (likely)', '']);
    const rock = splitByGenre(songs, genres, guesses).find(bucket => bucket.name === 'Rock & Indie');
    assert.deepEqual([rock.count, rock.guessed], [3, 1]);
});

test('Excel: saved columns that no longer exist are dropped, and all columns of the first version were never a choice', () => {
    assert.deepEqual(restoreExportFields(['danceability', 'track_name']), ['track_name']);
    assert.deepEqual(restoreExportFields(['danceability']), MAIN_FIELD_KEYS);
    assert.deepEqual(restoreExportFields(null), MAIN_FIELD_KEYS);
    assert.deepEqual(restoreExportFields(ALL_FIELD_KEYS), ALL_FIELD_KEYS);
    const firstVersion = ALL_FIELD_KEYS.filter(key => !['place', 'genre', 'played_at', 'duplicate', 'status', 'arabic_reason'].includes(key));
    assert.equal(firstVersion.length, 18);
    assert.deepEqual(restoreExportFields(firstVersion), MAIN_FIELD_KEYS);
});
