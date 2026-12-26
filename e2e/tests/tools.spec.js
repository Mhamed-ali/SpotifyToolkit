import { expect, test } from '../support/app.js';
import { SOMEONE_ELSE, song, songs } from '../support/fakeSpotify.js';
import { HELLO, KIFAK, LEVITATING, NOSS, NOUR, YELLOW, library } from '../support/library.js';

test('Home counts the library and opens the right tool for each problem', async ({ app }) => {
    await app.start(library());
    await expect(app.heading).toHaveText('Your library');
    await expect(app.page.getByText('7 songs in 3 playlists')).toBeVisible();
    const tasks = app.page.getByRole('region', { name: 'To tidy up' });
    await expect(tasks.getByRole('listitem')).toHaveText([/^1extra copy/, /^1song that no longer plays/, /^1liked song in no playlist/]);

    await tasks.getByRole('button', { name: 'Review' }).click();
    await expect(app.heading).toHaveText('Duplicates1 extra copy');
    await app.go('Home');
    await tasks.getByRole('button', { name: 'Replace' }).click();
    await expect(app.heading).toHaveText('Insights1');
    await expect(app.titles).toHaveText(['Clocks']);
    await expect(app.titles).toBeInViewport();
    await app.go('Home');
    await tasks.getByRole('button', { name: 'Sort' }).click();
    await expect(app.titles).toHaveText(['Kifak Inta']);

    await app.go('Home');
    await app.button('3 Arabic (43%)').click();
    await expect(app.heading).toHaveText('Arabic songs3');
    await app.go('Home');
    await app.button('2 songs added in 2021').click();
    await expect(app.heading).toHaveText('Insights2');
    await expect(app.titles).toHaveText(['Nour El Ain', 'Yellow']);
    await expect(app.page.getByLabel('When songs were added')).toHaveValue('2021');
});

test('Home says so when there is nothing to do, also for an empty library', async ({ app }) => {
    await app.start(library({ liked: [HELLO], playlists: { Party: [HELLO] } }));
    await expect(app.page.getByText('Nothing. Your library is in order.')).toBeVisible();
    await app.spotify.playlists.splice(0);
    app.spotify.liked = [];
    await app.button('Refresh').click();
    await expect(app.page.getByText('0 songs in 0 playlists')).toBeVisible();
    for (const tool of ['All songs', 'Arabic songs', 'Duplicates', 'Unsorted', 'Compare', 'Insights']) {
        await app.go(tool);
        await expect(app.count).toHaveText(tool === 'Duplicates' ? '0 extra copies' : '0');
    }
});

test('All songs: each song once, with search, dates and sorting', async ({ app }) => {
    await app.start(library());
    await app.go('All songs');
    await expect(app.titles).toHaveText(['Nour El Ain', 'Yellow', 'Hello', 'Kifak Inta', 'Clocks', 'Ah W Noss', 'Levitating']);
    await expect(app.row('Yellow')).toContainText('+2');

    await app.choose('Sort songs', 'Sort: Title');
    await expect(app.titles.first()).toHaveText('Ah W Noss');
    await app.choose('Sort songs', 'Sort: Newest release');
    await expect(app.titles.first()).toHaveText('Levitating');
    await app.choose('Sort songs', 'Sort: Most popular');
    await expect(app.titles.first()).toHaveText('Yellow');

    await app.choose('Sort songs', 'Sort: Oldest added');
    await expect(app.titles.first()).toHaveText('Clocks');
    await app.choose('Sort songs', 'Sort: Playlist order');
    await expect(app.titles.first()).toHaveText('Nour El Ain');

    await app.choose('When songs were added', 'Added this year');
    await expect(app.titles).toHaveText(['Kifak Inta', 'Ah W Noss'], { useInnerText: true });
    await app.page.getByLabel('Search songs').fill('nancy');
    await expect(app.titles).toHaveText(['Ah W Noss']);
    await app.page.getByLabel('Search songs').fill('nothing like this');
    await expect(app.page.getByText('No songs match these filters.')).toBeVisible();
});

test('All songs: the number behind a playlist opens the names of all playlists with that song', async ({ app, page }) => {
    await app.start(library());
    await app.go('All songs');
    const names = app.row('Yellow').getByRole('tooltip');
    await expect(names).toBeHidden();
    await app.row('Yellow').getByText('+2').hover();
    await expect(names).toBeVisible();
    await expect(names.locator('span')).toHaveText(['Liked Songs', 'Mix', 'Top hits']);
    await page.mouse.move(0, 0);
    await expect(names).toBeHidden();
    // And with the keyboard
    await app.row('Yellow').locator('.has-more').focus();
    await expect(names).toBeVisible();
});

test('One playlist or several can be chosen, and searched by name', async ({ app }) => {
    await app.start(library());
    await app.choosePlaylist('Party');
    await expect(app.heading).toHaveText('Party2');
    await app.button('Choose several playlists').click();
    await app.playlistRow('Top hits').click();
    await expect(app.heading).toHaveText('Party + Top hits4');
    await app.go('Arabic songs');
    await expect(app.titles).toHaveText(['Ah W Noss']);
    await app.playlistRow('Party').click();
    await expect(app.count).toHaveText('0');
    await app.playlistRow('Everything').click();
    await expect(app.count).toHaveText('3');

    await app.page.getByLabel('Find a playlist').fill('par');
    await expect(app.playlistRow('Mix')).toHaveCount(0);
    await expect(app.playlistRow('Party')).toBeVisible();
    await app.page.getByLabel('Find a playlist').fill('zzz');
    await expect(app.page.getByText('No playlist has that name.')).toBeVisible();
});

