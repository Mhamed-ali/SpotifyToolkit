// Bugs that are known and not fixed yet. Each test says what should happen, and "test.fail" keeps the
// run green while it does not. After a fix the test turns red: write "test" instead of "test.fail"
// and move it to the file of its feature.
import { expect, test } from '../support/app.js';
import { SOMEONE_ELSE, song, songs } from '../support/fakeSpotify.js';
import { HELLO, KIFAK, NOUR, YELLOW, library } from '../support/library.js';

const REFUSED = [400, { error: { status: 400, message: 'Bad request' } }];
const later = (ms, value = null) => new Promise(resolve => { setTimeout(() => resolve(value), ms); });
const today = new Date().toISOString();

test.fail('Logging out while duplicates are removed does not lose the copy to keep', async ({ app }) => {
    const spotify = library();
    await app.start(spotify);
    await app.go('Duplicates');
    await app.withSelection('Remove');
    // The answer to the delete comes back after the user has logged out
    let isDeleted = false;
    spotify.intercept = async (method, path, query, body) => {
        if (method !== 'DELETE') return null;
        const playlist = spotify.playlists.find(p => path.includes(p.id));
        spotify.change('DELETE', playlist, body);
        isDeleted = true;
        await later(1500);
        return [200, { snapshot_id: 'later' }];
    };
    await app.dialog.getByRole('button', { name: /^Remove \d/ }).click();
    await expect.poll(() => isDeleted).toBe(true);
    await app.page.keyboard.press('Escape');
    await app.openSettings();
    const logOut = app.button('Log out');
    if (await logOut.isEnabled()) await logOut.click();
    await app.page.waitForTimeout(3000);
    expect(spotify.names('Mix').filter(name => name === 'Yellow')).toHaveLength(1);
});

test.fail('Logging out while the list of playlists loads stays logged out', async ({ app }) => {
    const spotify = library();
    await app.start(spotify);
    spotify.intercept = (method, path) => (['/me', '/me/playlists', '/me/tracks'].includes(path) ? later(700) : null);
    await app.button('Refresh').click();
    await app.openSettings();
    await app.button('Log out').click();
    await expect(app.button('Continue with Spotify')).toBeVisible();
    await app.page.waitForTimeout(1500);
    await expect(app.button('Continue with Spotify')).toBeVisible();
    await expect(app.page.locator('.app')).toHaveCount(0);
});

test.fail('A smart playlist from a playlist of someone else finds the songs they add', async ({ app }) => {
    const recent = song('Recent', 'Adele', { added: today });
    const spotify = library({ playlists: { Mix: [NOUR], Friend: { owner: SOMEONE_ELSE, songs: [recent, YELLOW] } } });
    await app.start(spotify);
    await app.choosePlaylist('Friend');
    await app.go('Insights');
    await app.page.getByRole('group', { name: 'Period' }).getByRole('button', { name: '1 month' }).click();
    await expect(app.titles).toHaveText(['Recent']);
    await app.button('Save to playlist').click();
    await app.dialog.getByLabel('Name').fill('From my friend');
    await app.dialog.getByRole('checkbox', { name: /Keep it up to date/ }).check();
    await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
    await expect(app.toast).toContainText('Created "From my friend"');

    spotify.playlist('Friend').songs.unshift(song('Newer', 'Adele', { added: today }));
    spotify.playlist('Friend').version = 2;
    await app.page.reload();
    await app.settled();
    await app.go('Smart playlists');
    await expect(app.page.getByRole('listitem', { name: 'From my friend' })).toContainText('1 new song to add');
});

test.fail('Songs that did not reach a new smart playlist are offered again', async ({ app }) => {
    const spotify = library({ liked: songs(150, 'Habibi', 'Amr Diab', { added: today }), playlists: { Mix: [HELLO] } });
    await app.start(spotify);
    await app.go('Arabic songs');
    await app.button('Save to playlist').click();
    await app.dialog.getByLabel('Name').fill('Tarab');
    await app.dialog.getByRole('checkbox', { name: /Keep it up to date/ }).check();
    let adds = 0;
    spotify.intercept = (method, path) => (method === 'POST' && path.endsWith('/items') && ++adds > 1 ? REFUSED : null);
    await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
    await expect(app.toast).toContainText('50 of 150 songs could not be added', { timeout: 20000 });
    spotify.intercept = () => null;
    await app.go('Smart playlists');
    await expect(app.page.getByRole('listitem', { name: 'Tarab' })).toContainText('50 new songs to add');
});

test.fail('Unsorted does not list songs of a playlist that did not load', async ({ app }) => {
    const spotify = library({ liked: [HELLO, KIFAK], playlists: { Party: [HELLO] } });
    spotify.intercept = (method, path) => (path === `/playlists/${spotify.playlist('Party').id}/items` ? REFUSED : null);
    await app.start(spotify);
    await app.go('Unsorted');
    await expect(app.titles.filter({ hasText: 'Hello' })).toHaveCount(0);
});

