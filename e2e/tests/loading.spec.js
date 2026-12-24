import { expect, test } from '../support/app.js';
import { songs } from '../support/fakeSpotify.js';
import { HELLO, YELLOW, library } from '../support/library.js';

const FORBIDDEN = [403, { error: { status: 403, message: 'Forbidden' } }];
const BROKEN = [500, { error: { status: 500, message: 'Server error' } }];

test('While songs load, the app says what it is doing and can already be used', async ({ app }) => {
    const spotify = library({ liked: songs(120, 'Liked', 'Adele') });
    let finish;
    const paused = new Promise(resolve => { finish = resolve; });
    spotify.intercept = (method, path) => (path === `/playlists/${spotify.playlist('Mix').id}/items` ? paused : null);
    await app.open(spotify);
    await expect(app.page.getByText('Loading Mix')).toBeVisible();
    await expect(app.page.getByText('Playlist 2 of 4')).toBeVisible();
    await expect(app.page.getByText('120 songs in 3 playlists so far')).toBeVisible();
    await app.page.getByRole('navigation', { name: 'Tools', exact: true }).getByRole('button', { name: 'All songs' }).click();
    await expect(app.count).toHaveText('120');
    finish();
    await app.settled();
    await expect(app.count).toHaveText('126');
});

test('A playlist that did not load is named, and loads with one tap', async ({ app }) => {
    const spotify = library();
    spotify.intercept = (method, path) => (path === `/playlists/${spotify.playlist('Mix').id}/items` ? [400, { error: { status: 400, message: 'Bad' } }] : null);
    await app.start(spotify);
    await expect(app.page.getByText('"Mix" is incomplete')).toBeVisible();
    await expect(app.playlistRow('Mix')).toContainText('Not loaded');
    spotify.intercept = () => null;
    await app.button('Try again').click();
    await expect(app.page.getByText('"Mix" is incomplete')).toHaveCount(0);
    await expect(app.playlistRow('Mix')).toContainText('4');
});

test('A playlist that Spotify does not share is explained, and the rest works', async ({ app }) => {
    const spotify = library();
    spotify.intercept = (method, path) => (path === `/playlists/${spotify.playlist('Top hits').id}/items` ? FORBIDDEN : null);
    await app.start(spotify);
    await expect(app.page.getByText('Spotify does not let this app read the songs in "Top hits".')).toBeVisible();
    await expect(app.playlistRow('Top hits')).toContainText('Not readable');
    await expect(app.button('Try again')).toHaveCount(0);
    await app.go('All songs');
    await expect(app.count).toHaveText('6');
});

test('When Spotify does not answer, Try again loads the library', async ({ app }) => {
    const spotify = library();
    spotify.intercept = (method, path) => (path.startsWith('/me/') ? [400, { error: { status: 400, message: 'Bad' } }] : null);
    await app.start(spotify);
    await expect(app.page.getByText('Your library could not be loaded')).toBeVisible();
    spotify.intercept = () => null;
    await app.button('Try again').click();
    await expect(app.page.getByText('7 songs in 3 playlists')).toBeVisible();
    await expect(app.page.getByText('Your library could not be loaded')).toHaveCount(0);
});

test('An account that Spotify has not registered for the app is told what to do', async ({ app }) => {
    const spotify = library();
    spotify.intercept = () => FORBIDDEN;
    await app.start(spotify);
    await expect(app.page.getByText('This Spotify account is not registered (403)')).toBeVisible();
    await app.button('Switch account').click();
    await expect(app.page.getByText('Spotify login page')).toBeVisible();
});

test('Refresh shows what changed on Spotify', async ({ app }) => {
    await app.start(library());
    await app.go('All songs');
    app.spotify.playlist('Mix').songs = [HELLO];
    app.spotify.liked = [YELLOW];
    await app.button('Load again from Spotify').click();
    await expect(app.titles).toHaveText(['Yellow', 'Hello', 'Ah W Noss', 'Levitating']);
});

test('A short failure of Spotify is tried again without the user noticing', async ({ app }) => {
    const spotify = library();
    let failures = 2;
    spotify.intercept = () => (failures-- > 0 ? BROKEN : null);
    await app.start(spotify);
    await expect(app.page.getByText('7 songs in 3 playlists')).toBeVisible();
    await expect(app.button('Try again')).toHaveCount(0);
});