test('Arabic songs: found by artist, corrected by hand, and remembered', async ({ app }) => {
    await app.start(library());
    await app.go('Arabic songs');
    await expect(app.titles).toHaveText(['Nour El Ain', 'Kifak Inta', 'Ah W Noss']);
    await expect(app.row('Nour El Ain')).toContainText('Known artist: Amr Diab');

    await app.tick('Nour El Ain');
    await app.withSelection('Not Arabic');
    await app.dialog.getByRole('button', { name: 'Remember' }).click();
    await expect(app.titles).toHaveText(['Kifak Inta', 'Ah W Noss']);

    await app.button('Not Arabic (5)').click();
    await app.tick('Yellow');
    await app.withSelection('Arabic');
    await app.dialog.getByText('Every song by this artist').click();
    await app.dialog.getByRole('button', { name: 'Remember' }).click();
    await expect(app.titles).toHaveText(['Nour El Ain', 'Hello', 'Levitating']);

    await app.page.reload();
    await app.settled();
    await app.go('Arabic songs');
    await expect(app.titles).toHaveText(['Yellow', 'Kifak Inta', 'Clocks', 'Ah W Noss']);
    await app.page.getByText('How Arabic songs are found').click();
    await expect(app.page.getByText('You corrected 1 song and 1 artist.')).toBeVisible();
    await app.button('Forget all').click();
    await expect(app.titles).toHaveText(['Nour El Ain', 'Kifak Inta', 'Ah W Noss']);
});

test('Arabic songs: genres count, except in strict mode, which is remembered', async ({ app }) => {
    const unknown = song('Midnight', 'New Band');
    await app.start(library({ liked: [unknown, KIFAK], playlists: {}, genres: { artistnewband: ['egyptian pop'] } }));
    await app.go('Arabic songs');
    await expect(app.titles).toHaveText(['Midnight', 'Kifak Inta']);
    await app.page.getByText('How Arabic songs are found').click();
    await app.button('Strict', { exact: true }).click();
    await expect(app.titles).toHaveText(['Kifak Inta']);
    await app.page.reload();
    await app.settled();
    await app.go('Arabic songs');
    await expect(app.titles).toHaveText(['Kifak Inta']);
});

test('Duplicates: the options decide what counts as a copy', async ({ app }) => {
    const remaster = song('Yellow - 2011 Remaster', 'Coldplay', { duration_ms: 202000 });
    await app.start(library({ liked: [YELLOW], playlists: { Mix: [YELLOW, remaster], Party: [YELLOW] } }));
    await app.go('Duplicates');
    await expect(app.titles).toHaveText(['Yellow', 'Yellow - 2011 Remaster']);
    await expect(app.page.getByTestId('selected')).toHaveText('1 of 1 extra copy selected');

    await app.page.getByText('How duplicates are found').click();
    await app.button('Same track').click();
    await expect(app.count).toHaveText('0 extra copies');
    await app.button('Across playlists').click();
    await expect(app.titles).toHaveText(['Yellow', 'Yellow', 'Yellow']);
    await app.button('Same song').click();
    await expect(app.count).toHaveText('3 extra copies');
    await app.page.getByLabel('Seconds that the length may differ').fill('0');
    await expect(app.count).toHaveText('2 extra copies');
});

test('Duplicates: copies in each playlist are listed by playlist, and a playlist can be closed', async ({ app, page }) => {
    await app.start(library({
        liked: [HELLO, KIFAK, HELLO],
        playlists: { Mix: [YELLOW, NOSS, YELLOW, YELLOW], Party: [NOSS], Calm: [NOUR, NOUR] }
    }));
    await app.go('Duplicates');
    const headings = page.getByRole('main').getByRole('heading', { level: 2 });
    await expect(headings).toHaveText([
        /^Liked Songs1 of 1 extra copy selected$/, /^Mix2 of 2 extra copies selected$/, /^Calm1 of 1 extra copy selected$/
    ]);
    await expect(app.titles).toHaveText(['Hello', 'Hello', 'Yellow', 'Yellow', 'Yellow', 'Nour El Ain', 'Nour El Ain']);

    // A closed playlist keeps its ticks, also when the list changes
    await app.playlistHeading('Mix').click();
    await expect(app.playlistHeading('Mix')).toHaveAttribute('aria-expanded', 'false');
    await expect(app.titles).toHaveText(['Hello', 'Hello', 'Nour El Ain', 'Nour El Ain']);
    await expect(page.getByTestId('selected')).toHaveText('4 of 4 extra copies selected');
    await page.getByLabel('Search songs').fill('nothing like this');
    await expect(page.getByText('No songs match these filters.')).toBeVisible();
    await page.getByLabel('Search songs').fill('yellow');
    await expect(headings).toHaveText([/^Mix2 of 2 extra copies selected$/]);
    await expect(app.titles).toHaveCount(0);
    await page.getByLabel('Search songs').fill('');
    await app.button('Select none').click();
    await expect(app.playlistHeading('Mix')).toContainText('0 of 2 extra copies selected');
    await app.button('Select all').click();
    await expect(app.playlistHeading('Mix')).toContainText('2 of 2 extra copies selected');

    await app.button('Collapse all').click();
    await expect(app.titles).toHaveCount(0);
    await app.button('Expand all').click();
    await expect(app.titles).toHaveCount(7);

    // There is nothing to group across playlists, or in one playlist
    await page.getByText('How duplicates are found').click();
    await app.button('Across playlists').click();
    await expect(app.titles).toHaveCount(9);
    await expect(app.playlistHeading('Mix')).toHaveCount(0);
    await app.button('Each playlist').click();
    await expect(app.playlistHeading('Mix')).toBeVisible();
    await app.choosePlaylist('Mix');
    await expect(app.titles).toHaveText(['Yellow', 'Yellow', 'Yellow']);
    await expect(app.playlistHeading('Mix')).toHaveCount(0);
});

test('Duplicates: the extra copies in a closed playlist are removed too, as its heading says', async ({ app }) => {
    await app.start(library({ playlists: { Mix: [YELLOW, NOSS, YELLOW], Calm: [NOUR, NOUR] } }));
    await app.go('Duplicates');
    await app.playlistHeading('Mix').click();
    await app.withSelection('Remove');
    await app.dialog.getByRole('button', { name: 'Remove 2 from 2 playlists' }).click();
    await expect(app.toast).toContainText('Removed 2 songs');
    expect(app.spotify.names('Mix')).toEqual(['Yellow', 'Ah W Noss']);
    expect(app.spotify.names('Calm')).toEqual(['Nour El Ain']);
});

