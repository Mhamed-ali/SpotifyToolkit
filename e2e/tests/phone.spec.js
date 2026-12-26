import { SKINS } from '../../client/src/config/skins.js';
import { expect, inSkin, test } from '../support/app.js';
import { song, songs } from '../support/fakeSpotify.js';
import { NOSS, YELLOW, library } from '../support/library.js';

const TOOLS = ['Home', 'All songs', 'Arabic songs', 'Duplicates', 'Unsorted', 'Smart playlists', 'Compare', 'Top songs', 'Insights'];

const tab = (app, name) => app.page.getByRole('navigation', { name: 'Main tools' }).getByRole('button', { name });

test('The tabs and the menu open every tool', async ({ app, page }) => {
    await app.start(library());
    await tab(app, 'Arabic').click();
    await expect(app.heading).toHaveText('Arabic songs3');
    await tab(app, 'Duplicates').click();
    await expect(app.heading).toHaveText('Duplicates1 extra copy');
    const menu = page.getByRole('complementary', { name: 'Menu' });
    await expect(menu).toBeHidden();
    await app.openMenu();
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await app.openMenu();
    await app.button('Close the menu').click();
    await expect(menu).toBeHidden();
    await app.go('Unsorted');
    await expect(menu).toBeHidden();
    await expect(app.titles).toHaveText(['Kifak Inta']);
});

test('The button under the title names the playlist, and opens the menu at the playlists to choose another', async ({ app, page }) => {
    // Too small for the tools and the playlists together
    await page.setViewportSize({ width: 390, height: 560 });
    await app.start(library());
    const firstTool = page.getByRole('navigation', { name: 'Tools', exact: true }).getByRole('button', { name: 'Home' });
    for (const tool of ['All songs', 'Arabic songs', 'Duplicates', 'Insights']) {
        await app.go(tool);
        await app.button('Playlist: Everything', { exact: true }).click();
        await expect(app.playlistRow('Party')).toBeInViewport({ ratio: 1 });
        await expect(firstTool).not.toBeInViewport();
        await page.keyboard.press('Escape');
        await app.openMenu();
        await expect(firstTool).toBeInViewport({ ratio: 1 });
        await page.keyboard.press('Escape');
    }
    await app.go('Arabic songs');
    await app.button('Playlist: Everything', { exact: true }).click();
    await app.playlistRow('Party').click();
    await expect(app.titles).toHaveText(['Ah W Noss']);
    await expect(app.button('Playlist: Party', { exact: true })).toBeVisible();
});

test('Shuffle a playlist and save it with taps', async ({ app }) => {
    const mix = songs(20, 'Song', 'Adele');
    await app.start(library({ playlists: { Mix: mix } }));
    await app.choosePlaylist('Mix');
    await app.openFilter();
    await app.button('Shuffle', { exact: true }).click();
    const shown = await app.titles.allTextContents();
    await app.button('Save this order').click();
    await expect(app.toast).toContainText('Saved the new order of "Mix" on Spotify.');
    expect(app.spotify.names('Mix')).toEqual(shown);
    await app.undo();
    expect(app.spotify.names('Mix')).toEqual(mix.map(s => s.name));
});

test('Move and undo with taps', async ({ app }) => {
    await app.start(library());
    await app.choosePlaylist('Mix');
    await app.tick('Nour El Ain');
    await app.withSelection('Move');
    await app.choose('Playlist', 'Party (2)');
    await app.dialog.getByRole('button', { name: 'Move 1 song' }).click();
    await expect(app.toast).toContainText('Moved 1 song to "Party".');
    expect(app.spotify.names('Party')).toEqual(['Hello', 'Ah W Noss', 'Nour El Ain']);
    await app.undo();
    expect(app.spotify.names('Mix')).toEqual(['Nour El Ain', 'Yellow', 'Clocks', 'Yellow']);
});

