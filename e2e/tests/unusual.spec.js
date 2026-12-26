import { expect, test } from '../support/app.js';
import { SOMEONE_ELSE, song, songs } from '../support/fakeSpotify.js';
import { GONE, HELLO, KIFAK, NOSS, NOUR, PLAYABLE_CLOCKS, YELLOW, library } from '../support/library.js';

const REFUSED = [400, { error: { status: 400, message: 'Bad request' } }];
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
// The app tries a few times before it gives up on a change
const PATIENT = { timeout: 15000 };

const refuse = (app, method, { from = 1 } = {}) => {
    let count = 0;
    app.spotify.intercept = asked => (asked === method && ++count >= from ? REFUSED : null);
};
const allowAll = (app) => { app.spotify.intercept = () => null; };

const breakStorage = (page) => page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
});

test.describe('Unusual songs and playlists', () => {
    const LOCAL = song('My Recording', 'Me', { id: null, uri: 'spotify:local:me::my+recording:120', is_local: true });

    test('Local files, covers, missing names and photos', async ({ app }) => {
        const withCover = song('With Cover', 'Adele', { album: { id: 'c', name: 'C', release_date: '2011', images: [{ url: PIXEL }] } });
        const spotify = library({ playlists: { Mix: [LOCAL, withCover, song('No Artist', [])], '': [HELLO] } });
        spotify.intercept = (method, path) => (path === '/me' ? [200, { id: 'me', display_name: 'Test User', images: [{ url: PIXEL }] }] : null);
        await app.start(spotify);
        await expect(app.page.locator('img.avatar')).toBeVisible();
        await expect(app.playlistRow('Untitled playlist')).toBeVisible();
        await app.choosePlaylist('Mix');
        await expect(app.row('My Recording')).toContainText('Local file');
        await expect(app.button('Play My Recording')).toHaveCount(0);
        await expect(app.row('No Artist')).toContainText('Unknown artist');
        await expect(app.row('With Cover').locator('img')).toBeVisible();

        await app.tick('My Recording');
        await app.withSelection('Remove');
        await expect(app.toast).toContainText('Spotify does not let apps remove local files.');
        await app.tick('With Cover');
        await app.withSelection('Save');
        await expect(app.dialog).toContainText('1 local file left out');
        await app.dialog.getByLabel('Name').fill('  ');
        await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
        await expect(app.toast).toContainText('Created "My songs"');
        expect(spotify.names('My songs')).toEqual(['With Cover']);
    });

    test('Spotify is asked whether a song plays when it did not say', async ({ app }) => {
        const unclear = song('Unclear', 'Adele', { is_playable: undefined, available_markets: [] });
        const spotify = library({ liked: [unclear] });
        spotify.intercept = (method, path) => (path === '/tracks' ? [200, { tracks: [{ ...unclear, is_playable: false }] }] : null);
        await app.start(spotify);
        await app.choosePlaylist('Liked Songs');
        await expect(app.row('Unclear')).toContainText('Unavailable');
    });

    test('Many playlists that Spotify does not share are named briefly', async ({ app }) => {
        const spotify = library({
            playlists: Object.fromEntries(['One', 'Two', 'Three', 'Four', 'Five'].map(name => [name, { owner: SOMEONE_ELSE, songs: [HELLO] }]))
        });
        spotify.intercept = (method, path) => (path.endsWith('/items') ? [403, { error: { status: 403 } }] : null);
        await app.start(spotify);
        await expect(app.page.getByText('"One", "Two", "Three" and 2 more')).toBeVisible();
    });
});