test('Duplicates: one box selects the extra copies in a playlist, and never the copy to keep', async ({ app, page }) => {
    await app.start(library({ liked: [], playlists: { Mix: [YELLOW, NOSS, YELLOW, YELLOW], Calm: [NOUR, NOUR] } }));
    await app.go('Duplicates');
    const ticks = () => page.getByRole('listitem').getByRole('checkbox').evaluateAll(boxes => boxes.map(box => box.checked));
    const isMixed = () => app.playlistBox('Mix').evaluate(box => box.indeterminate);
    await expect(app.playlistBox('Mix')).toBeChecked();
    expect(await ticks()).toEqual([false, true, true, false, true]);

    await app.playlistBox('Mix').click();
    await expect(app.playlistHeading('Mix')).toContainText('0 of 2 extra copies selected');
    await expect(app.playlistHeading('Calm')).toContainText('1 of 1 extra copy selected');
    await expect(page.getByTestId('selected')).toHaveText('1 of 3 extra copies selected');
    await expect(app.playlistBox('Mix')).not.toBeChecked();
    expect(await isMixed()).toBe(false);
    await app.playlistBox('Mix').click();
    await expect(app.playlistBox('Mix')).toBeChecked();
    expect(await ticks()).toEqual([false, true, true, false, true]);
    await app.button('Select none').click();
    await app.button('Select all').click();
    expect(await ticks()).toEqual([false, true, true, false, true]);

    // The copy to keep is only selected by itself, and then the heading says so
    await app.boxesToKeep.first().click();
    await expect(app.playlistHeading('Mix')).toContainText('2 of 2 extra copies and 1 to keep selected');
    await app.playlistBox('Mix').click();
    expect(await ticks()).toEqual([false, false, false, false, true]);
    await app.boxesToKeep.first().click();
    expect(await isMixed()).toBe(true);
    await app.boxesToKeep.first().click();

    // It works on a closed playlist, and does not open it
    await app.playlistHeading('Mix').click();
    await app.playlistBox('Mix').click();
    await expect(app.playlistHeading('Mix')).toContainText('2 of 2 extra copies selected');
    await expect(app.titles).toHaveText(['Nour El Ain', 'Nour El Ain']);
});

test('Duplicates: with every copy selected, one of each stays unless the user says otherwise', async ({ app }) => {
    await app.start(library({ liked: [], playlists: { Mix: [YELLOW, NOSS, YELLOW, YELLOW], Calm: [NOUR, NOUR] } }));
    await app.go('Duplicates');
    const keepOne = app.dialog.getByRole('checkbox', { name: /^Keep one copy of each song/ });
    const remove = app.dialog.getByRole('button', { name: /^Remove \d/ });
    // Only the extra copies are selected at first, so there is nothing to ask
    await app.withSelection('Remove');
    await expect(remove).toHaveText('Remove 3 from 2 playlists');
    await expect(keepOne).toHaveCount(0);
    await app.button('Cancel').click();

    await app.playlistBox('Calm').click();
    await app.boxesToKeep.first().click();
    await app.withSelection('Remove');
    await expect(app.dialog).toContainText('You selected every copy of 1 song.');
    await expect(keepOne).toBeChecked();
    await expect(remove).toHaveText('Remove 2 from 1 playlist');
    await remove.click();
    await expect(app.toast).toContainText('Removed 2 songs');
    expect(app.spotify.names('Mix')).toEqual(['Yellow', 'Ah W Noss']);

    await app.boxesToKeep.click();
    await app.withSelection('Remove');
    await keepOne.uncheck();
    await expect(remove).toHaveText('Remove 2 from 1 playlist');
    await remove.click();
    // The message of the first time may still be there
    await expect.poll(() => app.spotify.names('Calm')).toEqual([]);
});

test('Duplicates: remasters can be kept, and the original release can stay', async ({ app, page }) => {
    const album = (year) => ({ album: { id: `a${year}`, name: 'Album', release_date: `${year}-06-26`, images: [] } });
    const remaster = song('Yellow - 2011 Remaster', 'Coldplay', { ...album(2000), added: '2015-01-01T00:00:00Z' });
    const reissue = song('Yellow', 'Coldplay', { id: 'reissue', ...album(2020), added: '2018-01-01T00:00:00Z' });
    const first = song('Yellow', 'Coldplay', { id: 'first', ...album(2000), added: '2022-01-01T00:00:00Z' });
    await app.start(library({ liked: [], playlists: { Mix: [remaster, reissue, first] } }));
    await app.go('Duplicates');
    const kept = page.getByRole('listitem').filter({ hasText: /Keep/ });
    await expect(app.count).toHaveText('2 extra copies');
    await expect(kept).toContainText('Yellow - 2011 Remaster');

    await page.getByText('How duplicates are found').click();
    await app.choose('Which copy to keep', 'Original release');
    await expect(kept).toContainText('Coldplay, 2000');
    await expect(kept).not.toContainText('Remaster');
    await app.button('Keep both').click();
    await expect(app.titles).toHaveText(['Yellow', 'Yellow']);
    await app.button('Same track').click();
    await expect(app.button('Keep both')).toBeDisabled();
    await app.button('Same song').click();

    // The choices are remembered
    await page.reload();
    await app.settled();
    await app.go('Duplicates');
    await app.withSelection('Remove');
    await app.dialog.getByRole('button', { name: /^Remove \d/ }).click();
    await expect(app.toast).toContainText('Removed 1 song');
    expect(app.spotify.playlist('Mix').songs.map(s => s.id)).toEqual([remaster.id, 'first']);
});

test('Unsorted: only liked songs that are in none of my own playlists', async ({ app }) => {
    await app.start(library({ liked: [NOUR, LEVITATING, KIFAK, NOSS] }));
    await app.go('Unsorted');
    // "Levitating" is only in a playlist of someone else
    await expect(app.titles).toHaveText(['Levitating', 'Kifak Inta']);
});

test('Compare: missing, shared and combined, and adding what is missing', async ({ app }) => {
    await app.start(library());
    await app.go('Compare');
    await app.choose('First playlist', 'Liked Songs (4)');
    await app.choose('Second playlist', 'Party (2)');
    const status = app.page.getByTestId('compare-status');
    await expect(status).toHaveText('3 songs from the first playlist, not in the second.');
    await expect(app.titles).toHaveText(['Nour El Ain', 'Yellow', 'Kifak Inta']);
    await app.button('In both').click();
    await expect(app.titles).toHaveText(['Hello']);
    await app.button('Combined').click();
    await expect(app.count).toHaveText('5');

    await app.button('Missing from second').click();
    await app.button('Add 3 songs to Party').click();
    await expect(status).toHaveText('0 songs from the first playlist, not in the second.');
    expect(app.spotify.names('Party')).toEqual(['Hello', 'Ah W Noss', 'Nour El Ain', 'Yellow', 'Kifak Inta']);
    await app.undo();
    expect(app.spotify.names('Party')).toEqual(['Hello', 'Ah W Noss']);

    await app.choose('Second playlist', 'Top hits (2)');
    await expect(app.button(/^Add \d+ songs? to Top hits/)).toBeDisabled();
    await app.choose('Second playlist', 'Liked Songs (4)');
    await expect(status).toHaveText('Choose two different playlists.');
});

