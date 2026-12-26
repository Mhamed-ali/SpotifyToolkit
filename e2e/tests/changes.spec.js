import { expect, test } from '../support/app.js';
import { song, songs } from '../support/fakeSpotify.js';
import { GONE, HELLO, KIFAK, NOSS, NOUR, PLAYABLE_CLOCKS, YELLOW, library } from '../support/library.js';

const later = (ms, value = null) => new Promise(resolve => { setTimeout(() => resolve(value), ms); });
const REFUSED = [500, { error: { status: 500, message: 'Server error' } }];

test('Remove, then undo, puts the songs and their order back', async ({ app }) => {
    await app.start(library());
    await app.choosePlaylist('Mix');
    await app.remove('Nour El Ain', 'Clocks');
    await expect(app.toast).toContainText('Removed 2 songs in 1 playlist.');
    expect(app.spotify.names('Mix')).toEqual(['Yellow', 'Yellow']);
    await expect(app.titles).toHaveText(['Yellow']);
    await app.undo();
    expect(app.spotify.names('Mix')).toEqual(['Nour El Ain', 'Yellow', 'Clocks', 'Yellow']);
    await expect(app.titles).toHaveText(['Nour El Ain', 'Yellow', 'Clocks']);
});

test('A song in several playlists is only removed where the user chooses', async ({ app }) => {
    await app.start(library());
    await app.go('All songs');
    await app.tick('Yellow');
    await app.withSelection('Remove');
    await expect(app.dialog).toContainText("You can't edit this playlist");
    await expect(app.dialog.getByRole('checkbox', { name: /Top hits/ })).toBeDisabled();
    for (const name of [/Liked Songs/, /Mix/]) await app.dialog.getByRole('checkbox', { name }).setChecked(/Mix/.test(name));
    await app.dialog.getByRole('button', { name: /^Remove \d/ }).click();
    await expect(app.toast).toContainText('Removed');
    expect(app.spotify.names('Mix')).toEqual(['Nour El Ain', 'Clocks']);
    expect(app.spotify.names('Liked Songs')).toContain('Yellow');
});

test('Removing duplicates keeps one copy, and undo brings the other back', async ({ app }) => {
    await app.start(library());
    await app.go('Duplicates');
    await app.withSelection('Remove');
    await app.dialog.getByRole('button', { name: 'Remove 1 from 1 playlist' }).click();
    await expect(app.page.getByText('No duplicates in Everything.')).toBeVisible();
    expect(app.spotify.names('Mix')).toEqual(['Nour El Ain', 'Yellow', 'Clocks']);
    await app.undo();
    expect(app.spotify.names('Mix')).toEqual(['Nour El Ain', 'Yellow', 'Clocks', 'Yellow']);
    await expect(app.count).toHaveText('1 extra copy');
});

test('Removing from Liked Songs and undoing it', async ({ app }) => {
    await app.start(library());
    await app.choosePlaylist('Liked Songs');
    await app.remove('Hello');
    await expect(app.titles).toHaveText(['Nour El Ain', 'Yellow', 'Kifak Inta']);
    expect(app.spotify.names('Liked Songs')).not.toContain('Hello');
    await app.undo();
    expect(app.spotify.names('Liked Songs')).toContain('Hello');
    await expect(app.count).toHaveText('4');
});

test('Save to a new playlist', async ({ app }) => {
    await app.start(library());
    await app.go('Arabic songs');
    await app.button('Save to playlist').click();
    await app.dialog.getByLabel('Name').fill('Tarab');
    await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
    await expect(app.toast).toContainText('Created "Tarab" with 3 songs.');
    expect(app.spotify.names('Tarab')).toEqual(['Nour El Ain', 'Kifak Inta', 'Ah W Noss']);
    await app.choosePlaylist('Tarab');
    await expect(app.count).toHaveText('3');
});

test('Save to an existing playlist skips what is there, and undo takes only the new songs out', async ({ app }) => {
    await app.start(library());
    await app.go('All songs');
    await app.tick('Hello', 'Kifak Inta');
    await app.withSelection('Save');
    await app.dialog.getByRole('button', { name: 'Existing playlist' }).click();
    await app.choose('Playlist', 'Party (2)');
    await app.dialog.getByRole('button', { name: 'Add 2 songs' }).click();
    await expect(app.toast).toContainText('Added 1 song to "Party". 1 were already there');
    expect(app.spotify.names('Party')).toEqual(['Hello', 'Ah W Noss', 'Kifak Inta']);
    await app.undo();
    expect(app.spotify.names('Party')).toEqual(['Hello', 'Ah W Noss']);
});