test('A smart playlist, made and updated with taps', async ({ app }) => {
    await app.start(library());
    await tab(app, 'Arabic').click();
    await app.button('Save all').click();
    await app.dialog.getByRole('checkbox', { name: /Keep it up to date/ }).check();
    await app.dialog.getByRole('button', { name: 'Create playlist' }).click();
    await expect(app.toast).toContainText('Created "My Arabic songs"');
    await app.go('Smart playlists');
    await expect(app.page.getByRole('listitem', { name: 'My Arabic songs' })).toContainText('Up to date');
});

test('A tap on a chart goes to its songs', async ({ app, page }) => {
    await app.start(library({ liked: songs(60, 'Song', 'Adele') }));
    await tab(app, 'Insights').click();
    await page.getByRole('region', { name: 'Artists' }).getByRole('button', { name: 'Coldplay' }).click();
    await expect(app.titles).toHaveText(['Yellow', 'Clocks']);
    await expect(app.titles.first()).toBeInViewport();
});

test('Numbers explain themselves with a tap', async ({ app, page }) => {
    await app.start(library());
    await tab(app, 'Insights').click();
    for (const label of ['Popularity', 'Playing time']) {
        await app.button(`What does ${label} mean?`).tap();
        const help = page.locator('.fact').filter({ hasText: label }).getByRole('tooltip');
        await expect(help).toBeVisible();
        const box = await help.boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(390);
    }
});

