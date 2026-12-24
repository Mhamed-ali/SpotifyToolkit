/**
 * Exports songs to an Excel file. The Excel library is large, so it is only downloaded when it is needed.
 */

const nameList = (artists) => artists?.map(a => a.name).join(', ') || '';
const playlistNames = (item) => item.sourcePlaylists?.join(', ') || item.sourcePlaylist?.name || '';

export const EXPORT_FIELDS = [
    { key: 'track_name', label: 'Track Name', accessor: t => t.name || '', link: t => t.external_urls?.spotify },
    { key: 'available_in_playlists', label: 'Available in Playlists', accessor: (t, item) => playlistNames(item) },
    { key: 'artist_names', label: 'Artist Names', accessor: t => nameList(t.artists) },
    { key: 'album_name', label: 'Album Name', accessor: t => t.album?.name || '' },
    { key: 'track_popularity', label: 'Popularity', accessor: t => t.popularity ?? '' },
    { key: 'track_duration_ms', label: 'Duration (ms)', accessor: t => t.duration_ms ?? '' },
    { key: 'track_explicit', label: 'Explicit', accessor: t => (t.explicit ? 'Yes' : 'No') },
    { key: 'track_number', label: 'Track Number', accessor: t => t.track_number ?? '' },
    { key: 'disc_number', label: 'Disc Number', accessor: t => t.disc_number ?? '' },
    { key: 'album_release_date', label: 'Release Date', accessor: t => t.album?.release_date || '' },
    { key: 'album_type', label: 'Album Type', accessor: t => t.album?.album_type || '' },
    { key: 'artist_ids', label: 'Artist IDs', accessor: t => t.artists?.map(a => a.id).join(', ') || '' },
    { key: 'album_id', label: 'Album ID', accessor: t => t.album?.id || '' },
    { key: 'track_id', label: 'Track ID', accessor: t => t.id || '' },
    { key: 'track_isrc', label: 'ISRC', accessor: t => t.external_ids?.isrc || '' },
    { key: 'added_at', label: 'Added At', accessor: (t, item) => (item.added_at ? new Date(item.added_at).toISOString() : '') },
    { key: 'spotify_url', label: 'Track URL', accessor: t => t.external_urls?.spotify || '' },
    { key: 'uri', label: 'URI', accessor: t => t.uri || '' }
];

export const ALL_FIELD_KEYS = EXPORT_FIELDS.map(field => field.key);

/** The columns that were saved, without any that no longer exist. All of them by default. */
export const restoreExportFields = (saved) => {
    const valid = Array.isArray(saved) ? ALL_FIELD_KEYS.filter(key => saved.includes(key)) : [];
    return valid.length > 0 ? valid : ALL_FIELD_KEYS;
};

const QUICK_FIELDS = [
    EXPORT_FIELDS[0],
    { label: 'Artist', accessor: t => nameList(t.artists) },
    { label: 'Album', accessor: t => t.album?.name || '' },
    { label: 'Duration (m)', accessor: t => (t.duration_ms ? (t.duration_ms / 60000).toFixed(2) : '') },
    { label: 'Release Date', accessor: t => t.album?.release_date || '' },
    { label: 'Playlist Source', accessor: (t, item) => playlistNames(item) },
    { label: 'URI', accessor: t => t.uri || '' },
    { label: 'Match Reason', accessor: (t, item) => item._arabicReason || '' }
];

const buildSheet = ({ utils }, tracks, fields) => {
    const rows = tracks.map(item => fields.map(field => field.accessor(item.track, item)));
    const sheet = utils.aoa_to_sheet([fields.map(field => field.label), ...rows]);
    // Links are attached to the cells, so names are never read as formulas, even if they start with "="
    fields.forEach((field, c) => {
        if (!field.link) return;
        tracks.forEach((item, r) => {
            const url = field.link(item.track);
            const cell = sheet[utils.encode_cell({ r: r + 1, c })];
            if (url && cell) cell.l = { Target: url };
        });
    });
    return sheet;
};

const download = async (tracks, fields, fileName) => {
    const xlsx = await import('xlsx');
    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, buildSheet(xlsx, tracks, fields), 'Tracks');
    xlsx.writeFile(workbook, fileName);
};

/** Downloads the given songs with the chosen columns, in the order of EXPORT_FIELDS. */
export const exportTracks = (tracks, fieldKeys, fileName) =>
    download(tracks, EXPORT_FIELDS.filter(field => fieldKeys.includes(field.key)), fileName);

/** Downloads the main columns, and why each song counts as Arabic. */
export const exportQuickList = (tracks, fileName) => download(tracks, QUICK_FIELDS, fileName);