test('Compare and Smart playlists say when songs are still loading', async ({ app }) => {
    const spotify = library();
    await app.start(spotify);
    await app.go('Arabic songs');
    await app.button('Save to playlist').click();
    await app.dialog.getByLabel('Name').fill('Tarab');
    await app.dialog.getByRole('checkbox', { name: /Keep it up to date/ }).check();
    await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
    await expect(app.toast).toContainText('Created "Tarab"');

    let finish;
    const paused = new Promise(resolve => { finish = resolve; });
    const { id } = spotify.playlist('Mix');
    spotify.playlist('Mix').version = 2;
    spotify.intercept = (method, path) => (path === `/playlists/${id}/items` ? paused : null);
    await app.page.reload();
    const open = (tool) => app.page.getByRole('navigation', { name: 'Tools', exact: true }).getByRole('button', { name: tool }).click();
    await open('Compare');
    await app.choose('First playlist', 'Mix (4)');
    await app.choose('Second playlist', 'Party (2)');
    await expect(app.page.getByTestId('compare-status')).toHaveText('Loading both playlists...');
    await open('Smart playlists');
    const card = app.page.getByRole('listitem', { name: 'Tarab' });
    await expect(card).toContainText('Looking for new songs...');
    await expect(card.getByRole('button', { name: 'Update' })).toBeDisabled();
    finish();
    await app.settled();
    await expect(card).toContainText('Up to date');
    await open('Compare');
    await expect(app.page.getByTestId('compare-status')).toContainText('from the first playlist, not in the second.');
});

test('Top songs: every period, and a way to approve when Spotify asks for it', async ({ app }) => {
    await app.start(library());
    await app.go('Top songs');
    await expect(app.titles).toHaveText(['Hello', 'Yellow']);
    await expect(app.heading).toHaveText('Your top 2 songs');
    await expect(app.page.getByText('The songs you played most in the last 4 weeks.')).toBeVisible();
    await expect(app.row('Yellow')).toContainText('#2');
    // Nobody added these songs, so there is nothing to choose or sort by
    await expect(app.page.getByLabel('When songs were added')).toHaveCount(0);
    const orders = app.page.getByLabel('Sort songs').getByRole('option');
    await expect(orders.first()).toHaveText('Sort: Ranking');
    await expect(orders.filter({ hasText: 'added' })).toHaveCount(0);
    await app.button('Recently played').click();
    await expect(orders.first()).toHaveText('Sort: Last played');
    await expect(app.titles).toHaveText(['Levitating']);
    await expect(app.row('Levitating')).not.toContainText('#');
    await expect(app.button('Artists', { exact: true })).toHaveCount(0);

    app.spotify.intercept = (method, path) => (path.startsWith('/me/top') ? [403, { error: { status: 403 } }] : null);
    await app.button('Last 12 months').click();
    await app.button('Connect again').click();
    await expect(app.page.getByText('Spotify login page')).toBeVisible();
    app.spotify.intercept = () => null;
    await app.page.goto('/?login=success');
    await expect(app.heading).toHaveText('Your top 2 songs');
});

test('Top songs: a list can be saved as a playlist, which gets the name of the period', async ({ app }) => {
    await app.start(library());
    await app.go('Top songs');
    await app.button('Last 12 months').click();
    await expect(app.titles).toHaveText(['Hello', 'Yellow']);
    await app.button('Save to playlist').click();
    // The list changes by itself, so it cannot be a rule
    await expect(app.dialog.getByRole('checkbox', { name: /Keep it up to date/ })).toHaveCount(0);
    const name = await app.dialog.getByLabel('Name').inputValue();
    expect(name).toContain('12 months');
    await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
    await expect(app.toast).toContainText(`Created "${name}" with 2 songs.`);
    expect(app.spotify.names(name)).toEqual(['Hello', 'Yellow']);
});

test('Top artists and genres, with the songs I have by each artist', async ({ app, page }) => {
    await app.start(library({ top: [HELLO, YELLOW, song('Not mine', 'Dua Lipa'), song('Untagged', 'New Band')] }));
    await app.go('Top songs');
    await app.tick('Hello');
    await app.button('Artists', { exact: true }).click();
    await expect(app.heading).toHaveText('Your top artists4');
    await expect(app.selectionBar).toHaveCount(0);
    const artists = page.getByRole('list', { name: 'Top artists' }).getByRole('listitem');
    await expect(artists).toHaveText([/^1Adele.*pop.*1 song$/, /^2Coldplay.*alternative rock.*2 songs$/, /^3Dua Lipa.*1 song$/, /^4New Band$/]);

    await app.button('Genres', { exact: true }).click();
    await expect(app.heading).toHaveText('Your top genres3');
    await expect(page.getByRole('list', { name: 'Top genres' }).getByRole('listitem'))
        .toHaveText(['1popAdele', '2alternative rockColdplay', '3dance popDua Lipa']);

    await app.button('Artists', { exact: true }).click();
    await artists.nth(1).getByRole('button', { name: '2 songs' }).click();
    await expect(app.titles).toHaveText(['Yellow', 'Clocks']);
});