test.fail('Without the profile, the app does not say that everything is in order', async ({ app }) => {
    const spotify = library({ liked: [NOUR], playlists: { Mix: [NOUR, YELLOW, YELLOW] } });
    spotify.intercept = (method, path) => (path === '/me' ? REFUSED : null);
    await app.start(spotify);
    await expect(app.page.locator('.notice').first()).toBeVisible();
});

test.fail('Liked Songs that did not load completely stay marked after removing one', async ({ app }) => {
    const spotify = library({ liked: songs(150, 'Liked', 'Adele'), playlists: { Mix: [NOUR] } });
    spotify.intercept = (method, path, query) => (path === '/me/tracks' && Number(query.get('offset')) === 50 ? REFUSED : null);
    await app.start(spotify);
    await app.choosePlaylist('Liked Songs');
    await expect(app.page.getByText(/"Liked Songs" is incomplete/)).toBeVisible();
    await app.remove('Liked 1');
    await expect(app.toast).toContainText('Removed 1 song');
    await app.settled();
    await expect(app.page.getByText(/"Liked Songs" is incomplete/)).toBeVisible();
});

test.fail('A list that is still loading cannot be saved as if it were complete', async ({ app }) => {
    const spotify = library();
    let finish;
    const paused = new Promise(resolve => { finish = resolve; });
    spotify.intercept = (method, path) => (path === `/playlists/${spotify.playlist('Party').id}/items` ? paused : null);
    await app.open(spotify);
    await expect(app.page.getByText('Loading Party')).toBeVisible();
    await app.page.getByRole('navigation', { name: 'Tools', exact: true }).getByRole('button', { name: 'All songs' }).click();
    await expect(app.titles.first()).toBeVisible();
    await expect(app.button('Excel')).toBeDisabled();
    const isDisabled = await app.button('Save to playlist').isDisabled();
    finish();
    await app.settled();
    expect(isDisabled).toBe(true);
});

test.fail('Try again still opens the playlist link from before the login', async ({ app }) => {
    const spotify = library();
    const id = 'a'.repeat(22); // as long as the real ones, so that the link is understood
    spotify.playlist('Party').id = id;
    spotify.intercept = (method, path) => (path.startsWith('/me/') ? REFUSED : null);
    await app.start(spotify, { storage: { pending_playlist_link: `https://open.spotify.com/playlist/${id}` } });
    await expect(app.page.getByText('Your library could not be loaded')).toBeVisible();
    spotify.intercept = () => null;
    await app.button('Try again').click();
    await app.settled();
    await expect(app.heading).toContainText('Party');
});

test.fail('After Try again, Compare has two playlists', async ({ app }) => {
    const spotify = library();
    spotify.intercept = (method, path) => (path.startsWith('/me/') ? REFUSED : null);
    await app.start(spotify);
    spotify.intercept = () => null;
    await app.button('Try again').click();
    await app.settled();
    await app.go('Compare');
    await expect(app.page.getByTestId('compare-status')).toContainText('from the first playlist, not in the second.');
});

test.fail('A login server that is down for a moment does not log the user out', async ({ app, page }) => {
    const spotify = library();
    await app.start(spotify);
    await page.route('**/api/auth/session', route => route.fulfill({ status: 502, json: {} }));
    spotify.intercept = () => [401, { error: { status: 401, message: 'The access token expired' } }];
    await app.button('Refresh').click();
    await page.waitForTimeout(1500);
    await expect(app.button('Continue with Spotify')).toHaveCount(0);
});

test.fail('A move to a new playlist that fails leaves no empty playlist behind unmentioned', async ({ app, page }) => {
    const spotify = library();
    await app.start(spotify);
    await app.choosePlaylist('Party');
    await app.tick('Hello');
    await app.withSelection('Move');
    await app.dialog.getByRole('button', { name: 'New playlist' }).click();
    await app.dialog.getByLabel('Name').fill('Fresh');
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); }; });
    await app.dialog.getByRole('button', { name: /^Move \d/ }).click();
    await expect(app.toast).toBeVisible();
    const text = await app.toast.textContent();
    // Either it does not exist, or the message names it
    expect(spotify.playlist('Fresh') === undefined || text.includes('Fresh'), text).toBe(true);
});

test.fail('Smart playlists made in another tab are kept', async ({ app, page }) => {
    const spotify = library();
    await app.start(spotify);
    const save = async (tool, name) => {
        await app.go(tool);
        await app.button('Save to playlist').click();
        await app.dialog.getByLabel('Name').fill(name);
        await app.dialog.getByRole('checkbox', { name: /Keep it up to date/ }).check();
        await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
        await expect(app.toast).toContainText(`Created "${name}"`);
    };
    // What another tab saves while this one is open
    await page.evaluate(() => localStorage.setItem('toolkit_smart_me', JSON.stringify([{
        id: 'list1', playlistId: 'list1', playlistName: 'Other tab', workflow: 'songs', filters: {}, scope: null, scopeName: 'Everything', seen: [], updatedAt: '2026-01-01T00:00:00Z'
    }])));
    await save('Arabic songs', 'This tab');
    const names = await page.evaluate(() => JSON.parse(localStorage.getItem('toolkit_smart_me')).map(rule => rule.playlistName));
    expect(names.sort()).toEqual(['Other tab', 'This tab']);
});

