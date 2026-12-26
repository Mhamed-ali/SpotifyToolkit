import { SKINS } from '../../client/src/config/skins.js';
import { expect, inSkin, test } from '../support/app.js';
import { song } from '../support/fakeSpotify.js';
import { NOSS, YELLOW, library } from '../support/library.js';

const TOOLS = ['Home', 'All songs', 'Arabic songs', 'Duplicates', 'Unsorted', 'Smart playlists', 'Compare', 'Top songs', 'Insights'];

/** Names that are hard to fit: very long, without spaces, and in Arabic. */
const awkward = () => library({
    liked: [YELLOW, song('حبيبي يا نور العين', 'عمرو دياب'), song('Supercalifragilisticexpialidocious'.repeat(4), 'An Artist With A Long Name That Goes On And On')],
    playlists: {
        'Mix': [YELLOW, YELLOW, NOSS],
        'أغاني قديمة جدا من أيام زمان': [NOSS, NOSS],
        'A playlist with a name that is far too long for the menu of the app and for its title': [YELLOW, YELLOW]
    }
});

const look = (page) => page.evaluate(() => document.documentElement.dataset.theme);

test('The look is dark until the user chooses another, and can follow the device', async ({ app, page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await app.start(library());
    expect(await look(page)).toBe('dark');
    await app.openThemes();
    await app.button('Same as this device').click();
    expect(await look(page)).toBe('light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect.poll(() => look(page)).toBe('dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect.poll(() => look(page)).toBe('light');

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
    await app.openThemes();
    await app.button('Same as this device').click();
    expect(await look(page)).toBe('light');
});

test('A theme is applied at once, and is there before the app on the next visit', async ({ app, page }) => {
    const skin = () => page.evaluate(() => document.documentElement.dataset.skin);
    const barColor = () => page.evaluate(() => document.querySelector('meta[name="theme-color"]').content);
    await page.emulateMedia({ colorScheme: 'light' });
    await app.start(library());
    expect([await skin(), await look(page)]).toEqual(['gallery', 'dark']);
    await expect.poll(barColor).toBe('#000000');
    await app.openThemes();
    await expect(app.dialog.getByRole('radio')).toHaveCount(SKINS.length);
    await expect(app.dialog.getByRole('radio', { name: 'Gallery' })).toBeChecked();
    await app.button('Light', { exact: true }).click();
    await app.dialog.getByText('Film poster').click();
    expect(await skin()).toBe('poster');
    await expect.poll(barColor).toBe('#ffc93c');
    // With the keyboard: the arrow keys go through the themes
    await page.keyboard.press('ArrowRight');
    expect(await skin()).toBe('mixtape');
    await app.button('Dark', { exact: true }).click();
    await expect.poll(barColor).toBe('#111730');
    await app.button('Done').click();
    await expect(app.dialog).toHaveCount(0);

    await page.route('**/assets/*.js', route => route.abort());
    await page.reload();
    expect([await skin(), await look(page)]).toEqual(['mixtape', 'dark']);
    await page.unroute('**/assets/*.js');
    await page.reload();
    await app.settled();
    expect([await skin(), await look(page)]).toEqual(['mixtape', 'dark']);
});

test('A light or dark look from before there were themes stays, and an unknown theme is ignored', async ({ app, page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await app.start(library(), { storage: { toolkit_theme: '"light"', toolkit_skin: '"gone"' } });
    expect(await page.evaluate(() => ({ ...document.documentElement.dataset }))).toEqual({ theme: 'light', skin: 'gallery' });
});

for (const [saved, expected] of [
    [['classic', 'device'], ['gallery', 'dark']],
    [['classic', 'light'], ['gallery', 'light']],
    [['hifi', 'device'], ['hifi', 'light']]
]) {
    test(`Gallery replaces only the old default: ${saved.join(', ')} becomes ${expected.join(', ')}`, async ({ app, page }) => {
        const shown = () => page.evaluate(() => [document.documentElement.dataset.skin, document.documentElement.dataset.theme]);
        await page.emulateMedia({ colorScheme: 'light' });
        const [skin, theme] = saved.map(value => JSON.stringify(value));
        await app.start(library(), { storage: { toolkit_skin: skin, toolkit_theme: theme } });
        expect(await shown()).toEqual(expected);
        // Who chooses Classic after that keeps it
        await app.openThemes();
        await app.dialog.getByText('Classic').click();
        await app.button('Same as this device').click();
        await page.reload();
        await app.settled();
        expect(await shown()).toEqual(['classic', 'light']);
    });
}

test('Large covers are sharp on a sharp screen, and small ones stay small', async ({ app, page }) => {
    const images = [640, 300, 64].map(width => ({ url: `https://i.scdn.co/image/${width}`, width, height: width }));
    await page.route('https://i.scdn.co/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' }));
    const withCover = song('With Cover', 'Adele', { album: { id: 'c', name: 'C', release_date: '2011', images } });
    await app.start(library({ liked: [withCover] }), inSkin('classic'));
    await app.go('All songs');
    const cover = app.row('With Cover').locator('.cover img');
    await expect(cover).toHaveAttribute('src', /64$/);
    await expect(cover).not.toHaveAttribute('srcset');
    await app.openThemes();
    await app.dialog.getByText('Gallery').click();
    await expect(cover).toHaveAttribute('srcset', /64, .*300 2x$/);
});

test('The chosen one of a few options stands out in every theme', async ({ app, page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await app.start(library());
    await app.go('Compare');
    for (const [skin, theme] of LOOKS) {
        const contrast = await page.evaluate(([skinId, themeId]) => {
            Object.assign(document.documentElement.dataset, { skin: skinId, theme: themeId });
            const colorBehind = (el) => {
                const color = getComputedStyle(el).backgroundColor;
                return color === 'rgba(0, 0, 0, 0)' ? colorBehind(el.parentElement) : color;
            };
            const lightness = (el) => {
                const [red, green, blue] = colorBehind(el).match(/[\d.]+/g).map(value => (
                    value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4
                ));
                return 0.2126 * red + 0.7152 * green + 0.0722 * blue + 0.05;
            };
            const segments = document.querySelector('main .segments');
            const both = [segments.querySelector('[aria-pressed="true"]'), segments.querySelector('[aria-pressed="false"]')].map(lightness);
            return Math.max(...both) / Math.min(...both);
        }, [skin, theme]);
        expect(contrast, `${skin}, ${theme}`).toBeGreaterThan(3);
    }
});

const LOOKS = SKINS.flatMap(({ id }) => ['light', 'dark'].map(colorScheme => [id, colorScheme]));

for (const [skin, colorScheme] of LOOKS) {
    test(`Every tool fits and is readable in ${skin}, ${colorScheme}`, async ({ app, page }) => {
        await page.emulateMedia({ colorScheme });
        await app.start(awkward(), inSkin(skin));
        for (const tool of TOOLS) {
            await app.go(tool);
            await app.expectGoodLayout(tool);
        }
        await app.choosePlaylist(/^A playlist with a name/);
        await app.expectGoodLayout('a long title');
        await app.button('Choose several playlists').click();
        await app.playlistRow('Mix').click();
        await app.button('Fold the tools, for more playlists').click();
        await app.expectGoodLayout('several playlists, and folded tools');
    });

    test(`Every chart in Insights fits and is readable in ${skin}, ${colorScheme}`, async ({ app, page }) => {
        await page.emulateMedia({ colorScheme });
        await app.start(awkward(), inSkin(skin));
        await app.expectGoodCharts();
    });

    test(`Options, rankings and a shuffled playlist are readable in ${skin}, ${colorScheme}`, async ({ app, page }) => {
        await page.emulateMedia({ colorScheme });
        await app.start(awkward(), inSkin(skin));
        await app.go('Duplicates');
        await page.getByText('How duplicates are found').click();
        // The longest text a heading can have
        await app.boxesToKeep.first().click();
        await app.playlistHeading(/^A playlist with a name/).click();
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

    test(`Dialogs, messages and the login page are readable in ${skin}, ${colorScheme}`, async ({ app, page }) => {
        // Without movement, so that colors are measured when they have changed
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
        await app.start(awkward(), inSkin(skin));
        await page.locator('footer').getByRole('link', { name: 'Questions' }).click();
        await expect(app.heading).toHaveText('Questions');
        await app.expectGoodLayout('the questions after the login');
        await page.getByRole('link', { name: 'Back to your library' }).click();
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
        await app.dialog.getByRole('button', { name: /^Remove \d/ }).hover();
        await app.expectGoodLayout('the remove button under the pointer');
        await app.dialog.getByRole('button', { name: /^Remove \d/ }).click();
        await expect(app.toast).toBeVisible();
        await app.expectGoodLayout('a message with Undo');
        await app.openSettings();
        await app.button('Backups').click();
        await app.expectGoodLayout('the backups');
        await page.keyboard.press('Escape');
        await app.openSettings();
        await app.expectGoodLayout('the settings');
        await app.button('Open a playlist link').click();
        await app.expectGoodLayout('the link dialog');
        await page.keyboard.press('Escape');
        await app.openSettings();
        await app.button('Theme', { exact: true }).click();
        await app.expectGoodLayout('the themes');
        await page.keyboard.press('Escape');
        await app.openSettings();
        await app.button('Log out').click();
        await expect(app.button('Continue with Spotify')).toBeVisible();
        await app.expectGoodLayout('the login page');
        await app.setContactKey('key-1');
        await page.reload();
        await page.getByText('What do you store?').click();
        await app.expectGoodLayout('an answer and the contact form');
        await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy policy' }).click();
        await app.expectGoodLayout('the privacy policy');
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
    for (const key of [...Array(12).fill('Tab'), ...Array(12).fill('Shift+Tab')]) {
        await page.keyboard.press(key);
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

test('Nothing moves when the device asks for less motion', async ({ app, page }) => {
    const moving = () => page.evaluate(() => [...document.querySelectorAll('*')].flatMap(el => ['', '::before', '::after'].map(part => getComputedStyle(el, part || null)))
        .filter(style => style.animationName !== 'none' || style.transitionDuration.split(',').some(time => parseFloat(time) > 0)).length);
    await app.start(library());
    expect(await moving()).toBeGreaterThan(0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await moving()).toBe(0);
});

test('The page runs no scripts but its own, and sends nothing to other sites', async ({ app, page }) => {
    await page.route('https://example.com/', route => route.fulfill({ body: 'received' }));
    await app.start(library());
    const answers = await page.evaluate(async () => {
        const script = document.createElement('script');
        script.textContent = 'window.isStranger = true';
        document.head.append(script);
        const sent = await fetch('https://example.com/', { mode: 'no-cors' }).then(() => 'sent', () => 'refused');
        return { isStranger: window.isStranger ?? false, sent };
    });
    expect(answers).toEqual({ isStranger: false, sent: 'refused' });
    // These are the only ones that a test may cause
    expect(app.errors.join()).toContain('inline script');
    app.errors = [];
});
