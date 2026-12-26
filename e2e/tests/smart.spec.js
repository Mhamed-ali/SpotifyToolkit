import { expect, test } from '../support/app.js';
import { ME, SOMEONE_ELSE, song, songs } from '../support/fakeSpotify.js';
import { HELLO, NOUR, THIS_YEAR, YELLOW, library } from '../support/library.js';

const REFUSED = [400, { error: { status: 400, message: 'Bad request' } }];
const today = new Date().toISOString();

const saveSmart = async (app, name) => {
    await app.button('Save to playlist').click();
    await app.dialog.getByLabel('Name').fill(name);
    await app.dialog.getByRole('checkbox', { name: /Keep it up to date/ }).check();
    await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
    await expect(app.toast).toContainText(`Created "${name}"`);
};

const like = (app, ...added) => {
    added.forEach(one => app.spotify.known.set(one.uri, one));
    app.spotify.liked.unshift(...added);
};

test('Arabic songs added this year: one tap adds the new ones', async ({ app }) => {
    await app.start(library());
    await app.go('Smart playlists');
    await expect(app.page.getByText('No smart playlists yet')).toBeVisible();

    await app.go('Arabic songs');
    await app.choose('When songs were added', 'Added this year');
    await saveSmart(app, 'Arabic now');
    expect(app.spotify.names('Arabic now')).toEqual(['Kifak Inta', 'Ah W Noss']);

    await app.go('Smart playlists');
    const card = app.page.getByRole('listitem', { name: 'Arabic now' });
    await expect(card).toContainText('Arabic songs, added this year, from Everything');
    await expect(card).toContainText('Up to date');
    await expect(card.getByRole('button', { name: 'Update' })).toBeDisabled();

    const now = new Date().toISOString();
    like(app, song('Tamally Maak', 'Amr Diab', { added: now }), song('Fix You', 'Coldplay', { added: now }), song('Old Song', 'Fairuz', { added: `${THIS_YEAR - 2}-01-01T00:00:00Z` }));
    await app.page.reload();
    await app.settled();
    await app.go('Smart playlists');
    await expect(card).toContainText('1 new song to add');
    await card.getByRole('button', { name: 'Update' }).click();
    await expect(app.toast).toContainText('Added 1 song to "Arabic now".');
    await expect(card).toContainText('Up to date');
    expect(app.spotify.names('Arabic now')).toEqual(['Kifak Inta', 'Ah W Noss', 'Tamally Maak']);
    await app.undo();
    expect(app.spotify.names('Arabic now')).toEqual(['Kifak Inta', 'Ah W Noss']);
});

test('A song that the user takes out does not come back', async ({ app }) => {
    await app.start(library());
    await app.go('Arabic songs');
    await saveSmart(app, 'Tarab');
    await app.go('Smart playlists');
    const card = app.page.getByRole('listitem', { name: 'Tarab' });
    await card.getByRole('button', { name: 'Open' }).click();
    await expect(app.heading).toHaveText('Tarab3');
    await app.remove('Ah W Noss');
    await expect(app.toast).toContainText('Removed 1 song');
    await app.go('Smart playlists');
    await expect(card).toContainText('Up to date');
});

test('A rule keeps its playlist, search and genre', async ({ app }) => {
    await app.start(library());
    await app.choosePlaylist('Party');
    await app.page.getByLabel('Search songs').fill('hello');
    await saveSmart(app, 'Only Hello');
    await app.playlistRow('Everything').click();
    await app.go('Insights');
    await app.page.getByRole('region', { name: 'Genres' }).getByRole('button', { name: 'Pop' }).click();
    await saveSmart(app, 'Pop mix');

    like(app, song('Hello Again', 'Adele'));
    app.spotify.playlist('Party').songs.push(song('Hello There', 'Fairuz'));
    await app.page.reload();
    await app.settled();
    await app.go('Smart playlists');
    await expect(app.page.getByRole('listitem', { name: 'Only Hello' })).toContainText('Songs, matching "hello", from Party');
    await expect(app.page.getByRole('listitem', { name: 'Only Hello' })).toContainText('1 new song to add');
    await expect(app.page.getByRole('listitem', { name: 'Pop mix' })).toContainText(/genre Pop/);
    await expect(app.page.getByRole('listitem', { name: 'Pop mix' })).toContainText('1 new song to add');
});