test.fail('Compare notices that a chosen playlist is gone', async ({ app }) => {
    const spotify = library({ liked: [], playlists: { One: [HELLO], Two: [NOUR], Three: [YELLOW] } });
    await app.start(spotify);
    await app.go('Compare');
    await expect(app.page.getByTestId('compare-status')).toHaveText('1 song from the first playlist, not in the second.');
    spotify.playlists = spotify.playlists.filter(p => p.name !== 'One');
    await app.go('Home');
    await app.button('Refresh').click();
    await app.settled();
    await app.go('Compare');
    await expect(app.page.getByTestId('compare-status')).not.toHaveText('0 songs from the first playlist, not in the second.');
});

test.fail('Logging out while genres load leaves no artists in the browser', async ({ app, page }) => {
    const artists = Array.from({ length: 600 }, (_, i) => song(`Song ${i}`, `Artist ${i}`));
    const spotify = library({ liked: artists, playlists: { Mix: [HELLO] } });
    let groups = 0;
    spotify.intercept = (method, path) => (path === '/artists' && ++groups > 5 ? later(1200) : null);
    await app.open(spotify);
    await expect(page.getByText('Looking up genres')).toBeVisible();
    await expect.poll(() => groups).toBeGreaterThan(5);
    await app.openSettings();
    await app.button('Log out').click();
    await expect(app.button('Continue with Spotify')).toBeVisible();
    await page.waitForTimeout(2500);
    const keys = await page.evaluate(() => new Promise((resolve, reject) => {
        const request = indexedDB.open('toolkit_songs', 1);
        request.onsuccess = () => {
            const all = request.result.transaction('playlists').objectStore('playlists').getAllKeys();
            all.onsuccess = () => resolve(all.result);
        };
        request.onerror = () => reject(request.error);
    }));
    expect(keys).toEqual([]);
});

test.fail('A finished Excel file closes only its own dialog', async ({ app, page }) => {
    await app.start(library());
    await page.route('**/assets/excelFile*', async route => {
        await later(1500);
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

test.fail('Undoing an update of a smart playlist offers the songs again', async ({ app }) => {
    const spotify = library();
    await app.start(spotify);
    await app.go('Arabic songs');
    await app.button('Save to playlist').click();
    await app.dialog.getByLabel('Name').fill('Tarab');
    await app.dialog.getByRole('checkbox', { name: /Keep it up to date/ }).check();
    await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
    await expect(app.toast).toContainText('Created "Tarab"');
    const extra = song('Tamally Maak', 'Amr Diab', { added: today });
    spotify.known.set(extra.uri, extra);
    spotify.liked.unshift(extra);
    await app.page.reload();
    await app.settled();
    await app.go('Smart playlists');
    const card = app.page.getByRole('listitem', { name: 'Tarab' });
    await card.getByRole('button', { name: 'Update' }).click();
    await expect(app.toast).toContainText('Added 1 song');
    await app.undo();
    await expect(card).toContainText('1 new song to add');
});

test.fail('Corrections made in another tab are kept', async ({ app, page }) => {
    await app.start(library());
    // What another tab saves while this one is open
    await page.evaluate(id => localStorage.setItem('toolkit_arabic_corrections_me', JSON.stringify({ tracks: { [id]: false }, artists: {} })), KIFAK.id);
    await app.go('Arabic songs');
    await app.tick('Nour El Ain');
    await app.withSelection('Not Arabic');
    await app.dialog.getByRole('button', { name: 'Remember' }).click();
    await expect(app.titles.filter({ hasText: 'Nour El Ain' })).toHaveCount(0);
    const { tracks } = await page.evaluate(() => JSON.parse(localStorage.getItem('toolkit_arabic_corrections_me')));
    expect(tracks).toEqual({ [KIFAK.id]: false, [NOUR.id]: false });
});

test.fail('On a phone, a message before the login can be seen', async ({ app, page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const spotify = Object.assign(library(), { isLoggedIn: false });
    await app.open(spotify, { path: '/?error=access_denied' });
    await expect(app.toast).toBeVisible();
    await expect(app.toast).toBeInViewport({ ratio: 1 });
});

test.fail('In a window of medium width, covers do not touch the titles', async ({ app, page }) => {
    await page.setViewportSize({ width: 1000, height: 800 });
    await app.start(library());
    await app.go('All songs');
    const cover = await app.row('Yellow').locator('.cover').boundingBox();
    const title = await app.titles.filter({ hasText: 'Yellow' }).boundingBox();
    expect(title.x).toBeGreaterThanOrEqual(cover.x + cover.width);
});
