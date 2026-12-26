import { expect, test } from '../support/app.js';
import { song, songs } from '../support/fakeSpotify.js';
import { HELLO, LEVITATING, NOSS, YELLOW, library } from '../support/library.js';

const later = (ms, value = null) => new Promise(resolve => { setTimeout(() => resolve(value), ms); });

/** What the app reads from Spotify while `visit` runs, without the requests that every visit needs. */
const songRequests = async (app, visit) => {
    app.spotify.requests = [];
    await visit();
    await app.settled();
    return app.spotify.requests.filter(request => /items|tracks|artists/.test(request)).map(request => {
        const id = request.match(/playlists\/(\w+)/)?.[1];
        return app.spotify.playlists.find(p => p.id === id)?.name ?? request;
    });
};

/** How many playlists the browser remembers. The answer waits until the app has written everything. */
const remembered = (page) => page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('toolkit_songs');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
        const count = request.result.transaction('playlists').objectStore('playlists').count();
        count.onsuccess = () => {
            request.result.close();
            resolve(count.result);
        };
    };
}));

/** A new visit, which starts on Home. */
const openAgain = async (page) => {
    await remembered(page);
    await page.evaluate(() => window.history.replaceState({}, '', '/'));
    await page.reload();
};

/** Changes a playlist as if the user did it in the Spotify app. */
const changeOnSpotify = (app, name, list) => {
    const playlist = app.spotify.playlist(name);
    playlist.songs = list;
    playlist.version = (playlist.version ?? 1) + 1;
};

// Liked Songs is asked for its size and its newest songs on every visit
const LIKED = ['GET /me/tracks', 'GET /me/tracks'];

test('The next visit loads only the playlists that changed', async ({ app, page }) => {
    await app.start(library({ liked: songs(300, 'Liked', 'Adele') }));
    await app.go('All songs');
    const before = await app.titles.allTextContents();
    expect(await songRequests(app, () => openAgain(page))).toEqual(LIKED);
    await app.go('All songs');
    await expect(app.titles).toHaveText(before);
    await expect(app.count).toHaveText('306');

    // Only the new artist is looked up
    changeOnSpotify(app, 'Party', [HELLO, NOSS, song('Fresh', 'Unheard Band')]);
    expect(await songRequests(app, () => openAgain(page))).toEqual([...LIKED, 'Party', 'GET /artists']);
    await app.choosePlaylist('Party');
    await expect(app.titles).toHaveText(['Hello', 'Ah W Noss', 'Fresh']);
});

test('Songs that were liked, or are no longer liked, are noticed', async ({ app, page }) => {
    const liked = songs(120, 'Liked', 'Adele');
    await app.start(library({ liked }));
    const expectLiked = async (list) => {
        app.spotify.liked = list;
        await openAgain(page);
        await app.settled();
        await app.choosePlaylist('Liked Songs');
        await expect(app.count).toHaveText(String(list.length));
        await app.button('Show all').click();
        await expect(app.titles).toHaveText(list.map(s => s.name));
    };
    await expectLiked([song('A new one', 'Adele'), ...liked]);
    // Not among the newest songs, which are the only ones the app compares
    await expectLiked(liked.filter((_, i) => i !== 110).concat(songs(5, 'Old', 'Adele')));
    // One removed and another one liked: the total stays the same
    await expectLiked([song('Another', 'Adele'), ...liked.slice(0, 118), ...songs(5, 'Old', 'Adele')]);
});

test('Changes made in the app are there on the next visit', async ({ app, page }) => {
    await app.start(library());
    await app.choosePlaylist('Mix');
    await app.remove('Clocks');
    await expect(app.toast).toContainText('Removed 1 song');
    await app.choose('Sort songs', 'Sort: Title');
    await app.button('Save this order').click();
    await expect(app.toast).toContainText('Saved the new order');
    for (let visit = 0; visit < 2; visit++) {
        await openAgain(page);
        await app.settled();
        await app.choosePlaylist('Mix');
        await expect(app.titles).toHaveText(['Nour El Ain', 'Yellow']);
        await expect(app.playlistRow('Mix')).toContainText('3');
    }
});

test('Refresh loads every song again', async ({ app }) => {
    await app.start(library());
    const refreshed = await songRequests(app, () => app.button('Refresh').click());
    expect(refreshed).toEqual([...LIKED, 'Mix', 'Party', 'Top hits']);
});

