import { SKINS } from '../../client/src/config/skins.js';
import { expect, inSkin, test } from '../support/app.js';
import { songs } from '../support/fakeSpotify.js';
import { NOSS, YELLOW, library } from '../support/library.js';

const TOOLS = ['Home', 'All songs', 'Arabic songs', 'Duplicates', 'Unsorted', 'Smart playlists', 'Compare', 'Top songs', 'Insights'];

const tab = (app, name) => app.page.getByRole('navigation', { name: 'Main tools' }).getByRole('button', { name });

test('The tabs and the menu open every tool', async ({ app, page }) => {
    await app.start(library());
    await tab(app, 'Arabic').click();
    await expect(app.heading).toHaveText('Arabic songs3');
    await tab(app, 'Duplicates').click();
    await expect(app.heading).toHaveText('Duplicates2');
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
    await app.button('Save to playlist').click();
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

test('Fields have letters of at least 16 px, because an iPhone zooms in on smaller ones', async ({ app, page }) => {
    const small = () => page.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox], [type=radio], [type=range], [type=file]), select, textarea')]
        .filter(el => el.checkVisibility({ visibilityProperty: true }) && parseFloat(getComputedStyle(el).fontSize) < 16)
        .map(el => el.outerHTML.slice(0, 120)));
    await app.setContactKey('key-1');
    await app.start(library());
    for (const tool of TOOLS) {
        await app.go(tool);
        if (tool === 'Duplicates') await page.getByText('How duplicates are found').click();
        expect(await small(), tool).toEqual([]);
    }
    await app.go('All songs');
    await app.button('Save to playlist').click();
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
        await app.button('Support the project').click();
        await app.expectGoodLayout('the coming soon pop-up');
        await page.keyboard.press('Escape');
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
            .filter(({ box }) => box.height < 40 || box.width < 40)
            .map(({ name, box }) => `${name}: ${Math.round(box.width)}x${Math.round(box.height)}`));
        for (const tool of TOOLS) {
            await app.go(tool);
            if (tool === 'Duplicates') await page.getByText('How duplicates are found').click();
            expect(await small(), tool).toEqual([]);
            if (tool !== 'Top songs') continue;
            await app.button('Artists', { exact: true }).click();
            expect(await small(), 'Top artists').toEqual([]);
        }
        await app.go('Home');
        await page.locator('footer').getByRole('link', { name: 'Questions' }).click();
        await expect(app.heading).toHaveText('Questions and contact');
        expect(await small(), 'the questions').toEqual([]);
        await app.expectGoodLayout('the questions');
        await page.getByRole('link', { name: 'Back to your library' }).click();
        await app.openSettings();
        expect(await small(), 'the menu').toEqual([]);
        await app.button('Theme', { exact: true }).click();
        expect(await small(), 'the themes').toEqual([]);
        await page.keyboard.press('Escape');
        await app.openMenu();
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
