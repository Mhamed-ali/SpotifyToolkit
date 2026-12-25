import { expect, test } from '../support/app.js';
import { song, songs } from '../support/fakeSpotify.js';
import { HELLO, YELLOW, library } from '../support/library.js';

const LINK_ID = '37i9dQZF1DXcBWIGoYBM5M';
const tools = (page) => page.getByRole('navigation', { name: 'Tools', exact: true }).getByRole('button');
/** The part of the address that names the tool. */
const address = (page) => page.evaluate(() => window.location.hash);

/** Opens the app anew at an address, as a bookmark does. */
const openAt = async (page, hash) => {
    await page.evaluate(to => window.history.replaceState({}, '', to), hash);
    await page.reload();
};

/** Many playlists and songs, so that the menu and the page both scroll. */
const large = () => library({
    liked: songs(90, 'Song', 'Adele'),
    playlists: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`List ${i + 1}`, [song(`Only ${i + 1}`, 'Fairuz')]]))
});

test('Every tool has an address, for Back, Forward, a reload and a bookmark', async ({ app, page }) => {
    await app.start(library());
    await expect(page).toHaveTitle('Spotify Toolkit');
    await app.go('Duplicates');
    expect(await address(page)).toBe('#duplicates');
    await expect(page).toHaveTitle('Duplicates - Spotify Toolkit');
    await app.go('Top songs');
    await page.goBack();
    await expect(app.heading).toContainText('Duplicates');
    await page.goBack();
    await expect(app.heading).toHaveText('Your library');
    await page.goForward();
    await page.goForward();
    await expect(app.heading).toHaveText('Your top 2 songs');

    await page.reload();
    await expect(app.heading).toHaveText('Your top 2 songs');
    await openAt(page, '#insights');
    await expect(app.heading).toContainText('Insights');
    // An address that means nothing opens Home
    await openAt(page, '#nothing');
    await expect(app.heading).toHaveText('Your library');
});

test('The address keeps the chosen playlists, and the menu still counts the whole library', async ({ app, page }) => {
    await app.start(library());
    await app.choosePlaylist('Party');
    await app.go('Arabic songs');
    await expect(app.titles).toHaveText(['Ah W Noss']);
    await page.reload();
    await expect(app.heading).toHaveText('Arabic songs1');
    await expect(app.titles).toHaveText(['Ah W Noss']);
    await expect(app.playlistRow('Party')).toHaveAttribute('aria-pressed', 'true');
    await expect(tools(page).filter({ hasText: 'All songs' })).toHaveText('All songs7');
    await expect(tools(page).filter({ hasText: 'Unsorted' })).toHaveText('Unsorted1');

    await app.playlistRow('Mix').click();
    await expect(app.titles).toHaveText(['Nour El Ain']);
    await page.goBack();
    await expect(app.titles).toHaveText(['Ah W Noss']);
    // Playlists that are gone do not leave an empty page
    await openAt(page, '#songs/gone');
    await expect(app.heading).toHaveText('All songs7');
});

test('The address of a tool opens it after the login too', async ({ app, page }) => {
    const spotify = Object.assign(library(), { isLoggedIn: false });
    await app.open(spotify, { path: '/#compare' });
    await app.button('Continue with Spotify').click();
    await expect(page.getByText('Spotify login page')).toBeVisible();
    spotify.isLoggedIn = true;
    await page.goto('/?login=success');
    await expect(app.heading).toContainText('Compare');
    expect(await address(page)).toBe('#compare');
});

test('Back closes a dialog, and passes over one that was closed before', async ({ app, page }) => {
    await app.start(library());
    await app.go('All songs');
    await app.button('Excel').click();
    await expect(app.dialog).toBeVisible();
    await page.goBack();
    await expect(app.dialog).toHaveCount(0);
    await expect(app.heading).toHaveText('All songs7');

    await app.button('Excel').click();
    await app.button('Cancel').click();
    await app.button('Excel').click();
    await app.button('Cancel').click();
    await expect(app.dialog).toHaveCount(0);
    await page.goBack();
    await expect(app.heading).toHaveText('Your library');
});