test('The last song can be reached above the bars at the bottom', async ({ app, page }) => {
    await app.start(library({ liked: songs(30, 'Song', 'Adele') }));
    await app.go('All songs');
    await app.tick('Song 1');
    await app.button('Play Song 1', { exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const last = await app.titles.last().boundingBox();
    const player = await page.locator('.player').boundingBox();
    const bar = await app.selectionBar.boundingBox();
    expect(last.y + last.height).toBeLessThan(player.y);
    expect(player.y + player.height).toBeLessThanOrEqual(bar.y);
    expect(bar.y + bar.height).toBeLessThanOrEqual((await tab(app, 'Home').boundingBox()).y);
});

test('Back closes the menu, and leads from tool to tool', async ({ app, page }) => {
    await app.start(library());
    await tab(app, 'Arabic').click();
    await expect(app.heading).toContainText('Arabic songs');
    await app.openMenu();
    const menu = page.getByRole('complementary', { name: 'Menu' });
    await expect(menu).toBeVisible();
    await page.goBack();
    await expect(menu).toBeHidden();
    await expect(app.heading).toContainText('Arabic songs');

    // A tool from the menu is one step, and so is a dialog
    await app.go('Compare');
    await app.openThemes();
    await page.goBack();
    await expect(app.dialog).toHaveCount(0);
    await expect(app.heading).toContainText('Compare');
    await app.openMenu();
    await app.button('Close the menu').click();
    await page.goBack();
    await expect(app.heading).toContainText('Arabic songs');
    await page.goBack();
    await expect(app.heading).toHaveText('Your library');
});

test('Several playlists are chosen first and then shown with one button', async ({ app, page }) => {
    await app.start(library());
    await app.go('All songs');
    await app.openMenu();
    await app.button('Choose several playlists').click();
    await expect(page.getByText('Tick playlists to see them together.')).toBeVisible();
    await expect(app.button('Show everything')).toBeVisible();
    await app.playlistRow('Mix').click();
    await app.playlistRow('Party').click();
    await app.button('Show 2 playlists').click();
    await expect(app.heading).toHaveText('Mix + Party5');

    // Closing the menu forgets half a choice, and the next one is a single playlist again
    await app.openMenu();
    await app.button('Choose several playlists').click();
    await app.playlistRow('Top hits').click();
    await app.button('Close the menu').click();
    await expect(app.heading).toHaveText('Mix + Party5');
    await app.choosePlaylist('Party');
    await expect(app.heading).toHaveText('Party2');
});

test('A tap on the number of playlists shows their names, and does not select the song', async ({ app, page }) => {
    await app.start(library());
    await app.go('All songs');
    const names = app.row('Yellow').getByRole('tooltip');
    await page.getByText('+2', { exact: true }).tap();
    await expect(names).toBeVisible();
    await expect(names).toContainText('Mix');
    await expect(app.selectionBar).toHaveCount(0);
    await page.getByText('+2', { exact: true }).tap();
    await expect(names).toBeHidden();
    await expect(app.selectionBar).toHaveCount(0);
});

test('The date, the order and Excel wait behind one button, so that the songs are high on the page', async ({ app, page }) => {
    await page.setViewportSize({ width: 412, height: 738 });
    await app.start(library());
    const limits = { 'All songs': 260, 'Arabic songs': 320, 'Duplicates': 420, 'Unsorted': 210, 'Compare': 500, 'Top songs': 440 };
    for (const [tool, limit] of Object.entries(limits)) {
        await app.go(tool);
        const { y } = await page.locator('.song').first().boundingBox();
        expect(y, tool).toBeLessThan(limit);
    }
    await app.go('All songs');
    await expect(page.getByLabel('Sort songs')).toHaveCount(0);
    await app.openFilter();
    await app.choose('When songs were added', 'Added this year');
    await app.choose('Sort songs', 'Sort: Title');
    await expect(app.titles).toHaveText(['Ah W Noss', 'Kifak Inta']);
    // What is behind the button shows when it is closed
    await app.button('Filter (2)').click();
    await expect(page.getByLabel('Sort songs')).toHaveCount(0);
    await app.button('Filter (2)').click();
    await app.button('Excel').click();
    await expect(app.dialog).toContainText('Export 2 songs to Excel');
});

test('Insights has a button for each part of its long page', async ({ app, page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await app.start(library({ liked: songs(40, 'Song', 'Adele') }));
    await tab(app, 'Insights').click();
    const parts = page.getByRole('navigation', { name: 'On this page' });
    for (const [part, title] of [['Charts', 'Explore your songs'], ['Most played', /^What you play most/], ['Recaps', 'Monthly recaps']]) {
        await parts.getByRole('button', { name: part }).click();
        await expect(page.getByRole('heading', { name: title })).toBeInViewport();
        await page.evaluate(() => window.scrollTo(0, 0));
    }
    await parts.getByRole('button', { name: 'Songs' }).click();
    await expect(app.titles.first()).toBeInViewport();
});

test('A long title in Last played does not push the page out of the window', async ({ app, page }) => {
    await app.start(library({ recent: [song('Bohemian Rhapsody - Remastered 2011 '.repeat(4), 'Queen')] }));
    await tab(app, 'Insights').click();
    await expect(page.getByRole('region', { name: 'Last played' })).toBeVisible();
    await app.expectGoodLayout('Insights');
});

test('Duplicates says what to do with the ticked copies', async ({ app, page }) => {
    await app.start(library());
    await tab(app, 'Duplicates').click();
    await expect(page.getByText('The extra copies are ticked for you. Check them, then choose Remove.')).toBeVisible();
    await app.withSelection('Remove');
    await app.dialog.getByRole('button', { name: /^Remove \d/ }).click();
    await expect(app.count).toHaveText('0 extra copies');
    await expect(page.getByText('The extra copies are ticked for you.')).toBeHidden();
});

test('All settings are in view after one tap', async ({ app, page }) => {
    await app.start(library());
    await app.openSettings();
    for (const name of ['Open a playlist link', 'Backups', 'Theme', 'Log out']) {
        await expect(app.button(name, { exact: true })).toBeInViewport({ ratio: 1 });
    }
    // The first Escape closes the settings, the second the menu
    const menu = page.getByRole('complementary', { name: 'Menu' });
    await page.keyboard.press('Escape');
    await expect(app.button('Backups')).toHaveCount(0);
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
});

for (const [width, height] of [[915, 412], [844, 390], [667, 375]]) {
    test(`A phone on its side, ${width} by ${height}, has the phone layout and room for songs`, async ({ app, page }) => {
        await page.setViewportSize({ width, height });
        await app.start(library());
        for (const tool of TOOLS) {
            await app.go(tool);
            await app.expectGoodLayout(tool);
        }
        await app.go('All songs');
        await expect(page.getByRole('navigation', { name: 'Main tools' })).toBeVisible();
        const first = await page.locator('.song').first().boundingBox();
        const tabs = await page.getByRole('navigation', { name: 'Main tools' }).boundingBox();
        expect(first.y + first.height).toBeLessThanOrEqual(tabs.y);
    });
}

test('Fields have letters of at least 16 px, because an iPhone zooms in on smaller ones', async ({ app, page }) => {
    const small = () => page.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox], [type=radio], [type=range], [type=file]), select, textarea')]
        .filter(el => el.checkVisibility({ visibilityProperty: true }) && parseFloat(getComputedStyle(el).fontSize) < 16)
        .map(el => el.outerHTML.slice(0, 120)));
    await app.setContactKey('key-1');
    await app.start(library());
    for (const tool of TOOLS) {
        await app.go(tool);
        if (await app.button('Filter', { exact: true }).isVisible()) await app.openFilter();
        if (tool === 'Duplicates') await page.getByText('How duplicates are found').click();
        expect(await small(), tool).toEqual([]);
    }
    await app.go('All songs');
    await app.button('Save all').click();
    await expect(app.dialog.getByLabel('Name')).toBeVisible();
    expect(await small(), 'the save dialog').toEqual([]);
    await page.keyboard.press('Escape');
    await app.openSettings();
    expect(await small(), 'the menu').toEqual([]);
    await app.button('Log out').click();
    await expect(page.getByLabel('Message')).toBeVisible();
    expect(await small(), 'the login page and the contact form').toEqual([]);
});