test('Move to another playlist, then undo', async ({ app }) => {
    await app.start(library());
    await app.choosePlaylist('Mix');
    await app.tick('Nour El Ain');
    await app.withSelection('Move');
    await app.choose('Playlist', 'Party (2)');
    await app.dialog.getByRole('button', { name: 'Move 1 song' }).click();
    await expect(app.toast).toContainText('Moved 1 song to "Party".');
    expect(app.spotify.names('Party')).toEqual(['Hello', 'Ah W Noss', 'Nour El Ain']);
    expect(app.spotify.names('Mix')).toEqual(['Yellow', 'Clocks', 'Yellow']);
    expect(app.spotify.names('Liked Songs')).toContain('Nour El Ain');
    await expect(app.titles).toHaveText(['Yellow', 'Clocks']);
    await app.undo();
    expect(app.spotify.names('Party')).toEqual(['Hello', 'Ah W Noss']);
    expect(app.spotify.names('Mix')).toEqual(['Nour El Ain', 'Yellow', 'Clocks', 'Yellow']);
});

test('Move to a new playlist from several places at once', async ({ app }) => {
    await app.start(library());
    await app.go('All songs');
    await app.tick('Nour El Ain');
    await app.withSelection('Move');
    await app.dialog.getByRole('button', { name: 'New playlist' }).click();
    await app.dialog.getByLabel('Name').fill('Amr');
    await expect(app.dialog.getByRole('checkbox', { name: 'Liked Songs (1)' })).toBeChecked();
    await app.dialog.getByRole('checkbox', { name: 'Liked Songs (1)' }).uncheck();
    await app.dialog.getByRole('button', { name: 'Move 1 song' }).click();
    await expect(app.toast).toContainText('Moved 1 song to "Amr".');
    expect(app.spotify.names('Amr')).toEqual(['Nour El Ain']);
    expect(app.spotify.names('Mix')).toEqual(['Yellow', 'Clocks', 'Yellow']);
    expect(app.spotify.names('Liked Songs')).toContain('Nour El Ain');
});

test('Saving becomes a move with one tick, only out of the playlists that are ticked', async ({ app }) => {
    await app.start(library({ playlists: { Mix: [YELLOW], Party: [YELLOW, HELLO] }, liked: [YELLOW] }));
    await app.go('All songs');
    await app.tick('Yellow');
    await app.withSelection('Save');
    await expect(app.dialog.getByRole('heading', { name: 'Save 1 song' })).toBeVisible();
    await app.dialog.getByRole('checkbox', { name: /^Move them/ }).check();
    await expect(app.dialog.getByRole('heading', { name: 'Move 1 song' })).toBeVisible();
    await app.dialog.getByRole('checkbox', { name: /^Liked Songs/ }).uncheck();
    await app.dialog.getByRole('checkbox', { name: /^Mix/ }).uncheck();
    await app.dialog.getByRole('checkbox', { name: /^Mix/ }).check();
    await app.dialog.getByLabel('Name').fill('Favourites');
    await app.dialog.getByRole('button', { name: 'Move 1 song' }).click();
    await expect(app.toast).toContainText('Moved 1 song to "Favourites".');
    expect(['Favourites', 'Liked Songs', 'Mix', 'Party'].map(name => app.spotify.names(name)))
        .toEqual([['Yellow'], ['Yellow'], [], ['Hello']]);
});

test('A move that Spotify refuses halfway removes nothing', async ({ app }) => {
    await app.start(library());
    await app.choosePlaylist('Mix');
    await app.tick('Nour El Ain');
    await app.withSelection('Move');
    await app.choose('Playlist', 'Party (2)');
    app.spotify.intercept = method => (method === 'POST' ? [403, { error: { status: 403, message: 'No' } }] : null);
    await app.dialog.getByRole('button', { name: 'Move 1 song' }).click();
    // The app tries a few times before it gives up
    await expect(app.toast).toContainText('Nothing was removed from the old place.', { timeout: 15000 });
    expect(app.spotify.names('Mix')).toEqual(['Nour El Ain', 'Yellow', 'Clocks', 'Yellow']);
    await expect(app.dialog).toBeVisible();
});