test('The keyboard can skip the menu', async ({ app, page }) => {
    await app.start(library());
    await app.go('All songs');
    await page.reload();
    await app.settled();
    await page.keyboard.press('Tab');
    await expect(app.button('Skip to the songs')).toBeFocused();
    await expect(app.button('Skip to the songs')).toHaveCSS('opacity', '1');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Search songs')).toBeFocused();
    await app.go('Home');
    await app.button('Skip to the page').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(app.button('Excel')).toBeFocused();
});

test('The settings fit in a low window, and close on Escape or a click elsewhere', async ({ app, page }) => {
    await page.setViewportSize({ width: 1280, height: 585 });
    await app.start(large());
    const settings = page.getByRole('region', { name: 'Account and settings' });
    for (const close of [() => page.keyboard.press('Escape'), () => app.heading.click()]) {
        await app.openSettings();
        for (const name of ['Open a playlist link', 'Backups', 'Theme', 'Log out']) {
            await expect(settings.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
        }
        await close();
        await expect(settings.getByRole('button')).toHaveCount(1);
    }
    await app.openThemes();
    await expect(app.dialog).toBeVisible();
    await expect(settings.getByRole('button', { name: 'Backups' })).toHaveCount(0);
});

test('The tools can be folded for more playlists, and the browser remembers it', async ({ app, page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await app.start(large());
    const rows = () => page.locator('.playlist-rows').evaluate(list => {
        const { bottom } = list.getBoundingClientRect();
        return [...list.querySelectorAll('button')].filter(row => row.getBoundingClientRect().bottom <= bottom + 1).length;
    });
    const before = await rows();
    expect(before).toBeGreaterThanOrEqual(6);
    await app.button('Fold the tools, for more playlists').click();
    await expect(tools(page)).toHaveText(['Home']);
    expect(await rows()).toBeGreaterThanOrEqual(before + 7);
    await page.reload();
    await app.settled();
    await expect(tools(page)).toHaveText(['Home']);
    // The open tool shows the others, until one is chosen
    await tools(page).click();
    await expect(tools(page)).toHaveCount(9);
    await tools(page).filter({ hasText: 'Compare' }).click();
    await expect(app.heading).toContainText('Compare');
    await expect(tools(page)).toHaveText(['Compare']);
    await app.button('Show all tools').click();
    await expect(tools(page)).toHaveCount(9);
});

test('A window that is too low for the tools and the playlists starts with the tools folded', async ({ app, page }) => {
    await page.setViewportSize({ width: 1280, height: 585 });
    await app.start(large());
    await expect(tools(page)).toHaveText(['Home']);
    await expect(app.playlistRow('List 3 1')).toBeInViewport({ ratio: 1 });
});

test('Tools that do not use the chosen playlists do not show them as chosen', async ({ app, page }) => {
    await app.start(library());
    await app.choosePlaylist('Party');
    const chosen = page.getByRole('region', { name: 'Playlists', exact: true }).locator('.playlist-rows [aria-pressed=true]');
    const hint = page.getByText('Choose one to see its songs.');
    await expect(chosen).toHaveText(/^Party/);
    await expect(hint).toHaveCount(0);
    for (const tool of ['Home', 'Unsorted', 'Smart playlists', 'Compare', 'Top songs']) {
        await app.go(tool);
        await expect(chosen).toHaveCount(0);
        await expect(hint).toBeVisible();
    }
    // The choice from before is not part of the new one
    await app.button('Choose several playlists').click();
    await app.playlistRow('Mix').click();
    await expect(app.heading).toHaveText('Mix3');
    await app.playlistRow('Top hits').click();
    await expect(app.heading).toHaveText('Mix + Top hits4');
    await app.button('Done', { exact: true }).click();
    await app.playlistRow('Party').click();
    await expect(app.heading).toHaveText('Party2');
});

test('Shift and click selects all songs between two clicks', async ({ app, page }) => {
    await app.start(library({ liked: songs(12, 'Song', 'Adele'), playlists: {} }));
    await app.go('All songs');
    const selected = page.getByTestId('selected');
    const click = (title) => app.titles.getByText(title, { exact: true }).click({ modifiers: ['Shift'] });
    await app.tick('Song 3');
    await expect(page.getByText('Hold Shift and click another song')).toBeVisible();
    await click('Song 7');
    await expect(selected).toHaveText('5 of 12 selected');
    // Also upwards, and to unselect
    await click('Song 2');
    await expect(selected).toHaveText('6 of 12 selected');
    await app.tick('Song 2');
    await click('Song 4');
    await expect(selected).toHaveText('3 of 12 selected');
    expect(await page.evaluate(() => window.getSelection().toString())).toBe('');
    // Another tool starts without a first click
    await app.go('Unsorted');
    await click('Song 9');
    await expect(selected).toHaveText('1 of 12 selected');
});

test('Shift and click in Duplicates leaves out the copies to keep', async ({ app, page }) => {
    await app.start(library({ liked: [], playlists: { Mix: [YELLOW, YELLOW, HELLO, HELLO], Calm: [YELLOW, YELLOW] } }));
    await app.go('Duplicates');
    await app.button('Select none').click();
    const extra = page.getByRole('listitem').filter({ hasText: 'Extra copy' }).getByRole('checkbox');
    await extra.first().click();
    await extra.last().click({ modifiers: ['Shift'] });
    await expect(page.getByTestId('selected')).toHaveText('3 of 3 extra copies selected');
    await expect(app.boxesToKeep.first()).not.toBeChecked();
});

test('The search and "Select all" stay in view while the songs scroll', async ({ app, page }) => {
    await app.start(large());
    await app.go('All songs');
    await page.evaluate(() => window.scrollTo(0, 3000));
    for (const control of [page.getByLabel('Search songs'), page.getByLabel('Sort songs'), app.button('Select all')]) {
        await expect(control).toBeInViewport({ ratio: 1 });
    }
    // They have a background then, and do not cover what the keyboard is at
    await expect(page.locator('.toolbar')).toHaveClass(/is-stuck/);
    await page.getByRole('checkbox', { name: 'Select Song 20', exact: true }).focus();
    const bar = await page.locator('.toolbar').boundingBox();
    const box = await page.getByRole('checkbox', { name: 'Select Song 20', exact: true }).boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.locator('.toolbar')).not.toHaveClass(/is-stuck/);
});

test('A wide window is used: more songs beside each other, and none too close to its cover', async ({ app, page }) => {
    await app.start(large());
    await app.go('All songs');
    for (const [width, columns] of [[1000, 1], [1366, 2], [1920, 3], [2560, 4]]) {
        await page.setViewportSize({ width, height: 900 });
        const { places, gap, empty } = await page.evaluate(() => {
            const rows = [...document.querySelectorAll('.song')].slice(0, 8);
            const right = (el) => el.getBoundingClientRect().right;
            return {
                places: new Set(rows.map(row => Math.round(row.getBoundingClientRect().left))).size,
                gap: rows[0].querySelector('.song-title').getBoundingClientRect().left - right(rows[0].querySelector('.cover')),
                empty: 1 - document.querySelector('.page').offsetWidth / (window.innerWidth - 276)
            };
        });
        expect(places, `columns at ${width}`).toBe(columns);
        expect(gap, `beside the cover at ${width}`).toBeGreaterThanOrEqual(10);
        expect(empty, `empty at ${width}`).toBeLessThan(0.15);
    }
});

test('Insights fits when the song played last has a very long title', async ({ app, page }) => {
    const long = song('Bohemian Rhapsody - Remastered 2011 '.repeat(4), 'Queen');
    await app.start(library({ recent: [long] }));
    await app.go('Insights');
    const played = page.getByRole('region', { name: 'Last played' }).getByRole('listitem');
    for (const width of [1366, 1000]) {
        await page.setViewportSize({ width, height: 800 });
        await app.expectGoodLayout(`Insights at ${width}`);
        const isInside = await played.locator('time').evaluate(time => time.getBoundingClientRect().right <= time.closest('.panel').getBoundingClientRect().right);
        expect(isInside, `the time at ${width}`).toBe(true);
    }
});

test('A playlist opened from a link has an address, and Back leaves it', async ({ app, page }) => {
    const spotify = library();
    const hidden = spotify.playlists.pop();
    await app.start(spotify);
    spotify.playlists.push({ ...hidden, id: LINK_ID });
    await app.openSettings();
    await app.button('Open a playlist link').click();
    await app.dialog.getByRole('textbox').fill(`https://open.spotify.com/playlist/${LINK_ID}`);
    await app.dialog.getByRole('button', { name: 'Open playlist' }).click();
    await expect(app.heading).toHaveText('Top hits2');
    expect(await address(page)).toBe(`#songs/${LINK_ID}`);
    await page.goBack();
    await expect(app.heading).toHaveText('Your library');
});