test('Top songs: arrows show what moved since the last visit on another day', async ({ app, page }) => {
    await page.clock.setFixedTime(new Date('2026-12-20T10:00:00'));
    await app.start(library({ top: [HELLO, YELLOW, NOUR] }));
    await app.go('Top songs');
    await expect(page.getByText('Come back another day')).toBeVisible();
    await expect(page.locator('.rank-change')).toHaveCount(0);

    const visit = async (day, top) => {
        await page.clock.setFixedTime(new Date(day));
        app.spotify.top = top;
        await page.reload();
        await app.settled();
        await app.go('Top songs');
        await expect(app.titles).toHaveCount(top.length);
    };
    const expectChanges = async () => {
        await expect(page.getByText('since your visit on Dec 20, 2026')).toBeVisible();
        await expect(app.row('Nour El Ain')).toContainText('Up 2');
        await expect(app.row('Hello')).toContainText('Down 1');
        await expect(app.row('Kifak Inta')).toContainText('New');
        await app.button('Artists', { exact: true }).click();
        await expect(page.getByRole('listitem').filter({ hasText: 'Amr Diab' })).toContainText('Up 2');
    };
    await visit('2026-12-23T10:00:00', [NOUR, HELLO, KIFAK]);
    await expectChanges();
    // A second visit on the same day still compares with the earlier day
    await visit('2026-12-23T18:00:00', [NOUR, HELLO, KIFAK]);
    await expectChanges();
    // The next day, nothing moved
    await visit('2026-12-24T10:00:00', [NOUR, HELLO, KIFAK]);
    await expect(page.getByText('since your visit on Dec 23, 2026')).toBeVisible();
    await expect(page.locator('.rank-change')).toHaveCount(0);
});

test('Insights: numbers, and charts that filter the list', async ({ app }) => {
    await app.start(library());
    await app.go('Insights');
    await expect(app.page.locator('.facts').last()).toContainText('43%3 songs');
    const chart = (name, bar) => app.page.getByRole('region', { name }).getByRole('button', { name: bar });
    await chart('Artists', 'Coldplay').click();
    await expect(app.titles).toHaveText(['Yellow', 'Clocks']);
    await app.explore('Decade');
    await chart('Decades', '2000s').click();
    await expect(app.count).toHaveText('2');
    await app.page.getByTitle('Clear this filter').first().click();
    await expect(app.titles).toHaveText(['Yellow', 'Clocks', 'Ah W Noss']);
    await chart('Decades', '2000s').click();
    await app.explore('Genre');
    await chart('Genres', 'Pop').click();
    await expect(app.titles).toHaveText(['Hello', 'Levitating']);

    // Saving suggests a name that fits the genre
    await app.button('Save to playlist').click();
    await expect(app.dialog.getByLabel('Name')).toHaveValue(/pop/i);
});

test('Insights: the period changes the numbers, the charts and the list', async ({ app, page }) => {
    await app.start(library());
    await app.go('Insights');
    const fact = (name) => page.locator('.fact').filter({ has: page.getByRole('term').getByText(name, { exact: true }) });
    const period = page.getByRole('group', { name: 'Period' });
    await expect(fact('Songs')).toContainText('7');
    await expect(fact('Top genre')).toContainText('Arabic');
    await app.explore('Over time');
    await expect(page.getByRole('region', { name: 'Songs added each year' })).toBeVisible();

    await period.getByRole('button', { name: '1 month' }).click();
    await expect(fact('Songs added')).toContainText('2 more than in the period before');
    await expect(fact('Artists')).toContainText('2 new to your library');
    await expect(fact('Arabic')).toContainText('100%');
    await expect(app.titles).toHaveText(['Kifak Inta', 'Ah W Noss']);
    await expect(page.getByRole('region', { name: 'Songs added over time' })).toBeVisible();
    await app.explore('Genre');
    await expect(page.getByRole('region', { name: 'Genres' }).getByRole('button')).toHaveText([/^Arabic/]);
    await expect(page.getByRole('region', { name: 'What you play most' })).toContainText('last 4 weeks');
    await period.getByRole('button', { name: '3 months' }).click();
    await expect(page.getByRole('region', { name: 'What you play most' })).toContainText('Spotify has no list for this period, so this is the last 6 months.');
    await app.explore('Over time');
    await expect(page.getByRole('region', { name: 'Songs added over time' })).toBeVisible();

    await period.getByRole('button', { name: 'All time' }).click();
    await page.getByRole('region', { name: 'Songs added each year' }).getByRole('button', { name: /added in 2022/ }).click();
    await expect(app.titles).toHaveText(['Hello']);
    await expect(page.getByText('Songs you added in 2022.')).toBeVisible();
    await period.getByRole('button', { name: 'All time' }).click();
    await page.getByRole('region', { name: 'Playlists you added to' }).getByRole('button', { name: 'Party' }).click();
    await expect(app.count).toHaveText('2');
    await expect(page.getByRole('region', { name: 'Playlists you added to' })).toHaveCount(0);
});

test('Insights: only my own playlists and days count as added by me', async ({ app, page }) => {
    const theirs = song('Theirs', 'Dua Lipa', { added: new Date().toISOString() });
    const spotify = library({ playlists: { 'Party': [HELLO, NOSS], 'Top hits': { owner: SOMEONE_ELSE, songs: [YELLOW, theirs] } } });
    await app.start(spotify);
    await app.go('Insights');
    const added = page.getByRole('region', { name: 'Playlists you added to' });
    await expect(added.getByRole('button')).toHaveText([/^Liked Songs/, /^Party/]);
    const period = page.getByRole('group', { name: 'Period' });
    await period.getByRole('button', { name: '1 month' }).click();
    await expect(app.titles).toHaveText(['Kifak Inta', 'Ah W Noss']);

    await app.choosePlaylist('Top hits');
    await expect(page.getByText('Songs that were added in the last 30 days.')).toBeVisible();
    await expect(app.titles).toHaveText(['Theirs']);
});

test('Insights: a very long playing time is also given in days', async ({ app, page }) => {
    await app.start(library({ liked: [song('Endless', 'Adele', { duration_ms: 184 * 3600000 + 29 * 60000 })], playlists: {} }));
    await app.go('Insights');
    await expect(page.locator('.fact').filter({ hasText: 'Playing time' })).toContainText('184 hr 29 minThat is 7 days, 16 hr');
});

