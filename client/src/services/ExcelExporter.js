/**
 * Turns songs into the tables of an Excel file: all songs, and if the user wants it an overview of their
 * playlists and a table for each of them. excelFile.js writes the file.
 */
import { isLikedSongs } from '../models/Playlist.js';
import { downloadFile } from '../utils/download.js';
import { isTrackUnplayableOrLocal } from './analysis.utils.js';
import { groupByPlaylist } from './trackViews.js';

const DAY_SECONDS = 24 * 60 * 60;
const DAY = 'd mmm yyyy';
const DATE_WIDTH = 14;
// By how much Spotify knows: "1996", "1996-05" or "1996-05-14"
const RELEASE_FORMATS = { 4: 'yyyy', 7: 'mmm yyyy', 10: DAY };

const linkTo = (kind, id) => `https://open.spotify.com/${kind}/${id}`;
const listOf = (things, key) => (things ?? []).map(thing => thing[key]).filter(Boolean).join(', ');

/** Excel has no time zones, so it gets the time that was on the clock of the user. */
const onClock = (time) => new Date(time - new Date(time).getTimezoneOffset() * 60000);
const dateCell = (time, format) => (time > 0 ? { value: onClock(time), format } : null);

/** A part of a day, which is how Excel adds up and sorts times. */
const lengthCell = (ms, format = '[m]:ss') => (ms > 0 ? { value: Math.floor(ms / 1000) / DAY_SECONDS, format } : null);

const releaseCell = (text) => {
    const format = RELEASE_FORMATS[text?.length];
    const value = new Date(text);
    // Excel starts in 1900, and Spotify sends "0000" for some songs
    return format && value.getUTCFullYear() >= 1900 ? { value, format } : null;
};

const describeStatus = (item) => {
    if (item.track.is_local) return 'Local file';
    return isTrackUnplayableOrLocal(item) ? 'Unavailable' : '';
};

const COPY_NAMES = { KEEP: 'Keep', REMOVE: 'Extra copy' };

/**
 * The columns to choose from. `read(item, place, context)` returns a cell for excelFile.js, or something
 * empty, and `context` is described at `exportSongs`. The main columns are chosen from the
 * start. `width` is only for what is not as long as its text.
 */
export const EXPORT_FIELDS = [
    { key: 'place', label: '#', name: 'Number (#)', isMain: true, read: (item, place) => place },
    {
        key: 'track_name',
        label: 'Song',
        isMain: true,
        read: ({ track }) => track.name && { value: track.name, url: track.id && linkTo('track', track.id) }
    },
    { key: 'artist_names', label: 'Artists', isMain: true, read: ({ track }) => listOf(track.artists, 'name') },
    { key: 'album_name', label: 'Album', isMain: true, read: ({ track }) => track.album?.name },
    {
        key: 'available_in_playlists',
        label: 'Playlists',
        isMain: true,
        read: (item) => item.sourcePlaylists?.join(', ') || item.sourcePlaylist?.name
    },
    { key: 'genre', label: 'Genre', isMain: true, read: (item, place, { genreOf }) => genreOf?.(item) },
    { key: 'track_duration_ms', label: 'Length', isMain: true, read: ({ track }) => lengthCell(track.duration_ms) },
    { key: 'album_release_date', label: 'Released', width: DATE_WIDTH, isMain: true, read: ({ track }) => releaseCell(track.album?.release_date) },
    {
        key: 'added_at',
        label: 'Added',
        width: DATE_WIDTH,
        isMain: true,
        read: (item) => (item.sourcePlaylist?.isHistory ? null : dateCell(item._addedAtMs, DAY))
    },
    {
        key: 'played_at',
        label: 'Played',
        width: 19,
        isMain: true,
        read: (item) => (item.sourcePlaylist?.isHistory ? dateCell(item._addedAtMs, `${DAY} hh:mm`) : null)
    },
    { key: 'track_popularity', label: 'Popularity', isMain: true, read: ({ track }) => track.popularity },
    {
        key: 'duplicate',
        label: 'Duplicate',
        isMain: true,
        read: (item, place, { duplicateStatus }) => COPY_NAMES[duplicateStatus?.[item._selectionKey]]
    },
    { key: 'status', label: 'Status', isMain: true, read: describeStatus },
    { key: 'arabic_reason', label: 'Why Arabic', isMain: true, read: (item) => item._isArabic && item._arabicReason },
    { key: 'track_explicit', label: 'Explicit', read: ({ track }) => (track.explicit ? 'Yes' : 'No') },
    { key: 'track_number', label: 'Track number', read: ({ track }) => track.track_number },
    { key: 'disc_number', label: 'Disc number', read: ({ track }) => track.disc_number },
    { key: 'album_type', label: 'Album type', read: ({ track }) => track.album?.album_type },
    { key: 'track_isrc', label: 'ISRC', read: ({ track }) => track.external_ids?.isrc },
    { key: 'spotify_url', label: 'Song link', read: ({ track }) => track.id && linkTo('track', track.id) },
    { key: 'uri', label: 'Spotify URI', read: ({ track }) => track.uri },
    { key: 'track_id', label: 'Song ID', read: ({ track }) => track.id },
    { key: 'album_id', label: 'Album ID', read: ({ track }) => track.album?.id },
    { key: 'artist_ids', label: 'Artist IDs', read: ({ track }) => listOf(track.artists, 'id') }
];

