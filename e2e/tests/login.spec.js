import { expect, test } from '../support/app.js';
import { library } from '../support/library.js';

const LINK = 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=1';
const EXPIRED = [401, { error: { status: 401, message: 'The access token expired' } }];

const later = (ms, value = null) => new Promise(resolve => { setTimeout(() => resolve(value), ms); });
const REFUSED = [400, { error: { status: 400, message: 'Bad request' } }];

const signedOut = () => Object.assign(library(), { isLoggedIn: false });

const comeBackFromSpotify = async (app) => {
    await expect(app.page.getByText('Spotify login page')).toBeVisible();
    app.spotify.isLoggedIn = true;
    await app.page.goto('/?login=success');
    await app.settled();
};

test('Logging in opens Home, and the address stays clean', async ({ app }) => {
    await app.open(signedOut());
    await app.button('Continue with Spotify').click();
    await comeBackFromSpotify(app);
    await expect(app.heading).toHaveText('Your library');
    expect(new URL(app.page.url()).search).toBe('');
});

test('A tool chosen before the login opens after it, and stays after a reload', async ({ app }) => {
    await app.open(signedOut());
    await app.button(/^Duplicates/).click();
    await comeBackFromSpotify(app);
    await expect(app.heading).toHaveText('Duplicates1 extra copy');
    await app.page.reload();
    await expect(app.heading).toHaveText('Duplicates1 extra copy');
});

test('A playlist link given before the login opens after it', async ({ app }) => {
    const spotify = signedOut();
    Object.assign(spotify.playlist('Top hits'), { id: '37i9dQZF1DXcBWIGoYBM5M' });
    await app.open(spotify);
    const link = app.page.getByLabel('Or start with one playlist');
    await link.fill('https://example.com/playlist');
    await app.button('Open', { exact: true }).click();
    await expect(app.page.getByRole('alert')).toContainText('That is not a Spotify playlist link.');
    await link.fill(LINK);
    await expect(app.page.getByRole('alert')).toHaveCount(0);
    await app.button('Open', { exact: true }).click();
    await comeBackFromSpotify(app);
    await expect(app.heading).toHaveText('Top hits2');
});

test('A playlist link opens from the menu, or says why it cannot', async ({ app }) => {
    const spotify = library();
    const hidden = spotify.playlists.pop();
    await app.start(spotify);
    await app.openSettings();
    await app.button('Open a playlist link').click();
    await app.dialog.getByRole('textbox').fill('hello');
    await app.dialog.getByRole('button', { name: 'Open playlist' }).click();
    await expect(app.dialog.getByRole('alert')).toContainText('That is not a Spotify playlist link.');
    await app.dialog.getByRole('textbox').fill(LINK);
    await app.dialog.getByRole('button', { name: 'Open playlist' }).click();
    await expect(app.dialog.getByRole('alert')).toContainText('it does not exist, or it is private');
    spotify.playlists.push({ ...hidden, id: '37i9dQZF1DXcBWIGoYBM5M' });
    await app.page.keyboard.press('Enter');
    await app.dialog.getByRole('button', { name: 'Open playlist' }).click();
    await expect(app.heading).toHaveText('Top hits2');
});

for (const [error, text] of [['access_denied', 'You cancelled the Spotify login.'], ['state_mismatch', 'too old or was opened twice'], ['anything', 'Spotify did not finish the login.']]) {
    test(`A login that ends with "${error}" is explained`, async ({ app }) => {
        await app.open(signedOut(), { path: `/?error=${error}` });
        await expect(app.toast).toContainText(text);
        await expect(app.button('Continue with Spotify')).toBeVisible();
    });
}

test('When the login server is not running, the login page says so', async ({ app, page }) => {
    await app.open(signedOut());
    await page.route('**/health', route => route.abort());
    await page.reload();
    await expect(page.getByRole('alert')).toContainText('The login server is not running.');
});