test('Sorting unsorted songs into a playlist empties the list', async ({ app }) => {
    await app.start(library());
    await app.go('Unsorted');
    await app.tick('Kifak Inta');
    await app.withSelection('Save');
    await app.dialog.getByRole('button', { name: 'Existing playlist' }).click();
    await app.choose('Playlist', 'Mix (4)');
    await app.dialog.getByRole('button', { name: 'Add 1 song' }).click();
    await expect(app.page.getByText('Every song you liked is in one of your playlists.')).toBeVisible();
    expect(app.spotify.names('Mix')).toContain('Kifak Inta');
    expect(app.spotify.names('Liked Songs')).toContain('Kifak Inta');
});

test('Replace songs that no longer play, in place, and undo it', async ({ app }) => {
    await app.start(library({ catalog: [PLAYABLE_CLOCKS] }));
    app.spotify.searchResults = [PLAYABLE_CLOCKS];
    await app.go('Insights');
    await app.button('Show and find replacements').click();
    await expect(app.toast).toContainText('Found playable versions of 1 of 1 songs.');
    await app.row('Clocks').getByRole('button', { name: 'Hear new' }).click();
    await expect(app.page.getByTitle(/^Spotify preview/)).toHaveAttribute('src', /clocksnew/);
    await app.button('Close the player').click();
    await app.button('Review 1 found').first().click();
    await expect(app.dialog).toContainText('The new song takes its place in "Mix".');
    await app.dialog.getByRole('button', { name: 'Replace 1 song' }).click();
    await expect(app.toast).toContainText('Replaced 1 song in 1 playlist.');
    expect(app.spotify.playlist('Mix').songs.map(s => s.id)).toEqual([NOUR.id, YELLOW.id, 'clocksnew', YELLOW.id]);
    await app.undo();
    expect(app.spotify.playlist('Mix').songs.map(s => s.id)).toEqual([NOUR.id, YELLOW.id, GONE.id, YELLOW.id]);
});

test('A replacement that Spotify does not have is not offered', async ({ app }) => {
    await app.start(library());
    await app.go('Insights');
    await app.button('Show and find replacements').click();
    await expect(app.toast).toContainText('found no version that plays');
    await expect(app.row('Clocks')).toContainText('No match on Spotify');
    await expect(app.row('Clocks').getByRole('link', { name: /^Look on Spotify/ }))
        .toHaveAttribute('href', 'https://open.spotify.com/search/Clocks%20Coldplay/tracks');
    await expect(app.button(/^(Replace|Review)/)).toHaveCount(0);
});

test('A search that failed is not called "no match", and works again later', async ({ app }) => {
    await app.start(library({ catalog: [PLAYABLE_CLOCKS] }));
    app.spotify.searchResults = [PLAYABLE_CLOCKS];
    app.spotify.intercept = (method, path) => (path === '/search' ? [400, { error: { status: 400, message: 'Bad' } }] : null);
    await app.go('Insights');
    await app.button('Show and find replacements').click();
    await expect(app.toast).toContainText('1 of 1 searches failed. Try again in a minute.');
    await expect(app.row('Clocks')).toContainText('Search failed');
    await expect(app.row('Clocks')).not.toContainText('No match');
    app.spotify.intercept = () => null;
    await app.button('Find replacements on Spotify').click();
    await expect(app.toast).toContainText('Found playable versions of 1 of 1 songs.');
    await expect(app.row('Clocks')).not.toContainText('Search failed');
});

test('Save the order of a playlist, and undo it', async ({ app }) => {
    await app.start(library({ playlists: { Mix: [YELLOW, HELLO, NOSS, KIFAK, NOUR] } }));
    await app.choosePlaylist('Mix');
    await app.choose('Sort songs', 'Sort: Title');
    await app.button('Save this order').click();
    await expect(app.toast).toContainText('Saved the new order of "Mix" on Spotify.');
    expect(app.spotify.names('Mix')).toEqual(['Ah W Noss', 'Hello', 'Kifak Inta', 'Nour El Ain', 'Yellow']);
    await expect(app.page.getByLabel('Sort songs')).toHaveValue('default');
    await app.undo();
    expect(app.spotify.names('Mix')).toEqual(['Yellow', 'Hello', 'Ah W Noss', 'Kifak Inta', 'Nour El Ain']);
});