test('Logging out removes the songs from the browser', async ({ app, page }) => {
    await app.start(library());
    // Three playlists, Liked Songs and the genres
    await expect.poll(() => remembered(page)).toBe(5);
    await app.openSettings();
    await app.button('Log out').click();
    await expect(app.button('Continue with Spotify')).toBeVisible();
    await expect.poll(() => remembered(page)).toBe(0);
});

test('Songs are loaded again after a week, because Spotify does not say when one stops playing', async ({ app, page }) => {
    await page.clock.setFixedTime(new Date('2026-12-01T10:00:00'));
    await app.start(library());
    await page.clock.setFixedTime(new Date('2026-12-07T10:00:00'));
    expect(await songRequests(app, () => openAgain(page))).toEqual(LIKED);
    await page.clock.setFixedTime(new Date('2026-12-08T11:00:00'));
    expect(await songRequests(app, () => openAgain(page))).toEqual([...LIKED, 'Mix', 'Party', 'Top hits', 'GET /artists']);
});

test('A song that may be unavailable is checked on every visit', async ({ app, page }) => {
    const doubtful = song('Maybe', 'Adele', { is_playable: undefined, available_markets: [] });
    const spotify = library({ playlists: { Mix: [doubtful, YELLOW] } });
    const playable = { value: true };
    spotify.intercept = (method, path) => (path === '/tracks' ? [200, { tracks: [{ ...doubtful, is_playable: playable.value }] }] : null);
    await app.start(spotify);
    await app.choosePlaylist('Mix');
    await expect(app.row('Maybe')).not.toContainText('Unavailable');
    playable.value = false;
    expect(await songRequests(app, () => openAgain(page))).toEqual([...LIKED, 'GET /tracks']);
    await app.choosePlaylist('Mix');
    await expect(app.row('Maybe')).toContainText('Unavailable');
});

test('A playlist that did not load completely is not remembered', async ({ app, page }) => {
    const spotify = library({ playlists: { Big: songs(250, 'Big', 'Adele') } });
    spotify.intercept = (method, path, query) => (path.endsWith('/items') && query.get('offset') === '100'
        ? [400, { error: { status: 400, message: 'Bad' } }] : null);
    await app.start(spotify);
    await expect(app.page.getByText('"Big" is incomplete')).toBeVisible();
    spotify.intercept = () => null;
    await openAgain(page);
    await app.settled();
    await expect(app.page.getByText('"Big" is incomplete')).toHaveCount(0);
    await expect(app.playlistRow('Big')).toContainText('250');
});

test('A browser that cannot remember songs loads them every time', async ({ app, page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(window, 'indexedDB', { get: () => { throw new Error('Blocked'); } });
    });
    await app.start(library({ playlists: { Mix: [LEVITATING] } }));
    await expect(page.getByText('5 songs in 1 playlist')).toBeVisible();
    expect(await songRequests(app, () => page.reload())).toEqual([...LIKED, 'Mix', 'GET /artists']);
    await expect(page.getByText('5 songs in 1 playlist')).toBeVisible();
});

test('Logging out while genres load leaves no artists in the browser', async ({ app, page }) => {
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
    expect(await remembered(page)).toBe(0);
});

test('Logging out while the app asks which songs play leaves nothing in the browser', async ({ app, page }) => {
    const doubtful = song('Maybe', 'Adele', { is_playable: undefined, available_markets: [] });
    const spotify = library({ playlists: { Mix: [doubtful] } });
    let isAsked = false;
    spotify.intercept = async (method, path) => {
        if (path !== '/tracks') return null;
        isAsked = true;
        await later(800);
        return [200, { tracks: [{ ...doubtful, is_playable: true }] }];
    };
    await app.open(spotify);
    await expect.poll(() => isAsked).toBe(true);
    await app.openSettings();
    await app.button('Log out').click();
    await expect(app.button('Continue with Spotify')).toBeVisible();
    await page.waitForTimeout(1200);
    expect(await remembered(page)).toBe(0);
});

test('Refresh asks again which songs still play', async ({ app }) => {
    const doubtful = song('Maybe', 'Adele', { is_playable: undefined, available_markets: [] });
    const spotify = library({ playlists: { Mix: [doubtful] } });
    let isPlayable = true;
    spotify.intercept = (method, path) => (path === '/tracks' ? [200, { tracks: [{ ...doubtful, is_playable: isPlayable }] }] : null);
    await app.start(spotify);
    isPlayable = false;
    await app.button('Refresh').click();
    await app.choosePlaylist('Mix');
    await expect(app.row('Maybe')).toContainText('Unavailable');
});