const LOOKS = [
    ['classic', 'light', 390],
    ['classic', 'dark', 390],
    ...SKINS.flatMap(({ id }) => ['light', 'dark'].map(colorScheme => [id, colorScheme, 330]))
];

for (const [skin, colorScheme, width] of LOOKS) {
    test(`Every tool fits and is readable in ${skin}, ${colorScheme} on a phone ${width} wide`, async ({ app, page }) => {
        await page.emulateMedia({ colorScheme });
        await page.setViewportSize({ width, height: 700 });
        await app.start(library({
            playlists: {
                Mix: [YELLOW, YELLOW, NOSS],
                'A playlist with a name that is far too long for the menu of the app and for its title': [YELLOW, YELLOW]
            }
        }), inSkin(skin));
        for (const tool of TOOLS) {
            await app.go(tool);
            await app.expectGoodLayout(tool);
        }
        await app.openMenu();
        await app.expectGoodLayout('the menu');
        await app.button('Choose several playlists').click();
        await app.playlistRow('Mix').click();
        await app.expectGoodLayout('a choice of several playlists');
        await page.keyboard.press('Escape');
        await app.choosePlaylist(/^A playlist with a name/);
        await app.expectGoodLayout('a long title');
        await app.tick('Yellow');
        await app.withSelection('Move');
        await app.expectGoodLayout('the move dialog');
        await page.keyboard.press('Escape');
        await app.openThemes();
        await app.expectGoodLayout('the themes');
    });

    test(`The pages before the login fit and are readable in ${skin}, ${colorScheme} on a phone ${width} wide`, async ({ app, page }) => {
        await page.emulateMedia({ colorScheme });
        await page.setViewportSize({ width, height: 700 });
        await app.setContactKey('key-1');
        await app.open(Object.assign(library(), { isLoggedIn: false }), inSkin(skin));
        await page.getByText('What do you store?').click();
        await app.expectGoodLayout('the login page');
        await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy policy' }).click();
        await expect(app.heading).toHaveText('Privacy policy');
        await app.expectGoodLayout('the privacy policy');
    });

    test(`Every chart in Insights fits and is readable in ${skin}, ${colorScheme} on a phone ${width} wide`, async ({ app, page }) => {
        await page.emulateMedia({ colorScheme });
        await page.setViewportSize({ width, height: 700 });
        await app.start(library(), inSkin(skin));
        await app.expectGoodCharts();
    });

    test(`Options, rankings and a shuffled playlist are readable in ${skin}, ${colorScheme} on a phone ${width} wide`, async ({ app, page }) => {
        await page.emulateMedia({ colorScheme });
        await page.setViewportSize({ width, height: 700 });
        await app.start(library(), inSkin(skin));
        await app.go('Duplicates');
        await app.openFilter();
        await page.getByText('How duplicates are found').click();
        // The longest text a heading can have
        await app.boxesToKeep.first().click();
        await app.playlistHeading('Mix').click();
        await app.expectGoodLayout('the options for duplicates, and a closed playlist');
        await app.withSelection('Remove');
        await app.expectGoodLayout('the question to keep one copy');
        await page.keyboard.press('Escape');
        await app.go('Top songs');
        for (const view of ['Artists', 'Genres']) {
            await app.button(view, { exact: true }).click();
            await app.expectGoodLayout(`top ${view}`);
        }
        await app.choosePlaylist('Mix');
        await app.openFilter();
        await app.button('Shuffle', { exact: true }).click();
        await app.expectGoodLayout('a shuffled playlist');
    });
}