test('An expired token is renewed without the user noticing', async ({ app }) => {
    await app.start(library());
    await app.choosePlaylist('Mix');
    await app.tick('Clocks');
    const old = app.spotify.lastToken;
    app.spotify.intercept = () => (app.spotify.lastToken === old ? EXPIRED : null);
    await app.withSelection('Remove');
    await app.dialog.getByRole('button', { name: /^Remove \d/ }).click();
    await expect(app.toast).toContainText('Removed 1 song in 1 playlist.');
    expect(app.spotify.names('Mix')).toEqual(['Nour El Ain', 'Yellow', 'Yellow']);
    await expect(app.heading).toHaveText('Mix2');
});

test('The loading bar stays from the first moment until the songs and genres are there', async ({ app }) => {
    await app.page.addInitScript(() => {
        window.timesShown = 0;
        let isShown = false;
        new MutationObserver(() => {
            const wasShown = isShown;
            isShown = Boolean(document.querySelector('progress'));
            if (isShown && !wasShown) window.timesShown += 1;
        }).observe(document, { childList: true, subtree: true });
    });
    await app.start(library());
    await expect.poll(() => app.spotify.requests.filter(r => r.includes('/artists')).length).toBeGreaterThan(0);
    await app.settled();
    expect(await app.page.evaluate(() => window.timesShown)).toBe(1);
});

test('When Spotify ends the login, the app asks to log in again', async ({ app }) => {
    await app.start(library());
    app.spotify.isLoggedIn = false;
    app.spotify.intercept = () => EXPIRED;
    await app.button('Refresh').click();
    await expect(app.toast).toContainText('Your Spotify login has ended.');
    await expect(app.button('Continue with Spotify')).toBeVisible();
});

test('Logging out, also while songs are loading, leaves nothing on the screen', async ({ app }) => {
    const spotify = library();
    await app.start(spotify);
    spotify.intercept = (method, path) => (path.endsWith('/items') ? new Promise(resolve => { setTimeout(resolve, 400); }) : null);
    await app.button('Refresh').click();
    await expect(app.page.getByRole('progressbar', { name: 'Loading' })).toBeVisible();
    await app.openSettings();
    await app.button('Log out').click();
    await expect(app.button('Continue with Spotify')).toBeVisible();
    await app.page.waitForTimeout(600);
    await expect(app.page.locator('.app')).toHaveCount(0);
    expect(spotify.isLoggedIn).toBe(false);
    await app.page.reload();
    await expect(app.button('Continue with Spotify')).toBeVisible();
});

test('Logging out while the list of playlists loads stays logged out', async ({ app }) => {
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

test('A login server that is down for a moment does not log the user out', async ({ app, page }) => {
    const spotify = library();
    await app.start(spotify);
    await page.route('**/api/auth/session', route => route.fulfill({ status: 502, json: {} }));
    spotify.intercept = () => [401, { error: { status: 401, message: 'The access token expired' } }];
    await app.button('Refresh').click();
    await expect(app.page.getByText('Your library could not be loaded')).toBeVisible();
    await expect(app.button('Continue with Spotify')).toHaveCount(0);
    // Up again
    await page.unroute('**/api/auth/session');
    await page.route('**/api/auth/session', route => route.fulfill({ json: { access_token: 'new', expires_in: 3600 } }));
    spotify.intercept = () => null;
    await app.button('Try again').click();
    await expect(app.page.getByText('7 songs in 3 playlists')).toBeVisible();
});

test('Try again still opens the playlist link from before the login', async ({ app }) => {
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

test('After Try again, Compare has two playlists', async ({ app }) => {
    const spotify = library();
    spotify.intercept = (method, path) => (path.startsWith('/me/') ? REFUSED : null);
    await app.start(spotify);
    spotify.intercept = () => null;
    await app.button('Try again').click();
    await app.settled();
    await app.go('Compare');
    await expect(app.page.getByTestId('compare-status')).toContainText('from the first playlist, not in the second.');
});
