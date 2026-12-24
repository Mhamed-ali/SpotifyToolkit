import { expect, test } from '../support/app.js';
import { song } from '../support/fakeSpotify.js';
import { HELLO, THIS_YEAR, library } from '../support/library.js';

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