export const ALL_FIELD_KEYS = EXPORT_FIELDS.map(field => field.key);
export const MAIN_FIELD_KEYS = EXPORT_FIELDS.filter(field => field.isMain).map(field => field.key);

/** All columns of the first version, which every browser remembered, also when the user never chose any. */
const FIRST_FIELD_KEYS = [
    'track_name', 'available_in_playlists', 'artist_names', 'album_name', 'track_popularity', 'track_duration_ms',
    'track_explicit', 'track_number', 'disc_number', 'album_release_date', 'album_type', 'artist_ids', 'album_id',
    'track_id', 'track_isrc', 'added_at', 'spotify_url', 'uri'
];

/** The columns that were saved, without any that no longer exist. The main ones by default. */
export const restoreExportFields = (saved) => {
    const valid = Array.isArray(saved) ? ALL_FIELD_KEYS.filter(key => saved.includes(key)) : [];
    const wasNeverChosen = valid.length === FIRST_FIELD_KEYS.length && FIRST_FIELD_KEYS.every(key => valid.includes(key));
    return valid.length > 0 && !wasNeverChosen ? valid : MAIN_FIELD_KEYS;
};

const isEmpty = (cell) => cell === undefined || cell === null || cell === '' || cell === false;

/** The columns that have something to show for these songs. */
export const findFilledFields = (items, context) =>
    EXPORT_FIELDS.filter(({ read }) => items.some((item, i) => !isEmpty(read(item, i + 1, context))));

/** Every copy of the songs under its playlist, in the order of that playlist. */
export const groupCopies = (items, playlists) =>
    groupByPlaylist(items.flatMap(item => item._instances ?? [item]), playlists)
        .map(({ playlist, tracks }) => ({ playlist, copies: tracks.sort((a, b) => a._place - b._place) }));

const LONGEST_SHEET_NAME = 31;
// "History" is a name that Excel keeps for itself
const RESERVED_NAMES = ['history'];

/** At most `length` long, and without a half emoji or an apostrophe at the end. */
const cut = (text, length) => text.slice(0, length).replace(/[\uD800-\uDBFF]$/, '').replace(/[' ]+$/, '');

/** Names that Excel accepts for sheets: short, without some characters, and each of them once. */
export const nameSheets = (names) => {
    const taken = new Set(RESERVED_NAMES);
    return names.map(name => {
        const clean = (name ?? '').replace(/[\\/?*:[\]\p{Cc}]/gu, ' ').replace(/\s+/g, ' ').replace(/^[' ]+|[' ]+$/g, '') || 'Playlist';
        let unique = cut(clean, LONGEST_SHEET_NAME);
        for (let i = 2; taken.has(unique.toLowerCase()); i++) {
            const ending = ` (${i})`;
            unique = cut(clean, LONGEST_SHEET_NAME - ending.length) + ending;
        }
        taken.add(unique.toLowerCase());
        return unique;
    });
};

const songTable = (name, items, fields, context) => ({
    name,
    columns: fields,
    rows: items.map((item, i) => fields.map(({ read }) => {
        const cell = read(item, i + 1, context);
        return isEmpty(cell) ? null : cell;
    }))
});

const sumLength = (copies) => copies.reduce((sum, { track }) => sum + (track.duration_ms || 0), 0);

const overviewTable = (name, groups, tableNames) => ({
    name,
    columns: [{ label: 'Playlist' }, { label: 'Songs' }, { label: 'Length', width: 12 }, { label: 'Owner' }, { label: 'On Spotify' }],
    rows: groups.map(({ playlist, copies }, i) => [
        { value: playlist.name || tableNames[i], table: tableNames[i] },
        copies.length,
        lengthCell(sumLength(copies), '[h]:mm:ss'),
        playlist.owner?.display_name || null,
        { value: 'Open', url: isLikedSongs(playlist) ? 'https://open.spotify.com/collection/tracks' : linkTo('playlist', playlist.id) }
    ])
});

/** The tables of the file, for `createExcelFile`. The options are described at `exportSongs`. */
export const buildTables = (items, { fieldKeys, hasPlaylistSheets = false, playlists = [], ...context }) => {
    const fields = findFilledFields(items, context).filter(({ key }) => fieldKeys.includes(key));
    if (!hasPlaylistSheets) return [songTable('Songs', items, fields, context)];

    const groups = groupCopies(items, playlists);
    const [songs, overview, ...names] = nameSheets(['Songs', 'Playlists', ...groups.map(({ playlist }) => playlist.name)]);
    // On the sheet of a playlist, every row would have the same name there
    const ownFields = fields.filter(({ key }) => key !== 'available_in_playlists');
    return [
        songTable(songs, items, fields, context),
        overviewTable(overview, groups, names),
        ...groups.map(({ copies }, i) => songTable(names[i], copies, ownFields, context))
    ];
};

/**
 * Downloads songs as an Excel file.
 * - `fieldKeys`: the columns, which are left out when they would be empty
 * - `hasPlaylistSheets`: whether to add an overview and a sheet for each of the `playlists`
 * - `duplicateStatus`: which copies are extra, in Duplicates only
 * - `genreOf(item)`: the genre of a song in words
 */
export const exportSongs = async (items, fileName, options) => {
    // The Excel library is large, so it is only downloaded when it is needed
    const { createExcelFile } = await import('./excelFile.js');
    downloadFile(fileName, await createExcelFile(buildTables(items, options)));
};