test('Insights: unavailable songs are there in every period, and so is a failed check', async ({ app, page }) => {
    const doubtful = song('Maybe', 'Adele', { is_playable: undefined, available_markets: [] });
    const spotify = library({ liked: [doubtful, YELLOW, KIFAK] });
    const refuse = (method, path) => (path === '/tracks' ? [400, { error: { status: 400, message: 'Bad' } }] : null);
    const answer = (method, path) => (path === '/tracks' ? [200, { tracks: [{ ...doubtful, is_playable: false }] }] : null);
    spotify.intercept = refuse;
    await app.start(spotify);
    const notice = page.getByText('Spotify did not say whether 1 song still plays');
    await expect(notice).toBeVisible();
    await app.go('Insights');
    await expect(notice).toBeVisible();
    const unavailable = page.getByRole('region', { name: 'Unavailable songs' });
    await expect(unavailable).toContainText('1 unavailable song');
    spotify.intercept = answer;
    await app.button('Check again').click();
    await expect(notice).toHaveCount(0);
    await expect(unavailable).toContainText('2 unavailable songs');

    await page.getByRole('group', { name: 'Period' }).getByRole('button', { name: '1 month' }).click();
    await expect(unavailable).toContainText('2 unavailable songs');
    await app.button('Show and find replacements').click();
    await expect(app.titles).toHaveText(['Maybe', 'Clocks']);
    await expect(app.titles.first()).toBeInViewport();

    // Without an answer on the next visit, what Spotify said before still counts
    spotify.intercept = refuse;
    await page.reload();
    await app.settled();
    await app.go('Home');
    await expect(page.getByText('2songs that no longer play')).toBeVisible();
    await expect(notice).toHaveCount(0);
});

test('Insights: what I play most, with all of it one tap away', async ({ app, page }) => {
    await app.start(library());
    await app.go('Insights');
    const played = page.getByRole('region', { name: 'What you play most' });
    await expect(played.getByRole('list', { name: 'Your top songs' }).getByRole('listitem')).toHaveText(['1HelloAdele', '2YellowColdplay']);
    await expect(played.getByRole('list', { name: 'Your top artists' }).getByRole('listitem')).toHaveText(['1Adele', '2Coldplay']);
    await played.getByRole('button', { name: 'See all 2' }).click();
    await expect(app.heading).toHaveText('Your top 2 songs');
    await expect(app.button('Last 12 months')).toHaveAttribute('aria-pressed', 'true');

    app.spotify.intercept = (method, path) => (path.startsWith('/me/top') ? [403, { error: { status: 403 } }] : null);
    await app.go('Insights');
    await page.getByRole('group', { name: 'Period' }).getByRole('button', { name: '1 month' }).click();
    await expect(played.getByRole('button', { name: 'Connect again' })).toBeVisible();
    await expect(page.locator('.facts').first()).toBeVisible();
});

test('Insights: every number explains itself, on hover and with its button', async ({ app, page }) => {
    await app.start(library());
    await app.go('Insights');
    const help = page.getByRole('tooltip').filter({ hasText: 'How much people everywhere play these songs' });
    await expect(help).toBeHidden();
    await page.locator('.fact').filter({ hasText: 'of 100' }).hover();
    await expect(help).toBeVisible();
    await app.heading.hover();
    await expect(help).toBeHidden();
    await page.getByRole('button', { name: 'What does Popularity mean?' }).focus();
    await page.keyboard.press('Enter');
    await expect(help).toBeVisible();
    const facts = await page.locator('.fact').count();
    await expect(page.getByRole('button', { name: /^What does .* mean\?$/ })).toHaveCount(facts);
});

test('Insights: unknown genres are explained, and a failed lookup can be repeated', async ({ app, page }) => {
    const spotify = library({ liked: [YELLOW, song('Nobody knows', 'Quiet Band')] });
    spotify.intercept = (method, path) => (path === '/artists' ? [400, { error: { status: 400, message: 'Bad' } }] : null);
    await app.start(spotify);
    await app.go('Insights');
    const genres = page.getByRole('region', { name: 'Genres' });
    await expect(genres).toContainText('The genres of 5 songs could not be loaded.');
    await expect(genres).not.toContainText('lists none');
    spotify.intercept = () => null;
    await genres.getByRole('button', { name: 'Load genres again' }).click();
    await expect(genres).toContainText('lists none for the artists of 1 song.');
    await expect(genres).not.toContainText('could not be loaded');
    await expect(genres.getByRole('button', { name: /^Rock/ })).toBeVisible();
});