test('Stopping a rule keeps the playlist, and a deleted playlist is explained', async ({ app }) => {
    await app.start(library());
    await app.go('Arabic songs');
    await saveSmart(app, 'Tarab');
    await app.go('All songs');
    await saveSmart(app, 'All of it');
    await app.go('Smart playlists');
    await app.page.getByRole('listitem', { name: 'Tarab' }).getByRole('button', { name: 'Stop updating' }).click();
    await expect(app.page.getByRole('listitem', { name: 'Tarab' })).toHaveCount(0);
    await expect(app.playlistRow('Tarab')).toBeVisible();

    app.spotify.playlists = app.spotify.playlists.filter(p => p.name !== 'All of it');
    await app.page.reload();
    await app.settled();
    await app.go('Smart playlists');
    const card = app.page.getByRole('listitem', { name: 'All of it' });
    await expect(card).toContainText('This playlist is no longer in your library.');
    await expect(card.getByRole('button', { name: 'Update' })).toBeDisabled();
});

test('Lists that are not a rule do not offer to stay up to date', async ({ app }) => {
    await app.start(library({ top: [HELLO] }));
    for (const tool of ['Duplicates', 'Compare', 'Top songs']) {
        await app.go(tool);
        await app.button('Save to playlist').click();
        await expect(app.dialog.getByRole('checkbox', { name: /Keep it up to date/ })).toHaveCount(0);
        await app.page.keyboard.press('Escape');
    }
    await app.go('All songs');
    await app.tick('Hello');
    await app.withSelection('Save');
    await expect(app.dialog.getByRole('checkbox', { name: /Keep it up to date/ })).toHaveCount(0);
});

test('A smart playlist from a playlist of someone else finds the songs they add', async ({ app }) => {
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

test('Songs that did not reach a new smart playlist are offered again', async ({ app }) => {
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

test('Undoing an update of a smart playlist offers the songs again', async ({ app }) => {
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

test('Smart playlists made in another tab are kept', async ({ app, page }) => {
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

    // The other tab stops one, and this tab shows that without a reload
    await app.go('Smart playlists');
    await expect(app.page.getByRole('listitem', { name: 'Other tab' })).toBeVisible();
    await page.evaluate(() => {
        const rules = JSON.parse(localStorage.getItem('toolkit_smart_me')).filter(rule => rule.playlistName !== 'Other tab');
        localStorage.setItem('toolkit_smart_me', JSON.stringify(rules));
        window.dispatchEvent(new StorageEvent('storage', { key: 'toolkit_smart_me' }));
    });
    await expect(app.page.getByRole('listitem', { name: 'Other tab' })).toHaveCount(0);
    await expect(app.page.getByRole('listitem', { name: 'This tab' })).toBeVisible();
});

test('Unsorted songs are not offered while a playlist that may hold them did not load', async ({ app }) => {
    const spotify = library({ liked: [HELLO], playlists: { Party: [HELLO] } });
    const rule = {
        id: 'new', playlistId: 'new', playlistName: 'To sort', workflow: 'unsorted', filters: {}, scope: null, scopeName: 'Everything', seen: [], updatedAt: '2026-01-01T00:00:00Z'
    };
    spotify.playlists.push({ id: 'new', name: 'To sort', owner: ME, songs: [] });
    spotify.intercept = (method, path) => (path === `/playlists/${spotify.playlist('Party').id}/items` ? REFUSED : null);
    await app.start(spotify, { storage: { toolkit_smart_me: JSON.stringify([rule]) } });
    await app.go('Smart playlists');
    const card = app.page.getByRole('listitem', { name: 'To sort' });
    await expect(card).toContainText('Not checked, because a playlist did not load');
    await expect(card.getByRole('button', { name: 'Update' })).toBeDisabled();
    spotify.intercept = () => null;
    await app.button('Try again').click();
    await expect(card).toContainText('Up to date');
});