test('Shuffle a playlist for good: what you see is what Spotify gets, and Undo brings the order back', async ({ app, page }) => {
    const mix = Array.from({ length: 30 }, (_, i) => song(`Song ${i + 1}`, 'Adele'));
    const names = mix.map(s => s.name);
    await app.start(library({ playlists: { Mix: mix, Party: [HELLO, NOSS] } }));
    await app.choosePlaylist('Mix');
    await app.button('Shuffle', { exact: true }).click();
    await expect(app.page.getByLabel('Sort songs')).toHaveValue('shuffle');
    const first = await app.titles.allTextContents();
    await app.button('Shuffle again').click();
    await expect(app.titles).not.toHaveText(first);
    const shown = await app.titles.allTextContents();
    expect([...shown].sort()).toEqual([...names].sort());
    expect(app.spotify.names('Mix')).toEqual(names);

    await app.button('Save this order').click();
    await expect(app.toast).toContainText('Saved the new order of "Mix" on Spotify.');
    expect(app.spotify.names('Mix')).toEqual(shown);
    expect(app.spotify.changes.every(change => change.startsWith('PUT'))).toBe(true);
    await expect(app.titles).toHaveText(shown);
    await app.undo();
    expect(app.spotify.names('Mix')).toEqual(names);

    // A random order ends with the list it was made for
    await app.button('Shuffle', { exact: true }).click();
    await app.choosePlaylist('Party');
    await expect(page.getByLabel('Sort songs')).toHaveValue('default');
    await expect(app.titles).toHaveText(['Hello', 'Ah W Noss']);
    await app.choose('Sort songs', 'Sort: Shuffled');
    await app.go('Duplicates');
    await expect(page.getByLabel('Sort songs')).toHaveValue('default');
    await expect(app.button(/^Shuffle/)).toHaveCount(0);
});

test('Any list can be saved as a new playlist in a random order', async ({ app }) => {
    await app.start(library({ liked: Array.from({ length: 20 }, (_, i) => song(`Song ${i + 1}`, 'Adele')) }));
    await app.choosePlaylist('Liked Songs');
    await expect(app.button('Shuffle', { exact: true })).toHaveCount(0);
    await app.choose('Sort songs', 'Sort: Shuffled');
    await expect(app.button('Shuffle again')).toBeVisible();
    await expect(app.button('Save this order')).toHaveCount(0);
    const shown = await app.titles.allTextContents();
    await app.button('Save to playlist').click();
    await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
    await expect(app.toast).toContainText('Created "My songs" with 20 songs.');
    expect(app.spotify.names('My songs')).toEqual(shown);
    expect(shown).not.toEqual(app.spotify.names('Liked Songs'));
});

test('The order can only be saved for one playlist that is mine', async ({ app }) => {
    await app.start(library());
    const save = app.button('Save this order');
    for (const name of ['Liked Songs', 'Top hits', 'Everything']) {
        await app.choosePlaylist(name);
        await app.choose('Sort songs', 'Sort: Title');
        await expect(save).toHaveCount(0);
    }
    await app.choosePlaylist('Mix');
    await expect(save).toBeVisible();
});

test('A failed change says so, and the dialog stays open to try again', async ({ app }) => {
    await app.start(library());
    app.spotify.intercept = method => (method === 'POST' ? REFUSED : null);
    await app.go('Arabic songs');
    await app.button('Save to playlist').click();
    await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
    await expect(app.toast).toContainText('Could not create the playlist');
    app.spotify.intercept = () => null;
    await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
    await expect(app.toast).toContainText('Created "My Arabic songs"');
    await expect(app.dialog).toHaveCount(0);
});

test('A playlist that changed on Spotify is loaded again instead of changed', async ({ app }) => {
    await app.start(library());
    await app.choosePlaylist('Mix');
    app.spotify.playlist('Mix').songs.shift();
    app.spotify.playlist('Mix').version = 9;
    await app.remove('Yellow');
    await expect(app.toast).toContainText('nothing was changed');
    expect(app.spotify.changes).toEqual([]);
    await expect(app.titles).toHaveText(['Yellow', 'Clocks']);
});

test('While a change runs, no other change can start', async ({ app }) => {
    await app.start(library());
    await app.go('All songs');
    let finish;
    const paused = new Promise(resolve => { finish = resolve; });
    app.spotify.intercept = method => (method === 'POST' ? paused : null);
    await app.button('Save to playlist').click();
    await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
    await expect(app.dialog.getByRole('button', { name: 'Saving...' })).toBeDisabled();
    await app.page.keyboard.press('Escape');
    await expect(app.button('Save to playlist')).toBeDisabled();
    await app.tick('Hello');
    await expect(app.selectionBar.getByRole('button', { name: 'Remove' })).toBeDisabled();
    app.spotify.intercept = () => null;
    finish();
    await expect(app.toast).toContainText('Created "My songs" with 7 songs.');
    await expect(app.button('Save to playlist')).toBeEnabled();
});