test('Insights: one chart, by country, popularity and day', async ({ app, page }) => {
    await app.start(library());
    await app.go('Insights');
    const chart = page.getByRole('region', { name: 'Explore your songs' });
    const asked = () => app.spotify.requests.filter(request => request.includes('wikidata')).length;
    const chosen = chart.getByRole('status');
    expect(asked()).toBe(0);

    await app.explore('Country');
    await expect(chart.getByRole('region', { name: 'Countries' }).getByRole('button'))
        .toHaveText([/^United Kingdom4 \(57%\)|^United Kingdom3/, /^Egypt1/, /^Lebanon1/, /^Unknown country/]);
    expect(asked()).toBe(1);
    await chart.getByRole('button', { name: 'Egypt' }).click();
    await expect(app.titles).toHaveText(['Nour El Ain']);
    await expect(chosen).toHaveText('1 song chosen');
    await chart.getByRole('button', { name: 'Save as playlist' }).click();
    await expect(app.dialog.getByLabel('Name')).toHaveValue('Music from Egypt');
    // New songs of a country are only found when this chart is open
    await expect(app.dialog.getByRole('checkbox', { name: /Keep it up to date/ })).toHaveCount(0);
    await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
    await expect(app.toast).toContainText('Created "Music from Egypt"');
    expect(app.spotify.names('Music from Egypt')).toEqual(['Nour El Ain']);
    await page.locator('.chip', { hasText: 'Egypt' }).click();
    await expect(app.count).toHaveText('7');

    await app.explore('Popularity');
    await chart.getByRole('button', { name: /popularity of 80 to 100/ }).click();
    await expect(app.titles).toHaveText(['Yellow', 'Hello']);
    await expect(chart.getByRole('button', { name: /popularity of 80 to 100/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.chip')).toHaveText('Popularity 80 to 100');
    await chart.getByRole('button', { name: 'Clear filters' }).click();
    await expect(app.count).toHaveText('7');

    await app.explore('Calendar');
    await chart.getByRole('button', { name: /^2 songs added on/ }).click();
    await expect(app.titles).toHaveText(['Kifak Inta', 'Ah W Noss']);
    // A day is only part of the period it was chosen in
    await page.getByRole('group', { name: 'Period' }).getByRole('button', { name: 'Last year' }).click();
    await expect(page.locator('.chip')).toHaveCount(0);
    // What was asked once is remembered
    await page.reload();
    await app.settled();
    await app.go('Insights');
    await app.explore('Country');
    await expect(chart.getByRole('button', { name: 'Lebanon' })).toBeVisible();
    expect(asked()).toBe(1);
});

test('Insights: a long chart and many months open in full, and a row of pictures scrolls with its buttons', async ({ app, page }) => {
    const release = (year) => ({ album: { id: `a${year}`, name: 'Album', release_date: `${year}-01-01`, images: [] } });
    const month = (i) => new Date(Date.UTC(2024, i, 15)).toISOString();
    // One song from each of 12 decades, added in 14 different months, and so many others that each is a small part
    const oldies = Array.from({ length: 12 }, (_, i) => song(`Oldie ${i}`, `Singer ${i}`, { ...release(1900 + i * 10), added: month(i) }));
    await app.start(library({
        liked: [...oldies, song('Thirteenth', 'Adele', { added: month(12) }), ...songs(150, 'Song', 'Adele', { added: month(13) })],
        playlists: {}
    }));
    await app.go('Insights');
    await app.explore('Decade');
    const decades = page.getByRole('region', { name: 'Decades' });
    const bars = decades.locator('.bars').getByRole('button');
    await expect(bars).toHaveCount(10);
    await decades.getByRole('button', { name: 'Show all 12' }).click();
    await expect(bars).toHaveCount(12);
    await expect(bars.filter({ hasText: '1900s' })).toContainText('under 1%');
    await bars.filter({ hasText: '1900s' }).click();
    await expect(app.titles).toHaveText(['Oldie 0']);
    await decades.getByRole('button', { name: 'Show fewer' }).click();
    // The chosen one stays
    await expect(bars.filter({ hasText: '1900s' })).toHaveAttribute('aria-pressed', 'true');

    const recaps = page.getByRole('region', { name: 'Monthly recaps' });
    await expect(recaps.getByRole('listitem')).toHaveCount(12);
    await recaps.getByRole('button', { name: 'Show all 14 months' }).click();
    await expect(recaps.getByRole('listitem')).toHaveCount(14);
    const position = () => recaps.getByRole('list', { name: 'Months' }).evaluate(list => list.scrollLeft);
    expect(await position()).toBe(0);
    await recaps.getByRole('button', { name: 'Further in Months' }).click();
    await expect.poll(position).toBeGreaterThan(100);
    await recaps.getByRole('button', { name: 'Back in Months' }).click();
    await expect.poll(position).toBe(0);
    await recaps.getByRole('button', { name: 'Show fewer' }).click();
    await expect(recaps.getByRole('listitem')).toHaveCount(12);
});

test('Insights: a period is compared with the one before it', async ({ app, page }) => {
    const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const added = (count, days) => songs(count, `Added ${days} days ago`, 'Adele', { added: daysAgo(days) });
    // 2 in the last month, 2 in the one before, and 5 in the two before those
    await app.start(library({ liked: [...added(2, 5), ...added(2, 40), ...added(5, 100)], playlists: {} }));
    await app.go('Insights');
    const fact = page.locator('.facts.big .fact').filter({ hasText: 'Songs added' });
    const choose = (period) => page.getByRole('group', { name: 'Period' }).getByRole('button', { name: period }).click();
    await choose('1 month');
    await expect(fact).toContainText('As many as in the period before');
    await choose('3 months');
    await expect(fact).toContainText('1 fewer than in the period before');
    await choose('6 months');
    await expect(fact).toContainText('9 more than in the period before');
});

test('Insights: says when Spotify does not share how popular songs are', async ({ app, page }) => {
    await app.start(library({ liked: [song('Quiet', 'Adele', { popularity: undefined })], playlists: {} }));
    await app.go('Insights');
    await app.explore('Popularity');
    await expect(page.getByText('Spotify did not share how popular these songs are.')).toBeVisible();
    await expect(page.locator('.fact').filter({ hasText: 'of 100' })).toHaveCount(0);
});

test('Insights: when Wikidata does not answer, the countries can be loaded again', async ({ app, page }) => {
    const spotify = library();
    spotify.intercept = (method, path) => (path === '/wikidata' ? [500, {}] : null);
    await app.start(spotify);
    await app.go('Insights');
    await app.explore('Country');
    const countries = page.getByRole('region', { name: 'Countries' });
    await expect(countries).toContainText('The countries of 6 artists could not be loaded.');
    spotify.intercept = () => null;
    await countries.getByRole('button', { name: 'Load countries again' }).click();
    await expect(countries.getByRole('button', { name: 'Egypt' })).toBeVisible();
    await expect(countries).not.toContainText('could not be loaded');
});

test('Insights: from all years to one day, and back', async ({ app, page }) => {
    await app.start(library());
    await app.go('Insights');
    await app.explore('Over time');
    const chart = page.getByRole('region', { name: 'Explore your songs' });
    await chart.getByRole('button', { name: /added in 2021/ }).click();
    await expect(app.titles).toHaveText(['Nour El Ain', 'Yellow']);
    await chart.getByRole('button', { name: /added in May 2021/ }).click();
    await expect(page.getByText('Songs you added in May 2021.')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'When songs were added' })).toHaveValue('2021-05');
    await chart.getByRole('button', { name: /added on May 1, 2021/ }).click();
    await expect(page.locator('.chip')).toHaveText('May 1, 2021');
    await expect(app.titles).toHaveText(['Nour El Ain']);
    await chart.getByRole('button', { name: 'All of 2021' }).click();
    await expect(app.count).toHaveText('2');
    await app.explore('Calendar');
    await chart.getByRole('button', { name: 'All years' }).click();
    await expect(app.count).toHaveText('7');
});

test('Insights: the calendar works with the arrow keys', async ({ app, page }) => {
    const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    await app.start(library({ liked: [song('Early', 'Adele', { added: daysAgo(40) }), song('Late', 'Adele', { added: daysAgo(9) })], playlists: {} }));
    await app.go('Insights');
    await app.explore('Calendar');
    const days = page.getByRole('group', { name: 'Days' }).getByRole('button');
    await expect(days).toHaveCount(2);
    await days.last().focus();
    await page.keyboard.press('ArrowRight');
    await expect(days.last()).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(days.first()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(app.titles).toHaveText(['Early']);
    await expect(days.first()).toHaveAttribute('aria-pressed', 'true');
});

test('Insights: the songs played last, and a song from a picture', async ({ app, page }) => {
    const spotify = library();
    spotify.intercept = (method, path) => (path === '/me/player/recently-played'
        ? [200, { items: [{ track: LEVITATING, played_at: new Date(Date.now() - 3 * 3600000 - 60000).toISOString() }] }]
        : null);
    await app.start(spotify);
    await app.go('Insights');
    const last = page.getByRole('region', { name: 'Last played' });
    await expect(last.getByRole('listitem')).toHaveText('LevitatingDua Lipa3 hours ago');
    const played = page.getByRole('list', { name: 'Your top songs' });
    await played.getByRole('button', { name: 'Play Hello' }).click();
    await expect(page.getByTitle(/^Spotify preview/)).toHaveAttribute('src', new RegExp(HELLO.id));
    await expect(played.getByRole('button', { name: 'Stop Hello' })).toBeVisible();
    await last.getByRole('button', { name: 'See all' }).click();
    await expect(app.heading).toContainText('Recently played');

    // Without permission the rest of the page is still there
    spotify.intercept = (method, path) => (path === '/me/player/recently-played' ? [403, { error: { status: 403 } }] : null);
    await app.go('Insights');
    await expect(played).toBeVisible();
    await expect(last).toHaveCount(0);
});

test('Insights: a month can be opened, and saved as a playlist', async ({ app, page }) => {
    await app.start(library());
    await app.go('Insights');
    const recaps = page.getByRole('region', { name: 'Monthly recaps' });
    // This month, and March 2022, May 2021, March 2021 and March 2020
    await expect(recaps.getByRole('listitem')).toHaveCount(5);
    const may = recaps.getByRole('listitem').filter({ hasText: 'May 2021' });
    await expect(may).toContainText('1 song, 3 min');
    await expect(may).toContainText('Amr Diab');
    await may.getByRole('button', { name: 'Save May 2021 as a playlist' }).click();
    await expect(app.dialog.getByLabel('Name')).toHaveValue('May 2021');
    await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
    await expect(app.toast).toContainText('Created "May 2021"');
    expect(app.spotify.names('May 2021')).toEqual(['Nour El Ain']);
    await recaps.getByRole('button', { name: 'Open March 2021' }).click();
    await expect(app.titles).toHaveText(['Yellow']);
    await expect(app.heading).toBeInViewport();
});

test('Playing a song opens the player, and stops', async ({ app }) => {
    await app.start(library());
    await app.go('All songs');
    const player = app.page.getByTitle(/^Spotify preview/);
    await app.button('Play Hello').click();
    await expect(player).toHaveAttribute('src', new RegExp(HELLO.id));
    await app.button('Play Yellow').click();
    await expect(player).toHaveAttribute('src', new RegExp(YELLOW.id));
    await app.button('Stop Yellow').click();
    await expect(player).toHaveCount(0);
    await expect(app.selectionBar).toHaveCount(0);
});

test('Ticks stay while searching and sorting, and go when the tool changes', async ({ app }) => {
    await app.start(library());
    await app.go('All songs');
    await app.tick('Yellow', 'Hello');
    await app.page.getByLabel('Search songs').fill('hello');
    await expect(app.page.getByTestId('selected')).toHaveText('1 of 1 selected');
    await app.page.getByLabel('Search songs').fill('');
    await expect(app.page.getByTestId('selected')).toHaveText('2 of 7 selected');
    await app.button('Select all').click();
    await expect(app.page.getByTestId('selected')).toHaveText('7 of 7 selected');
    await app.button('7 selected, clear').click();
    await expect(app.selectionBar).toHaveCount(0);
    await app.tick('Yellow');
    await app.go('Arabic songs');
    await expect(app.selectionBar).toHaveCount(0);
});

test('Every song opens in Spotify, except a local file', async ({ app, page }) => {
    const local = song('My recording', 'Me', { id: null, uri: 'spotify:local:me::my+recording:120', is_local: true });
    await app.start(library({ liked: [YELLOW], playlists: { Mix: [YELLOW, YELLOW, local] } }));
    await app.go('All songs');
    const popup = page.waitForEvent('popup');
    await page.getByRole('link', { name: 'Open Yellow in Spotify' }).click();
    await expect(await popup).toHaveURL(`https://open.spotify.com/track/${YELLOW.id}`);
    // The song is not selected
    await expect(app.selectionBar).toHaveCount(0);
    await expect(app.row('My recording').getByRole('link')).toHaveCount(0);
    await app.go('Duplicates');
    await expect(page.getByRole('link', { name: 'Open Yellow in Spotify' })).toHaveCount(2);
});

test('A library of thousands of songs loads, and shows its list in parts', async ({ app }) => {
    await app.start(library({
        liked: songs(1500, 'Liked', 'Coldplay'),
        playlists: { Big: songs(2400, 'Big', 'Fairuz'), Small: songs(20, 'Small', 'Adele') }
    }));
    await app.go('All songs');
    await expect(app.count).toHaveText('3,920');
    await expect(app.titles).toHaveCount(120);
    await app.button('Show 250 more').click();
    await expect(app.titles).toHaveCount(370);
    await app.go('Arabic songs');
    await expect(app.count).toHaveText('2,400');
    await app.button('Select all').click();
    await expect(app.page.getByTestId('selected')).toHaveText('2,400 of 2,400 selected');
});

test('Compare notices that a chosen playlist is gone', async ({ app }) => {
    const spotify = library({ liked: [], playlists: { One: [HELLO], Two: [NOUR], Three: [YELLOW] } });
    await app.start(spotify);
    await app.go('Compare');
    await app.choose('Second playlist', 'Three (1)');
    await expect(app.page.getByTestId('compare-status')).toHaveText('1 song from the first playlist, not in the second.');
    spotify.playlists = spotify.playlists.filter(p => p.name !== 'One');
    await app.go('Home');
    await app.button('Refresh').click();
    await app.settled();
    await app.go('Compare');
    // The other one stays
    await expect(app.page.getByLabel('First playlist')).toHaveValue(spotify.playlist('Two').id);
    await expect(app.page.getByLabel('Second playlist')).toHaveValue(spotify.playlist('Three').id);
    await expect(app.page.getByTestId('compare-status')).toHaveText('1 song from the first playlist, not in the second.');
});

test('Corrections made in another tab are kept', async ({ app, page }) => {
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