test.describe('Parts that do not load', () => {
    test('A playlist with a missing page says how many songs are missing', async ({ app }) => {
        const spotify = library({ playlists: { Long: songs(240, 'Song', 'Adele'), Mix: [NOUR] } });
        const { id } = spotify.playlist('Long');
        spotify.intercept = (method, path, query) => (path === `/playlists/${id}/items` && Number(query.get('offset')) === 100 ? REFUSED : null);
        await app.start(spotify);
        await expect(app.page.getByText(/"Long" is incomplete \(\d+ songs missing\)/)).toBeVisible();
        await expect(app.playlistRow('Long')).toContainText(/\d+ of 240 missing/);

        await app.go('Compare');
        await app.choose('First playlist', 'Long (240)');
        await app.choose('Second playlist', 'Mix (1)');
        await expect(app.page.getByTestId('compare-status')).toHaveText('"Long" could not be loaded fully, so there is nothing to compare yet.');
        await expect(app.count).toHaveText('0');
    });

    test('Without Liked Songs the rest is shown, with a way to try again', async ({ app }) => {
        const spotify = library();
        spotify.intercept = (method, path) => (path === '/me/tracks' ? REFUSED : null);
        await app.start(spotify);
        await expect(app.page.getByText('Some playlists may be missing')).toBeVisible();
        allowAll(app);
        await app.button('Try again').click();
        await expect(app.playlistRow('Liked Songs')).toBeVisible();
        await expect(app.page.getByText('Some playlists may be missing')).toHaveCount(0);
    });

    test('Top songs that do not load are explained', async ({ app }) => {
        const spotify = library();
        spotify.intercept = (method, path) => (path === '/me/top/tracks' ? REFUSED : null);
        await app.start(spotify);
        await app.go('Top songs');
        await expect(app.page.getByText('These songs could not be loaded: Bad request.')).toBeVisible();
        await app.button('Artists', { exact: true }).click();
        await expect(app.page.getByText('These songs could not be loaded: Bad request.')).toBeVisible();
        await expect(app.page.getByText('Spotify did not share')).toHaveCount(0);

        spotify.intercept = (method, path) => (path === '/me/top/artists' ? REFUSED : null);
        await app.button('Last 12 months').click();
        await expect(app.page.getByText('Spotify did not share top artists for this period.')).toBeVisible();
        await app.button('Genres', { exact: true }).click();
        await expect(app.page.getByText('Spotify did not share genres for your top artists.')).toBeVisible();
        await app.button('Songs', { exact: true }).click();
        await expect(app.titles).toHaveText(['Hello', 'Yellow']);
    });

    test('When the Excel part of the app does not load, the dialog stays', async ({ app, page }) => {
        await app.start(library());
        await page.route('**/assets/excelFile*', route => route.abort());
        await app.go('All songs');
        await app.button('Excel').click();
        await app.dialog.getByRole('button', { name: 'Download' }).click();
        await expect(app.toast).toContainText('Check your connection, load the page again, and try once more.');
        await expect(app.dialog).toBeVisible();
    });
});

