import AxeBuilder from '@axe-core/playwright';
import { test as base, expect } from '@playwright/test';

/** What the browser remembers when the user has chosen a theme that is as light or dark as the device. */
export const inSkin = (id) => ({
    storage: { toolkit_skin: JSON.stringify(id), toolkit_theme: '"device"', toolkit_gallery_default: 'yes' }
});

const CORS = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': '*'
};

/** The app in a browser tab, by the names a person sees. Every request to Spotify goes to `spotify`. */
class App {
    constructor(page, isPhone) {
        this.page = page;
        this.isPhone = isPhone;
        this.errors = [];
        page.on('pageerror', error => this.errors.push(String(error)));
        // Something that contentPolicy.js forgot, or that should not be in the page
        page.on('console', message => message.text().includes('Content Security Policy') && this.errors.push(message.text()));
    }

    /** Switches the contact form on with a key, or off with ''. Call it before `open`. */
    async setContactKey(key) {
        await this.page.route(url => url.pathname === '/', async route => {
            const response = await route.fetch();
            const body = (await response.text()).replace(/(name="contact-form-key" content=")[^"]*/, `$1${key}`);
            return route.fulfill({ response, body });
        });
    }

    /** Opens the app with a FakeSpotify. `storage` fills the browser's storage first. */
    async open(spotify, { path = '/', storage = {} } = {}) {
        this.spotify = spotify;
        const { page } = this;
        await page.route('**/api/auth/session', route => (spotify.isLoggedIn
            ? route.fulfill({ json: { access_token: `token-${++spotify.token}`, expires_in: 3600 } })
            : route.fulfill({ status: 401, json: {} })));
        await page.route('**/api/auth/logout', route => {
            spotify.isLoggedIn = false;
            return route.fulfill({ status: 204 });
        });
        await page.route('**/health', route => route.fulfill({ json: { message: 'ok' } }));
        await page.route('**/login', route => route.fulfill({ contentType: 'text/html', body: 'Spotify login page' }));
        // For the whole browser, because links to Spotify open in a new tab
        await page.context().route('https://open.spotify.com/**', route => route.fulfill({ contentType: 'text/html', body: 'player' }));
        await page.route('https://api.spotify.com/**', async route => {
            const request = route.request();
            if (request.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS });
            spotify.lastToken = request.headers().authorization;
            const [status, json] = await spotify.answer(request.method(), new URL(request.url()), request.postDataJSON());
            return route.fulfill({ status, json, headers: CORS });
        });
        await page.route('https://query.wikidata.org/**', async route => {
            const [status, json] = await spotify.answerWikidata(new URLSearchParams(route.request().postData()).get('query'));
            return route.fulfill({ status, json, headers: CORS });
        });
        await page.addInitScript(entries => {
            if (sessionStorage.getItem('filled')) return;
            sessionStorage.setItem('filled', 'yes');
            Object.entries(entries).forEach(([key, value]) => localStorage.setItem(key, value));
        }, storage);
        await page.goto(path);
    }

    /** Opens the app and waits until all songs are loaded. */
    async start(spotify, options) {
        await this.open(spotify, options);
        await this.settled();
    }

    async settled() {
        await expect(this.heading).toBeVisible();
        await expect(this.page.getByRole('progressbar', { name: 'Loading' })).toHaveCount(0);
    }

    get heading() {
        return this.page.getByRole('heading', { level: 1 });
    }

    get titles() {
        return this.page.getByTestId('title');
    }

    get count() {
        return this.page.getByTestId('count');
    }

    get toast() {
        return this.page.locator('.toast');
    }

    get dialog() {
        return this.page.getByRole('dialog');
    }

    get selectionBar() {
        return this.page.getByRole('toolbar', { name: 'Selected songs' });
    }

    button(name, options) {
        return this.page.getByRole('button', { name, ...options });
    }

    async openMenu() {
        if (this.isPhone) await this.button('Menu', { exact: true }).click();
    }

    /** Opens a tool by its name in the menu. */
    async go(tool) {
        await this.openMenu();
        await this.page.getByRole('navigation', { name: 'Tools', exact: true }).getByRole('button', { name: tool }).click();
        await this.settled();
    }

    playlistRow(name) {
        return this.page.getByRole('region', { name: 'Playlists', exact: true }).getByRole('button', { name });
    }

    async choosePlaylist(name) {
        await this.openMenu();
        await this.playlistRow(name).click();
        await this.settled();
    }

    async openSettings() {
        await this.openMenu();
        await this.page.getByRole('button', { name: /Settings$/ }).click();
    }

    /** On phones: what is behind the button beside the search. */
    async openFilter() {
        await this.button('Filter', { exact: true }).click();
    }

    async openThemes() {
        await this.openSettings();
        await this.button('Theme', { exact: true }).click();
    }

    /** Opens a view of the chart in Insights, such as 'Decade'. */
    async explore(view) {
        await this.page.getByRole('group', { name: 'Show by' }).getByRole('button', { name: view }).click();
    }

    /** Checks every view of the chart in Insights, also with a part of it chosen. */
    async expectGoodCharts() {
        await this.go('Insights');
        const chart = this.page.getByRole('region', { name: 'Explore your songs' });
        for (const view of ['Decade', 'Country', 'Popularity', 'Over time', 'Calendar']) {
            await this.explore(view);
            await this.expectGoodLayout(view);
        }
        await chart.getByRole('button', { name: / added on / }).last().click();
        await expect(chart.getByRole('button', { name: 'Save as playlist' })).toBeVisible();
        await this.expectGoodLayout('a chosen day');
    }

    /** The heading of a playlist in Duplicates, which closes and opens it. */
    playlistHeading(name) {
        return this.page.getByRole('main').getByRole('heading', { level: 2 }).getByRole('button', { name });
    }

    /** The box in the heading of a playlist in Duplicates, which ticks all its extra copies or none. */
    playlistBox(name) {
        return this.page.getByRole('main').getByRole('checkbox', { name: new RegExp(`^Select (all extra copies|none) in ${name}`) });
    }

    /** The boxes of the songs marked "Keep" in Duplicates. */
    get boxesToKeep() {
        return this.page.getByRole('listitem').filter({ has: this.page.getByText('Keep', { exact: true }) }).getByRole('checkbox');
    }

    row(title) {
        return this.page.getByRole('listitem').filter({ has: this.page.getByTestId('title').getByText(title, { exact: true }) });
    }

    async tick(...titles) {
        for (const title of titles) await this.page.getByRole('checkbox', { name: `Select ${title}`, exact: true }).click();
    }

    /** Does something with the ticked songs, such as 'Move'. */
    async withSelection(action) {
        await this.selectionBar.getByRole('button', { name: action, exact: true }).click();
    }

    /** Ticks the songs and removes them, through the confirmation. */
    async remove(...titles) {
        await this.tick(...titles);
        await this.withSelection('Remove');
        await this.dialog.getByRole('button', { name: /^Remove \d/ }).click();
    }

    /** Chooses `text` in the drop-down list called `label`. */
    async choose(label, text) {
        await this.page.getByRole('combobox', { name: label }).selectOption({ label: text });
    }

    /** Checks what can go wrong with the looks of any screen: things that stick out, contrast, missing names. */
    async expectGoodLayout(screen) {
        const { scrollWidth, clientWidth } = await this.page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth
        }));
        expect(scrollWidth, `${screen} is wider than the window`).toBeLessThanOrEqual(clientWidth);
        const { violations } = await new AxeBuilder({ page: this.page }).exclude('iframe').analyze();
        const problems = violations.flatMap(({ id, nodes }) => nodes.map(node => `${id}: ${node.html.slice(0, 160)}`));
        expect(problems, `problems on ${screen}`).toEqual([]);
    }

    async undo() {
        await this.toast.getByRole('button', { name: 'Undo' }).click();
        await expect(this.toast).toContainText('Undone');
    }
}

export const test = base.extend({
    app: async ({ page, isMobile }, use) => {
        const app = new App(page, Boolean(isMobile));
        await use(app);
        expect(app.errors, 'errors in the page').toEqual([]);
    }
});

export { expect };