for (const { id: skin } of SKINS) {
    test(`Everything that can be tapped is big enough for a finger in ${skin}`, async ({ app, page }) => {
        await app.start(library(), inSkin(skin));
        const small = () => page.evaluate(() => [...document.querySelectorAll('button, select, input, textarea, summary, .song-group-head label, .song-link, .site-footer a, .back')]
            .filter(el => el.checkVisibility({ visibilityProperty: true }))
            // A tick box is as big as its row or label
            .filter(el => !(el.matches('input') && el.closest('.song, label')))
            .map(el => ({ name: el.getAttribute('aria-label') ?? el.textContent.trim(), box: el.getBoundingClientRect() }))
            // A button on its way out of the window measures 39.99998
            .filter(({ box }) => box.height < 39.9 || box.width < 39.9)
            .map(({ name, box }) => `${name}: ${Math.round(box.width)}x${Math.round(box.height)}`));
        for (const tool of TOOLS) {
            await app.go(tool);
            if (await app.button('Filter', { exact: true }).isVisible()) await app.openFilter();
            if (tool === 'Duplicates') await page.getByText('How duplicates are found').click();
            expect(await small(), tool).toEqual([]);
            if (tool !== 'Top songs') continue;
            await app.button('Artists', { exact: true }).click();
            expect(await small(), 'Top artists').toEqual([]);
        }
        await app.go('Home');
        await page.locator('footer').getByRole('link', { name: 'Questions' }).click();
        await expect(app.heading).toHaveText('Questions');
        expect(await small(), 'the questions').toEqual([]);
        await app.expectGoodLayout('the questions');
        await page.getByRole('link', { name: 'Back to your library' }).click();
        await app.openSettings();
        expect(await small(), 'the menu').toEqual([]);
        await app.button('Theme', { exact: true }).click();
        expect(await small(), 'the themes').toEqual([]);
        await page.keyboard.press('Escape');
        await app.openSettings();
        await app.button('Log out').click();
        await expect(app.button('Continue with Spotify')).toBeVisible();
        expect(await small(), 'the login page').toEqual([]);
        await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy policy' }).click();
        await expect(app.heading).toHaveText('Privacy policy');
        expect(await small(), 'the privacy policy').toEqual([]);
    });
}

test('A message before the login can be seen', async ({ app }) => {
    const spotify = Object.assign(library(), { isLoggedIn: false });
    await app.open(spotify, { path: '/?error=access_denied' });
    await expect(app.toast).toBeVisible();
    await expect(app.toast).toBeInViewport({ ratio: 1 });
});