test('Backups list each change once, undo from there, and Home shows them too', async ({ app }) => {
    await app.start(library());
    await app.go('All songs');
    await app.tick('Yellow');
    await app.withSelection('Remove');
    for (const name of [/Liked Songs/, /Mix/]) await app.dialog.getByRole('checkbox', { name }).check();
    await app.dialog.getByRole('button', { name: 'Remove 3 from 2 playlists' }).click();
    await expect(app.toast).toContainText('Removed');
    expect(app.spotify.names('Liked Songs')).not.toContain('Yellow');

    await app.go('Home');
    const recent = app.page.getByRole('region', { name: 'Recent changes' });
    await expect(recent.getByRole('listitem')).toHaveCount(1);
    await recent.getByRole('button', { name: 'All backups' }).click();
    await expect(app.dialog.getByRole('listitem')).toHaveCount(1);
    await expect(app.dialog.getByRole('listitem')).toContainText('Liked Songs');
    await expect(app.dialog.getByRole('listitem')).toContainText('Mix');
    await app.dialog.getByRole('button', { name: 'Undo' }).click();
    await expect(app.toast).toContainText('Undone.');
    expect(app.spotify.names('Mix')).toEqual(['Nour El Ain', 'Yellow', 'Clocks', 'Yellow']);
    expect(app.spotify.names('Liked Songs')).toContain('Yellow');
});

test('Undo works after reloading the page, and keeps songs added since', async ({ app }) => {
    await app.start(library());
    await app.choosePlaylist('Party');
    await app.remove('Hello');
    await expect(app.toast).toContainText('Removed');
    const added = song('Added In Spotify', 'Adele');
    app.spotify.known.set(added.uri, added);
    app.spotify.playlist('Party').songs.push(added);
    await app.page.reload();
    await app.settled();
    await app.go('Home');
    await app.page.getByRole('region', { name: 'Recent changes' }).getByRole('button', { name: 'Undo' }).click();
    await expect(app.toast).toContainText('Undone. "Party" is back as before.');
    expect(app.spotify.names('Party')).toEqual(['Hello', 'Ah W Noss', 'Added In Spotify']);
});

test('Hundreds of songs are removed and put back in order', async ({ app }) => {
    const many = songs(250, 'Song', 'Adele');
    await app.start(library({ playlists: { Long: [...many, HELLO] } }));
    await app.choosePlaylist('Long');
    await app.page.getByLabel('Search songs').fill('song');
    await app.button('Select all').click();
    await app.withSelection('Remove');
    await app.dialog.getByRole('button', { name: 'Remove 250 from 1 playlist' }).click();
    await expect(app.toast).toContainText('Removed 250 songs');
    expect(app.spotify.names('Long')).toEqual(['Hello']);
    await app.undo();
    expect(app.spotify.names('Long')).toEqual([...many, HELLO].map(s => s.name));
});

test('Logging out while duplicates are removed does not lose the copy to keep', async ({ app }) => {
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
    await app.button('Log out').click();
    await expect(app.toast).toContainText('A change is still being saved. Log out when it is done.');
    await expect(app.toast).toContainText('Removed 1 song', { timeout: 10000 });
    expect(spotify.names('Mix').filter(name => name === 'Yellow')).toHaveLength(1);
    await app.openSettings();
    await app.button('Log out').click();
    await expect(app.button('Continue with Spotify')).toBeVisible();
});

test('Closing the tab asks first while a change is being saved', async ({ app, page }) => {
    const spotify = library();
    await app.start(spotify);
    await app.choosePlaylist('Party');
    let finish;
    spotify.intercept = method => (method === 'DELETE' ? new Promise(resolve => { finish = () => resolve(null); }) : null);
    const questions = [];
    page.on('dialog', dialog => {
        questions.push(dialog.type());
        return dialog.dismiss();
    });
    await app.remove('Hello');
    await expect.poll(() => typeof finish).toBe('function');
    await page.close({ runBeforeUnload: true });
    await expect.poll(() => questions).toEqual(['beforeunload']);
    finish();
    await expect(app.toast).toContainText('Removed 1 song');
    await Promise.all([page.waitForEvent('close'), page.close({ runBeforeUnload: true })]);
    expect(questions).toHaveLength(1);
});
