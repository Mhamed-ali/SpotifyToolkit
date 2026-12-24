import { expect, test } from '../support/app.js';
import { song } from '../support/fakeSpotify.js';
import { NOSS, YELLOW, library } from '../support/library.js';

const TOOLS = ['Home', 'All songs', 'Arabic songs', 'Duplicates', 'Unsorted', 'Smart playlists', 'Compare', 'Top songs', 'Insights'];

/** Names that are hard to fit: very long, without spaces, and in Arabic. */
const awkward = () => library({
    liked: [YELLOW, song('حبيبي يا نور العين', 'عمرو دياب'), song('Supercalifragilisticexpialidocious'.repeat(4), 'An Artist With A Long Name That Goes On And On')],
    playlists: {
        'Mix': [YELLOW, YELLOW, NOSS],
        'أغاني قديمة جدا من أيام زمان': [NOSS],
        'A playlist with a name that is far too long for the menu of the app and for its title': [YELLOW]
    }
});

const look = (page) => page.evaluate(() => document.documentElement.dataset.theme);

test('The look follows the device until the user chooses one', async ({ app, page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await app.start(library());
    expect(await look(page)).toBe('dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect.poll(() => look(page)).toBe('light');

    await app.openSettings();
    await app.button('Dark', { exact: true }).click();
    expect(await look(page)).toBe('dark');
    // The right look is there before any of the app has loaded
    await page.route('**/assets/*.js', route => route.abort());
    await page.reload();
    expect(await look(page)).toBe('dark');
    await page.unroute('**/assets/*.js');
    await page.reload();
    await app.settled();
    expect(await look(page)).toBe('dark');
    await app.openSettings();
    await app.button('Same as this device').click();
    expect(await look(page)).toBe('light');
});

for (const colorScheme of ['light', 'dark']) {
    test(`Every tool fits and is readable in ${colorScheme}`, async ({ app, page }) => {
        await page.emulateMedia({ colorScheme });
        await app.start(awkward());
        for (const tool of TOOLS) {
            await app.go(tool);
            await app.expectGoodLayout(tool);
        }
        await app.choosePlaylist(/^A playlist with a name/);
        await app.expectGoodLayout('a long title');
    });

    test(`Options, rankings and a shuffled playlist are readable in ${colorScheme}`, async ({ app, page }) => {
        await page.emulateMedia({ colorScheme });
        await app.start(awkward());
        await app.go('Duplicates');
        await page.getByText('How duplicates are found').click();
        await app.expectGoodLayout('the options for duplicates');
        await app.go('Top songs');
        for (const view of ['Artists', 'Genres']) {
            await app.button(view, { exact: true }).click();
            await app.expectGoodLayout(`top ${view}`);
        }
        await app.choosePlaylist('Mix');
        await app.button('Shuffle', { exact: true }).click();
        await app.expectGoodLayout('a shuffled playlist');
    });

    test(`Dialogs, messages and the login page are readable in ${colorScheme}`, async ({ app, page }) => {
        await page.emulateMedia({ colorScheme });
        await app.start(awkward());
        await app.go('All songs');
        await app.button('Excel').click();
        await app.expectGoodLayout('the Excel dialog');
        await page.keyboard.press('Escape');
        await app.tick('Yellow');
        await app.button('Play Yellow').click();
        await app.expectGoodLayout('the bar for ticked songs');
        await app.withSelection('Move');
        await app.expectGoodLayout('the move dialog');
        await page.keyboard.press('Escape');
        await app.withSelection('Remove');
        await app.expectGoodLayout('the remove dialog');
        await app.dialog.getByRole('checkbox', { name: /Liked Songs/ }).check();
        await app.dialog.getByRole('button', { name: /^Remove \d/ }).click();
        await expect(app.toast).toBeVisible();
        await app.expectGoodLayout('a message with Undo');
        await app.openSettings();
        await app.button('Backups').click();
        await app.expectGoodLayout('the backups');
        await page.keyboard.press('Escape');
        await app.button('Open a playlist link').click();
        await app.expectGoodLayout('the link dialog');
        await page.keyboard.press('Escape');
        await app.button('Log out').click();
        await expect(app.button('Continue with Spotify')).toBeVisible();
        await app.expectGoodLayout('the login page');
    });
}

test('Everything works with the keyboard', async ({ app, page }) => {
    await app.start(library());
    await app.go('All songs');
    await page.getByRole('checkbox', { name: 'Select Hello' }).focus();
    await page.keyboard.press('Space');
    await expect(app.selectionBar).toBeVisible();
    const save = app.selectionBar.getByRole('button', { name: 'Save' });
    await save.focus();
    await page.keyboard.press('Enter');
    await expect(app.dialog).toBeVisible();
    // Tab stays inside the dialog
    for (let i = 0; i < 12; i++) {
        await page.keyboard.press('Tab');
        expect(await page.evaluate(() => Boolean(document.activeElement.closest('[role=dialog]')))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(app.dialog).toHaveCount(0);
});

test('No part of the page is wider than a small window', async ({ app, page }) => {
    await app.start(awkward());
    for (const width of [1920, 1100, 900, 861]) {
        await page.setViewportSize({ width, height: 760 });
        for (const tool of ['Home', 'All songs', 'Insights', 'Compare']) {
            await app.go(tool);
            const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
            expect(extra, `${tool} at ${width}`).toBe(0);
        }
    }
});