test.describe('Login problems', () => {
    test('The server does not answer', async ({ app, page }) => {
        await page.route('**/api/auth/session', route => route.fulfill({ status: 500, json: {} }));
        await app.open(library());
        await page.unroute('**/api/auth/session');
        await page.route('**/api/auth/session', route => route.fulfill({ status: 500, json: {} }));
        await page.reload();
        await expect(app.toast).toContainText('Could not restore your login.');
        await page.goto('/?login=success');
        await expect(app.toast).toContainText('Spotify login could not be completed.');
    });

    test('Logging out does not reach the server', async ({ app, page }) => {
        await app.start(library());
        await page.route('**/api/auth/logout', route => route.fulfill({ status: 500 }));
        await app.openSettings();
        await app.button('Log out').click();
        await expect(app.toast).toContainText('Logout did not reach the server.');
        await expect(app.button('Continue with Spotify')).toBeVisible();
    });

    test('A link from before the login that does not exist', async ({ app }) => {
        await app.start(library(), { storage: { pending_playlist_link: 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M' } });
        await expect(app.toast).toContainText('Could not open that playlist: it does not exist, or it is private');
        await expect(app.heading).toHaveText('Your library');
    });
});

test.describe('Changes that stop halfway', () => {
    test('Adding many songs: says how many are missing, and adds only those the next time', async ({ app }) => {
        const many = songs(150, 'Song', 'Adele');
        await app.start(library({ liked: many, playlists: { Party: [HELLO] } }));
        await app.choosePlaylist('Liked Songs');
        await app.button('Save to playlist').click();
        await app.dialog.getByRole('button', { name: 'Existing playlist' }).click();
        await app.choose('Playlist', 'Party (1)');
        refuse(app, 'POST', { from: 2 });
        await app.dialog.getByRole('button', { name: 'Add 150 songs' }).click();
        await expect(app.toast).toContainText('Added 100 songs to "Party". 50 could not be added, so try again.', PATIENT);
        allowAll(app);
        await app.dialog.getByRole('button', { name: 'Add 150 songs' }).click();
        await expect(app.toast).toContainText('Added 50 songs to "Party". 100 were already there');
        expect(app.spotify.names('Party')).toEqual(['Hello', ...many.map(s => s.name)]);
    });

    test('A new playlist that is not complete says so', async ({ app }) => {
        await app.start(library({ liked: songs(150, 'Song', 'Adele') }));
        await app.choosePlaylist('Liked Songs');
        await app.button('Save to playlist').click();
        refuse(app, 'POST', { from: 3 });
        await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
        await expect(app.toast).toContainText('Created "My songs", but 50 of 150 songs could not be added.', PATIENT);
        expect(app.spotify.names('My songs')).toHaveLength(100);
    });

    test('Saving the order can be finished later', async ({ app }) => {
        await app.start(library({ playlists: { Mix: [YELLOW, NOUR, KIFAK, HELLO, NOSS] } }));
        await app.choosePlaylist('Mix');
        await app.choose('Sort songs', 'Sort: Title');
        refuse(app, 'PUT', { from: 2 });
        await app.button('Save this order').click();
        await expect(app.toast).toContainText('"Mix" is only partly sorted. No songs were removed.');
        expect(app.spotify.names('Mix')).toHaveLength(5);
        allowAll(app);
        await app.button('Save this order').click();
        await expect(app.toast).toContainText('Saved the new order of "Mix"');
        expect(app.spotify.names('Mix')).toEqual(['Ah W Noss', 'Hello', 'Kifak Inta', 'Nour El Ain', 'Yellow']);
    });

    test('A playlist that changed on Spotify is loaded again instead of sorted', async ({ app }) => {
        await app.start(library({ playlists: { Mix: [YELLOW, NOUR, HELLO] } }));
        await app.choosePlaylist('Mix');
        await app.choose('Sort songs', 'Sort: Title');
        app.spotify.playlist('Mix').songs.push(NOSS);
        app.spotify.playlist('Mix').version = 9;
        await app.button('Save this order').click();
        await expect(app.toast).toContainText('Not saved: "Mix" was not fully loaded. It is now, so check it and save again.');
        expect(app.spotify.changes).toEqual([]);
        await expect(app.titles).toHaveText(['Ah W Noss', 'Hello', 'Nour El Ain', 'Yellow']);
        await app.button('Save this order').click();
        await expect(app.toast).toContainText('Saved the new order of "Mix"');
        expect(app.spotify.names('Mix')).toEqual(['Ah W Noss', 'Hello', 'Nour El Ain', 'Yellow']);
    });

    test('A move that cannot take the songs out of the old playlist says where they are', async ({ app }) => {
        await app.start(library());
        await app.choosePlaylist('Mix');
        await app.tick('Nour El Ain');
        await app.withSelection('Move');
        await app.choose('Playlist', 'Party (2)');
        refuse(app, 'DELETE');
        await app.dialog.getByRole('button', { name: 'Move 1 song' }).click();
        await expect(app.toast).toContainText('The songs are in "Party" now. "Mix" was not fully updated (Bad request).');
        expect(app.spotify.names('Party')).toContain('Nour El Ain');
        expect(app.spotify.names('Mix')).toContain('Nour El Ain');
    });

    test('An undo that cannot put the songs in order says so, and finishes later', async ({ app }) => {
        await app.start(library());
        await app.choosePlaylist('Party');
        await app.remove('Hello');
        await expect(app.toast).toContainText('Removed 1 song');
        refuse(app, 'PUT');
        await app.toast.getByRole('button', { name: 'Undo' }).click();
        await expect(app.toast).toContainText('The songs are back, but maybe not in their earlier order in "Party". Choose Undo to try again, or find this change in Backups.');
        expect(app.spotify.names('Party')).toEqual(['Ah W Noss', 'Hello']);
        allowAll(app);
        // The newest backup is of the undo itself, which would take the song out again
        await app.undo();
        expect(app.spotify.names('Party')).toEqual(['Hello', 'Ah W Noss']);
    });

    test('An undo that Spotify refuses can be done again from Backups', async ({ app }) => {
        await app.start(library());
        await app.choosePlaylist('Party');
        await app.remove('Hello');
        await expect(app.toast).toContainText('Removed 1 song');
        refuse(app, 'POST');
        await app.toast.getByRole('button', { name: 'Undo' }).click();
        await expect(app.toast).toContainText('1 song could not be put back in "Party". Choose Undo to try again, or find this change in Backups.', PATIENT);
        await expect(app.toast.getByRole('button', { name: 'Undo' })).toBeEnabled();
        allowAll(app);
        await app.openSettings();
        await app.button('Backups').click();
        await app.dialog.getByRole('listitem').filter({ hasText: 'Remove' }).getByRole('button', { name: 'Undo' }).click();
        await expect(app.toast).toContainText('Undone.');
        expect(app.spotify.names('Party')).toEqual(['Hello', 'Ah W Noss']);
    });

    test('Undoing a move that stops halfway loses no song', async ({ app }) => {
        await app.start(library());
        await app.choosePlaylist('Mix');
        await app.tick('Nour El Ain');
        await app.withSelection('Move');
        await app.choose('Playlist', 'Party (2)');
        await app.dialog.getByRole('button', { name: 'Move 1 song' }).click();
        await expect(app.toast).toContainText('Moved 1 song');
        refuse(app, 'POST');
        await app.toast.getByRole('button', { name: 'Undo' }).click();
        await expect(app.toast).toContainText('could not be put back in "Mix"', PATIENT);
        expect(app.spotify.names('Party')).toContain('Nour El Ain');
    });
});

test.describe('A browser that cannot save anything', () => {
    test('changes stop before they start, because there would be no backup', async ({ app, page }) => {
        await app.start(library());
        await app.choosePlaylist('Party');
        await breakStorage(page);
        await app.remove('Hello');
        await expect(app.toast).toContainText('A backup could not be saved in this browser');
        expect(app.spotify.changes).toEqual([]);
    });

    test('corrections and smart playlists say that they are not remembered', async ({ app, page }) => {
        await app.start(library());
        await app.go('Arabic songs');
        await breakStorage(page);
        await app.tick('Ah W Noss');
        await app.withSelection('Not Arabic');
        await app.dialog.getByRole('button', { name: 'Remember' }).click();
        await expect(app.toast).toContainText('This works until you close the page');
        await expect(app.count).toHaveText('2');
        await app.button('Save to playlist').click();
        await app.dialog.getByRole('checkbox', { name: /Keep it up to date/ }).check();
        await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
        await expect(app.toast).toContainText('could not remember to keep the playlist up to date');
        expect(app.spotify.names('My Arabic songs')).toHaveLength(2);
    });
});

test.describe('Less used buttons', () => {
    test('Replace one song, and like the version of a song in a playlist of someone else', async ({ app }) => {
        const live = { ...PLAYABLE_CLOCKS, id: 'clockslive', uri: 'spotify:track:clockslive', name: 'Clocks - Live' };
        await app.start(library({ catalog: [live], playlists: { 'Top hits': { owner: SOMEONE_ELSE, songs: [GONE, YELLOW] } } }));
        app.spotify.searchResults = [live];
        await app.go('Insights');
        await app.button('Show and find replacements').click();
        // For all songs at once, adding to Liked Songs is not ticked
        await app.button('Review 1 found').first().click();
        await expect(app.dialog.getByRole('checkbox')).not.toBeChecked();
        await expect(app.dialog.getByRole('button', { name: /^Replace 0/ })).toBeDisabled();
        await app.dialog.getByRole('button', { name: 'Cancel' }).click();

        await expect(app.row('Clocks')).toContainText('Read-only playlist: can\'t delete or replace');
        await app.row('Clocks').getByRole('button', { name: 'Add to Liked Songs' }).click();
        await expect(app.dialog).toContainText('Check this one');
        await expect(app.dialog).toContainText('"Top hits" is a read-only playlist of someone else, so the old song can\'t be deleted or replaced there. The new song is added to your Liked Songs instead.');
        await app.dialog.getByRole('button', { name: 'Add 1 song to Liked Songs' }).click();
        await expect(app.toast).toContainText('Added 1 song to Liked Songs.');
        expect(app.spotify.names('Liked Songs')).toContain('Clocks - Live');
        expect(app.spotify.names('Top hits')).toEqual(['Clocks', 'Yellow']);

        // The old song is still in the other playlist, but there is nothing left to do about it
        await expect(app.titles).toHaveCount(0);
        await expect(app.page.getByRole('region', { name: 'Unavailable songs' })).toHaveCount(0);
        await app.page.locator('.chip', { hasText: 'Unavailable only' }).click();
        await expect(app.row('Clocks')).toContainText('You have a version that plays');
        await app.go('Home');
        await expect(app.page.getByText('no longer plays')).toHaveCount(0);
        await app.page.reload();
        await app.settled();
        await expect(app.page.getByText('no longer plays')).toHaveCount(0);
    });

    test('Only the ticked songs are replaced, in my playlists and in Liked Songs at once', async ({ app }) => {
        const gone = song('Fix You', 'Coldplay', { is_playable: false });
        const plays = { ...gone, id: 'fixyounew', uri: 'spotify:track:fixyounew', is_playable: true };
        const spotify = library({
            catalog: [PLAYABLE_CLOCKS, plays],
            playlists: { Mix: [NOUR, GONE], 'Top hits': { owner: SOMEONE_ELSE, songs: [gone] } }
        });
        spotify.intercept = (method, path, query) => (path === '/search'
            ? [200, { tracks: { items: query.get('q').includes('Clocks') ? [PLAYABLE_CLOCKS] : [plays] } }]
            : null);
        await app.start(spotify);
        await app.go('Insights');
        await app.button('Show and find replacements').click();
        await app.button('Review 2 found').first().click();
        const box = (title) => app.dialog.locator('label').filter({ hasText: title }).getByRole('checkbox');
        await expect(box('Clocks')).toBeChecked();
        await expect(box('Fix You')).not.toBeChecked();
        await box('Fix You').check();
        await box('Clocks').uncheck();
        await expect(app.dialog.getByRole('button', { name: 'Add 1 song to Liked Songs' })).toBeEnabled();
        await box('Clocks').check();
        await app.dialog.getByRole('button', { name: 'Replace 1, add 1 to Liked Songs' }).click();
        await expect(app.toast).toContainText('Replaced 1 song in 1 playlist. Added 1 song to Liked Songs.');
        expect(spotify.playlist('Mix').songs.map(s => s.id)).toEqual([NOUR.id, PLAYABLE_CLOCKS.id]);
        expect(spotify.liked.map(s => s.id)).toContain('fixyounew');
        expect(spotify.names('Top hits')).toEqual(['Fix You']);
        await app.undo();
        expect(spotify.playlist('Mix').songs.map(s => s.id)).toEqual([NOUR.id, GONE.id]);
        expect(spotify.liked.map(s => s.id)).not.toContain('fixyounew');
    });

    test('A version that plays but cannot be liked is not called added', async ({ app }) => {
        await app.start(library({ catalog: [PLAYABLE_CLOCKS], playlists: { 'Top hits': { owner: SOMEONE_ELSE, songs: [GONE] } } }));
        app.spotify.searchResults = [PLAYABLE_CLOCKS];
        await app.go('Insights');
        await app.button('Show and find replacements').click();
        const like = async () => {
            await app.row('Clocks').getByRole('button', { name: 'Add to Liked Songs' }).click();
            await app.dialog.getByRole('button', { name: 'Add 1 song to Liked Songs' }).click();
        };
        refuse(app, 'PUT');
        await like();
        await expect(app.toast).toContainText('1 song could not be added to Liked Songs, so try again.', PATIENT);
        app.spotify.intercept = (method, path) => (path === '/me/tracks' ? REFUSED : null);
        await like();
        await expect(app.toast).toContainText('Could not add the replacements to Liked Songs.');
        // Liked in the Spotify app in the meantime
        allowAll(app);
        app.spotify.liked.push(PLAYABLE_CLOCKS);
        await like();
        await expect(app.toast).toContainText('Your Liked Songs already have the new version.');
    });

    test('Searching for replacements says when there is nothing to search for', async ({ app }) => {
        const local = song('My Recording', 'Me', { id: null, uri: 'spotify:local:me::my+recording:120', is_local: true });
        await app.start(library({ liked: [], playlists: { Mix: [local] } }));
        await app.go('Insights');
        await app.button('Show and find replacements').click();
        await expect(app.toast).toContainText('There are no unavailable songs that can be searched for on Spotify.');

        app.spotify.playlist('Mix').songs = [GONE, PLAYABLE_CLOCKS];
        app.spotify.playlist('Mix').version = 2;
        await app.go('Home');
        await app.button('Refresh').click();
        await app.settled();
        await app.go('Insights');
        await app.button('Show and find replacements').click();
        await expect(app.toast).toContainText('All 1 available replacements are already here.');
    });

    test('Messages go away by themselves', async ({ app }) => {
        await app.start(library());
        await app.go('Arabic songs');
        await app.tick('Kifak Inta');
        await app.withSelection('Not Arabic');
        await app.dialog.getByRole('button', { name: 'Remember' }).click();
        await expect(app.toast).toContainText('Remembered. You can change it back under Not Arabic.');
        await expect(app.toast).toHaveCount(0, { timeout: 10000 });
    });

    test('Several songs are corrected at once, or everything by their artists', async ({ app }) => {
        const artists = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];
        await app.start(library({ liked: artists.flatMap(name => [song(`First of ${name}`, name), song(`Second of ${name}`, name)]), playlists: {} }));
        await app.go('Arabic songs');
        await app.button(/^Not Arabic/).click();
        await app.tick(...artists.map(name => `First of ${name}`));
        await app.withSelection('Arabic');
        await expect(app.dialog.getByRole('radio', { name: 'Only these 7 songs' })).toBeChecked();
        await expect(app.dialog.getByText('One, Two, Three, Four, Five and 2 more')).toBeVisible();
        await app.dialog.getByRole('radio', { name: /^Every song by these artists/ }).check();
        await app.dialog.getByRole('radio', { name: 'Only these 7 songs' }).check();
        await app.dialog.getByRole('button', { name: 'Remember' }).click();
        await expect(app.count).toHaveText('7');
        await app.tick(...artists.map(name => `Second of ${name}`));
        await app.withSelection('Arabic');
        await app.dialog.getByRole('radio', { name: /^Every song by these artists/ }).check();
        await app.dialog.getByRole('button', { name: 'Remember' }).click();
        await expect(app.page.getByText('Every song here is Arabic.')).toBeVisible();
    });

    test('Liking a version that plays can be undone', async ({ app }) => {
        await app.start(library({ catalog: [PLAYABLE_CLOCKS], playlists: { 'Top hits': { owner: SOMEONE_ELSE, songs: [GONE] } } }));
        app.spotify.searchResults = [PLAYABLE_CLOCKS];
        await app.go('Insights');
        await expect(app.page.getByRole('region', { name: 'Unavailable songs' })).toContainText("All in read-only playlists of other people");
        await app.button('Show and find replacements').click();
        await app.row('Clocks').getByRole('button', { name: 'Add to Liked Songs' }).click();
        await app.dialog.getByRole('button', { name: 'Add 1 song to Liked Songs' }).click();
        await expect(app.toast).toContainText('Added 1 song to Liked Songs.');
        await app.undo();
        expect(app.spotify.names('Liked Songs')).not.toContain('Clocks');
        await expect(app.row('Clocks')).toBeVisible();
    });

    test('Guests count as artists when asked', async ({ app, page }) => {
        await app.start(library({ liked: [song('Duet', ['Adele', 'Guest Star'])], playlists: {} }));
        await app.go('Insights');
        const guest = page.getByRole('region', { name: 'Artists' }).getByRole('button', { name: 'Guest Star' });
        await expect(guest).toHaveCount(0);
        await page.getByLabel('Count guests').check();
        await guest.click();
        await expect(app.titles).toHaveText(['Duet']);
    });

    test('Each filter can be cleared on its own', async ({ app, page }) => {
        await app.start(library());
        await app.go('Insights');
        const chart = (name, bar) => page.getByRole('region', { name }).getByRole('button', { name: bar });
        await app.explore('Decade');
        await chart('Decades', '1990s').click();
        // Shows all unavailable songs, whatever was chosen before
        await app.button('Show and find replacements').click();
        await expect(app.titles).toHaveText(['Clocks']);
        await app.explore('Genre');
        await chart('Genres', 'Rock').click();
        await app.explore('Decade');
        await chart('Decades', '2000s').click();
        await expect(app.titles).toHaveText(['Clocks']);
        await page.locator('.chip', { hasText: 'Unavailable only' }).click();
        await expect(app.count).toHaveText('2');
        await page.locator('.chip', { hasText: '2000s' }).click();
        await page.locator('.chip', { hasText: 'Rock' }).click();
        await expect(app.count).toHaveText('7');
        await expect(page.locator('.chip')).toHaveCount(0);
    });

    test('Duplicates can keep the most popular copy', async ({ app, page }) => {
        const popular = song('Yellow', 'Coldplay', { id: 'popular', popularity: 99, added: '2025-01-01T00:00:00Z' });
        const old = song('Yellow', 'Coldplay', { id: 'old', popularity: 1, added: '2015-01-01T00:00:00Z' });
        await app.start(library({ liked: [], playlists: { Mix: [popular, old] } }));
        await app.go('Duplicates');
        const extra = page.getByRole('listitem').filter({ hasText: 'Extra copy' });
        await expect(extra.getByRole('checkbox')).toBeChecked();
        await page.getByText('How duplicates are found').click();
        await app.choose('Which copy to keep', 'Most popular');
        await app.withSelection('Remove');
        await app.dialog.getByRole('button', { name: /^Remove \d/ }).click();
        await expect(app.toast).toContainText('Removed 1 song');
        expect(app.spotify.playlist('Mix').songs.map(s => s.id)).toEqual(['popular']);
    });

    test('Show all, choosing Excel columns one by one, and lists with nothing to do', async ({ app }) => {
        await app.start(library({ liked: songs(500, 'Song', 'Fairuz'), playlists: { Mix: [NOUR] } }));
        await app.go('Arabic songs');
        await app.button('Show all').click();
        await expect(app.titles).toHaveCount(501);
        await app.button(/^Not Arabic/).click();
        await expect(app.page.getByText('Every song here is Arabic.')).toBeVisible();

        await app.choosePlaylist('Mix');
        await app.go('All songs');
        await app.button('Excel').click();
        const columns = app.dialog.getByRole('heading', { name: /^Columns/ });
        const before = await columns.textContent();
        await app.dialog.getByRole('checkbox').first().click();
        await expect(columns).not.toHaveText(before);
        await app.dialog.getByRole('button', { name: 'All', exact: true }).click();
        await expect(columns).toHaveText(/^Columns \((\d+) of \1\)$/);
        await app.page.keyboard.press('Escape');

        await app.button('Save to playlist').click();
        await app.dialog.getByRole('button', { name: 'Existing playlist' }).click();
        await app.choose('Playlist', 'Mix (1)');
        await app.dialog.getByRole('button', { name: 'Add 1 song' }).click();
        await expect(app.toast).toContainText('"Mix" already has all of these songs. Nothing was added.');
    });

    test('Choosing several playlists, until none is left', async ({ app }) => {
        await app.start(library());
        await app.button('Choose several playlists').click();
        await app.playlistRow('Mix').click();
        await expect(app.heading).toHaveText('Mix3');
        await app.playlistRow('Mix').click();
        await expect(app.heading).toHaveText('All songs7');
        await app.go('Home');
        await app.button('Open a link').click();
        await app.dialog.getByRole('textbox').fill('nothing');
        await app.page.keyboard.press('Enter');
        await expect(app.dialog.getByRole('alert')).toBeVisible();
        await app.dialog.getByRole('button', { name: 'Cancel' }).click();
        await expect(app.dialog).toHaveCount(0);
    });
});

test('A move to a new playlist that fails says that the new playlist is empty', async ({ app, page }) => {
    await app.start(library());
    await app.choosePlaylist('Party');
    await app.tick('Hello');
    await app.withSelection('Move');
    await app.dialog.getByRole('button', { name: 'New playlist' }).click();
    await app.dialog.getByLabel('Name').fill('Fresh');
    await breakStorage(page);
    await app.dialog.getByRole('button', { name: /^Move \d/ }).click();
    await expect(app.toast).toHaveText(
        'Nothing was moved: A backup could not be saved in this browser. The new playlist "Fresh" is empty, so you can delete it in Spotify.'
    );
    expect(app.spotify.names('Party')).toEqual(['Hello', 'Ah W Noss']);
    await expect(app.playlistRow('Fresh')).toBeVisible();
    await expect(app.dialog).toHaveCount(0);
});
