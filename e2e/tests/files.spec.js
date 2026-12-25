import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test } from '../support/app.js';
import { library } from '../support/library.js';

const XLSX = createRequire(new URL('../../client/package.json', import.meta.url))('xlsx');

/** Exports with the dialog that is open, and returns the name of the file and the rows of its sheets. */
const download = async (app) => {
    const [file] = await Promise.all([
        app.page.waitForEvent('download'),
        app.dialog.getByRole('button', { name: 'Download' }).click()
    ]);
    const { Sheets, SheetNames } = XLSX.read(readFileSync(await file.path()));
    return {
        fileName: file.suggestedFilename(),
        sheetNames: SheetNames,
        sheets: Object.fromEntries(SheetNames.map(name => [name, XLSX.utils.sheet_to_json(Sheets[name])]))
    };
};

test('Excel: the whole list with the chosen columns, which are remembered', async ({ app, page }) => {
    await app.start(library());
    await app.go('Arabic songs');
    await app.button('Excel').click();
    await expect(app.dialog.getByRole('checkbox', { name: 'Why Arabic' })).toBeChecked();
    await app.dialog.getByRole('checkbox', { name: 'Album', exact: true }).uncheck();
    const { fileName, sheetNames, sheets } = await download(app);
    expect(fileName).toMatch(/^Toolkit_arabic_\d{4}-\d\d-\d\d\.xlsx$/);
    expect(sheetNames).toEqual(['Songs']);
    expect(sheets.Songs).toHaveLength(3);
    expect(sheets.Songs[0]).toMatchObject({ '#': 1, Song: 'Nour El Ain', Artists: 'Amr Diab', Playlists: 'Liked Songs, Mix' });
    expect(sheets.Songs[0]).not.toHaveProperty('Album');

    await page.reload();
    await app.settled();
    await app.go('All songs');
    await app.button('Excel').click();
    await expect(app.dialog.getByRole('checkbox', { name: 'Song', exact: true })).toBeChecked();
    await expect(app.dialog.getByRole('checkbox', { name: 'Album', exact: true })).not.toBeChecked();
});

test('Excel: only the ticked songs, with why they are Arabic', async ({ app }) => {
    await app.start(library());
    await app.go('Arabic songs');
    await app.tick('Kifak Inta');
    await app.withSelection('Excel');
    const { sheets } = await download(app);
    expect(sheets.Songs).toHaveLength(1);
    expect(sheets.Songs[0]['Why Arabic']).toBe('Known artist: Fairuz');
});

test('Excel: the whole library from Home, with a sheet for each playlist', async ({ app }) => {
    await app.start(library());
    await app.button('Excel').click();
    await expect(app.dialog.getByRole('heading', { name: 'Export 7 songs to Excel' })).toBeVisible();
    await expect(app.dialog.getByRole('checkbox', { name: /^A sheet for each playlist/ })).toBeChecked();
    const { fileName, sheetNames, sheets } = await download(app);
    expect(fileName).toMatch(/^Toolkit_library_/);
    expect(sheetNames).toEqual(['Songs', 'Playlists', 'Liked Songs', 'Mix', 'Party', 'Top hits']);
    expect(sheets.Songs).toHaveLength(7);
    expect(sheets.Songs.find(song => song.Song === 'Clocks').Status).toBe('Unavailable');
    expect(sheets.Mix.map(song => song.Song)).toEqual(app.spotify.names('Mix'));
    expect(sheets.Playlists.map(playlist => [playlist.Playlist, playlist.Songs])).toEqual(
        [['Liked Songs', 4], ['Mix', 4], ['Party', 2], ['Top hits', 2]]
    );
});

test('Excel: without the sheets for playlists, and back to the main columns', async ({ app }) => {
    await app.start(library());
    await app.button('Excel').click();
    await app.dialog.getByRole('checkbox', { name: /^A sheet for each playlist/ }).uncheck();
    await app.dialog.getByRole('button', { name: 'All', exact: true }).click();
    await expect(app.dialog.getByRole('checkbox', { name: 'Album', exact: true })).toBeChecked();
    const all = Object.keys((await download(app)).sheets.Songs[0]);
    await app.button('Excel').click();
    await app.dialog.getByRole('checkbox', { name: /^A sheet for each playlist/ }).uncheck();
    await app.dialog.getByRole('button', { name: 'Main', exact: true }).click();
    const { sheetNames, sheets } = await download(app);
    expect(sheetNames).toEqual(['Songs']);
    expect(Object.keys(sheets.Songs[0]).length).toBeLessThan(all.length);
});

