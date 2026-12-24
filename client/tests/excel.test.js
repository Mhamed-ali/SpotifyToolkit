import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ALL_FIELD_KEYS, exportQuickList, exportTracks, restoreExportFields } from '../src/services/ExcelExporter.js';

const item = {
    added_at: '2026-01-01T00:00:00Z',
    sourcePlaylists: ['Playlist 1', 'Liked Songs'],
    sourcePlaylist: { name: 'Playlist 1' },
    _arabicReason: 'Arabic script in title',
    track: {
        id: 't1',
        uri: 'spotify:track:t1',
        name: '=1+1 "A"',
        popularity: 0,
        duration_ms: 200000,
        explicit: true,
        artists: [{ id: 'a1', name: 'Artist 1' }, { id: 'a2', name: 'Artist 2' }],
        album: { id: 'al1', name: 'Album 1', release_date: '2024-01-01', album_type: 'single' },
        external_ids: { isrc: 'US12345' },
        external_urls: { spotify: 'https://open.spotify.com/track/t1' }
    }
};

/** Writes the file, reads it back, and returns its sheet. */
const roundTrip = async (write) => {
    const { default: xlsx } = await import('xlsx');
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'toolkit-excel-'));
    const file = path.join(folder, 'tracks.xlsx');
    try {
        await write(file);
        const sheet = xlsx.readFile(file).Sheets.Tracks;
        return { sheet, rows: xlsx.utils.sheet_to_json(sheet) };
    } finally {
        fs.rmSync(folder, { recursive: true });
    }
};

test('Excel: every column is filled, and a name that starts with "=" stays text with a link', async () => {
    const { sheet, rows } = await roundTrip(file => exportTracks([item], ALL_FIELD_KEYS, file));
    assert.equal(rows[0]['Track Name'], '=1+1 "A"');
    assert.equal(sheet.A2.f, undefined);
    assert.equal(sheet.A2.l.Target, 'https://open.spotify.com/track/t1');
    assert.equal(rows[0]['Available in Playlists'], 'Playlist 1, Liked Songs');
    assert.equal(rows[0]['Artist Names'], 'Artist 1, Artist 2');
    assert.equal(rows[0].Popularity, 0);
    assert.equal(rows[0].Explicit, 'Yes');
    assert.equal(rows[0].ISRC, 'US12345');
    assert.equal(rows[0]['Added At'], '2026-01-01T00:00:00.000Z');
});

test('Excel: only the chosen columns, and the quick list says why a song is Arabic', async () => {
    const chosen = await roundTrip(file => exportTracks([item], ['album_name', 'track_name'], file));
    assert.deepEqual(Object.keys(chosen.rows[0]), ['Track Name', 'Album Name']);
    const quick = await roundTrip(file => exportQuickList([item], file));
    assert.equal(quick.rows[0]['Match Reason'], 'Arabic script in title');
    assert.equal(quick.rows[0]['Playlist Source'], 'Playlist 1, Liked Songs');
});

test('Excel: saved columns that no longer exist are dropped', () => {
    assert.deepEqual(restoreExportFields(['danceability', 'track_name']), ['track_name']);
    assert.deepEqual(restoreExportFields(['danceability']), ALL_FIELD_KEYS);
    assert.deepEqual(restoreExportFields(null), ALL_FIELD_KEYS);
});
