import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test } from '../support/app.js';
import { library } from '../support/library.js';

const XLSX = createRequire(new URL('../../client/package.json', import.meta.url))('xlsx');

const readRows = async (download) => {
    const { Sheets, SheetNames } = XLSX.read(readFileSync(await download.path()));
    return XLSX.utils.sheet_to_json(Sheets[SheetNames[0]]);
};

test('Excel: the whole list with the chosen columns, which are remembered', async ({ app, page }) => {
    await app.start(library());
    await app.go('Arabic songs');
    await app.button('Excel').click();
    await app.dialog.getByRole('button', { name: 'Few' }).click();
    const [file] = await Promise.all([
        page.waitForEvent('download'),
        app.dialog.getByRole('button', { name: 'Download' }).click()
    ]);
    expect(file.suggestedFilename()).toMatch(/^Toolkit_arabic_\d{4}-\d\d-\d\d\.xlsx$/);
    const rows = await readRows(file);
    expect(rows).toHaveLength(3);
    expect(Object.keys(rows[0])).toHaveLength(4);
    expect(JSON.stringify(rows[0])).toContain('Nour El Ain');

    await page.reload();
    await app.settled();
    await app.go('All songs');
    await app.button('Excel').click();
    await expect(app.dialog.getByRole('heading', { name: /^Columns \(4 of/ })).toBeVisible();
});

test('Excel: only the ticked songs, as a short list with reasons', async ({ app, page }) => {
    await app.start(library());
    await app.go('Arabic songs');
    await app.tick('Kifak Inta');
    await app.withSelection('Excel');
    const [file] = await Promise.all([
        page.waitForEvent('download'),
        app.dialog.getByRole('button', { name: 'Short list with reasons' }).click()
    ]);
    const rows = await readRows(file);
    expect(rows).toHaveLength(1);
    expect(rows[0]['Match Reason']).toBe('Known artist: Fairuz');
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