test('Excel: one playlist, and Duplicates say which copy is extra', async ({ app }) => {
    await app.start(library());
    await app.choosePlaylist('Mix');
    await app.button('Excel').click();
    // There is only one playlist, and nothing here was found to be a duplicate
    await expect(app.dialog.getByRole('checkbox', { name: /^A sheet for each playlist/ })).toHaveCount(0);
    await expect(app.dialog.getByRole('checkbox', { name: 'Duplicate' })).toHaveCount(0);
    expect((await download(app)).fileName).toMatch(/^Toolkit_Mix_\d{4}/);

    await app.go('Duplicates');
    await app.button('Excel').first().click();
    const { fileName, sheets } = await download(app);
    expect(fileName).toMatch(/^Toolkit_Mix_duplicates_/);
    expect(sheets.Songs.map(song => [song.Song, song.Duplicate])).toEqual([['Yellow', 'Keep'], ['Yellow', 'Extra copy']]);
});

test('Excel: says when a playlist did not load', async ({ app }) => {
    const spotify = library();
    spotify.intercept = (method, path) => (path.includes(`/playlists/${spotify.playlist('Party').id}/`) ? [403, { error: { status: 403, message: 'No' } }] : null);
    await app.start(spotify);
    await app.button('Excel').click();
    await expect(app.dialog.getByText('Songs are missing from "Party", because Spotify did not send them.')).toBeVisible();
});

test('Backups can be saved to a file and used in another browser', async ({ app, page }) => {
    await app.start(library());
    await app.choosePlaylist('Party');
    await app.remove('Hello');
    await expect(app.toast).toContainText('Removed');
    await app.openSettings();
    await app.button('Backups').click();
    const [file] = await Promise.all([
        page.waitForEvent('download'),
        app.dialog.getByRole('button', { name: 'Save to a file' }).click()
    ]);
    const path = await file.path();

    // The other browser: the same account, with nothing remembered
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await app.settled();
    await app.openSettings();
    await app.button('Backups').click();
    await expect(app.dialog.getByText('No backups yet.')).toBeVisible();
    const input = app.dialog.locator('input[type=file]');
    await input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('nonsense') });
    await expect(app.dialog.getByRole('status')).toContainText('Not loaded');
    await input.setInputFiles({ name: 'backups.json', mimeType: 'application/json', buffer: readFileSync(path) });
    await expect(app.dialog.getByRole('status')).toContainText('Loaded 1 backup from the file.');
    await app.dialog.getByRole('button', { name: 'Undo' }).click();
    await expect(app.toast).toContainText('Undone.');
    expect(app.spotify.names('Party')).toEqual(['Hello', 'Ah W Noss']);
});

test('Backups: the same file twice adds nothing, and a large one says what did not fit', async ({ app, page }) => {
    await app.start(library());
    await app.openSettings();
    await app.button('Backups').click();
    const backups = (count) => Array.from({ length: count }, (_, i) => ({
        id: `b${i}`, at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(), action: 'Remove', playlistId: 'list0', playlistName: `Playlist ${i}`, uris: []
    }));
    const load = async (count) => {
        const [chooser] = await Promise.all([
            page.waitForEvent('filechooser'),
            app.dialog.getByRole('button', { name: 'Load a file' }).click()
        ]);
        const file = { type: 'spotify-toolkit-backups', version: 1, userId: 'me', backups: backups(count) };
        await chooser.setFiles({ name: 'backups.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
    };
    const answer = app.dialog.getByRole('status');
    await load(3);
    await expect(answer).toHaveText('Loaded 3 backups from the file.');
    await expect(app.dialog.getByRole('listitem')).toHaveCount(3);
    await load(3);
    await expect(answer).toHaveText('All backups in this file are already here.');
    await load(45);
    // There is room for 40, and the newest ones stay
    await expect(answer).toHaveText('Loaded 40 backups from the file. 2 older ones did not fit.');
    await expect(app.dialog.getByRole('listitem')).toHaveCount(40);
    await expect(app.dialog.getByRole('listitem').first()).toContainText('Playlist 44');
});

test('A finished Excel file closes only its own dialog', async ({ app, page }) => {
    await app.start(library());
    await page.route('**/assets/excelFile*', async route => {
        await new Promise(resolve => { setTimeout(resolve, 1500); });
        return route.continue();
    });
    await app.go('All songs');
    await app.button('Excel').click();
    await app.dialog.getByRole('button', { name: 'Download' }).click();
    await page.keyboard.press('Escape');
    await app.button('Save to playlist').click();
    await app.dialog.getByLabel('Name').fill('Half a name');
    await expect(app.toast).toContainText('Downloaded', { timeout: 10000 });
    await expect(app.dialog.getByLabel('Name')).toHaveValue('Half a name');
});
