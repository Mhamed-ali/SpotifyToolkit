import { expect, test } from '../support/app.js';
import { library } from '../support/library.js';

const signedOut = () => Object.assign(library(), { isLoggedIn: false });
const MESSAGE = { name: 'Mona', email: 'mona@example.com', message: 'Can you add Anghami?' };

const contact = (page) => page.getByRole('region', { name: 'Contact' });

const write = async (page, { name, email, message }) => {
    await contact(page).getByLabel('Name').fill(name);
    await contact(page).getByLabel('Email').fill(email);
    await contact(page).getByLabel('Message').fill(message);
    await contact(page).getByRole('button', { name: 'Send message' }).click();
};

/** Answers for the service that emails the messages, and keeps what it was sent. */
const fakeMail = async (page, answer) => {
    const sent = [];
    await page.route('https://api.web3forms.com/**', route => {
        sent.push(route.request().postDataJSON());
        return answer(route);
    });
    return sent;
};
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const accept = (route) => route.fulfill({ json: { success: true }, headers: CORS });
const refuse = (route) => route.fulfill({ status: 400, json: { success: false }, headers: CORS });

test('The page before the login says what the toolkit does and answers questions', async ({ app, page }) => {
    await app.open(signedOut());
    for (const name of ['Finds what needs fixing', 'Removes nothing by itself', 'You log in at Spotify']) {
        await expect(page.getByRole('heading', { name })).toBeVisible();
    }
    const answer = page.getByText('The backups of your last 40 changes stay in the browser you used');
    await expect(answer).toBeHidden();
    await page.getByText('Can I undo a change?').click();
    await expect(answer).toBeVisible();
    await expect(page.getByRole('contentinfo')).toContainText('by NoName');
});

test('The privacy policy has an address of its own, and there is a way back', async ({ app, page }) => {
    await app.open(signedOut());
    await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy policy' }).click();
    await expect(app.heading).toHaveText('Privacy policy');
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await page.reload();
    await expect(app.heading).toHaveText('Privacy policy');
    await page.getByRole('link', { name: 'Back to the start page' }).click();
    await expect(app.heading).toHaveText('Put your Spotify library in order');
    await page.goBack();
    await expect(app.heading).toHaveText('Privacy policy');
    // From here, Contact is on another page
    await page.getByRole('contentinfo').getByRole('link', { name: 'Contact' }).click();
    await expect(contact(page).getByRole('heading', { name: 'Contact' })).toBeInViewport();
});

test('Home ends with the same footer, and its links lead back to the library as it was', async ({ app, page }) => {
    await app.start(library());
    const requests = app.spotify.requests.length;
    const link = (name) => page.locator('footer').getByRole('link', { name });
    await expect(page.locator('footer')).toContainText('by NoName');
    await link('Questions').click();
    await expect(app.heading).toHaveText('Questions and contact');
    await page.getByText('Can I undo a change?').click();
    await expect(page.getByText('The backups of your last 40 changes stay in the browser you used')).toBeVisible();
    await link('Privacy policy').click();
    await expect(app.heading).toHaveText('Privacy policy');
    await link('Contact').click();
    await expect(contact(page).getByRole('heading', { name: 'Contact' })).toBeInViewport();
    await page.getByRole('link', { name: 'Back to your library' }).click();
    await expect(app.heading).toHaveText('Your library');
    expect(app.spotify.requests).toHaveLength(requests);

    await page.locator('footer').getByRole('button', { name: 'Support the project' }).click();
    await expect(app.dialog).toContainText('Coming soon');
    await page.keyboard.press('Escape');
    // The other tools have no footer
    await app.go('All songs');
    await expect(page.locator('footer')).toHaveCount(0);
});

test('A message can be sent after the login too', async ({ app, page }) => {
    await app.setContactKey('key-1');
    const sent = await fakeMail(page, accept);
    await app.start(library());
    await page.locator('footer').getByRole('link', { name: 'Contact' }).click();
    await write(page, MESSAGE);
    await expect(contact(page).getByRole('status')).toHaveText('Thank you. Your message was sent.');
    expect(sent).toEqual([{ access_key: 'key-1', ...MESSAGE }]);
});

test('What is not there yet opens a pop-up that says so', async ({ app, page }) => {
    await app.open(signedOut());
    const footer = page.getByRole('contentinfo');
    for (const name of ['How-to guide', 'Changelog', 'Blog', 'AI assistants', 'Terms of use', 'Stats', 'Support the project']) {
        await footer.getByRole('button', { name }).click();
        await expect(app.dialog.getByRole('heading', { name })).toBeVisible();
        await expect(app.dialog).toContainText('Coming soon');
        await app.dialog.getByRole('button', { name: 'OK' }).click();
        await expect(app.dialog).toHaveCount(0);
        await expect(footer.getByRole('button', { name })).toBeFocused();
    }
});

test('Without a key the contact form is off and says so', async ({ app, page }) => {
    await app.setContactKey('');
    await app.open(signedOut());
    await expect(contact(page)).toContainText('This form is not switched on yet');
    await expect(contact(page).getByRole('button', { name: 'Send message' })).toBeDisabled();
    await expect(contact(page).getByLabel('Message')).toBeDisabled();
    await page.goto('/#privacy');
    await expect(app.heading).toHaveText('Privacy policy');
    await expect(page.getByText('Web3Forms')).toHaveCount(0);
});

test('A message is sent once, and only then it says so', async ({ app, page }) => {
    await app.setContactKey('key-1');
    let confirm;
    const isConfirmed = new Promise(resolve => { confirm = resolve; });
    const sent = await fakeMail(page, async route => {
        await isConfirmed;
        return accept(route);
    });
    await app.open(signedOut());
    await write(page, MESSAGE);
    await expect(contact(page).getByRole('button', { name: 'Sending...' })).toBeDisabled();
    await expect(page.getByText('Your message was sent')).toHaveCount(0);
    confirm();
    await expect(contact(page).getByRole('status')).toHaveText('Thank you. Your message was sent.');
    expect(sent).toEqual([{ access_key: 'key-1', ...MESSAGE }]);
    await page.goto('/#privacy');
    await expect(page.getByText('Web3Forms')).toBeVisible();
});

test('A message that was not sent is not lost, and can be sent again', async ({ app, page }) => {
    await app.setContactKey('key-1');
    let answer = refuse;
    const sent = await fakeMail(page, route => answer(route));
    await app.open(signedOut());
    await write(page, MESSAGE);
    await expect(contact(page).getByRole('alert')).toContainText('Your message was not sent.');
    await expect(contact(page).getByLabel('Message')).toHaveValue(MESSAGE.message);
    answer = route => route.abort();
    await contact(page).getByRole('button', { name: 'Send message' }).click();
    await expect(contact(page).getByRole('alert')).toContainText('your message may not have arrived');
    answer = accept;
    await contact(page).getByRole('button', { name: 'Send message' }).click();
    await expect(contact(page).getByRole('status')).toHaveText('Thank you. Your message was sent.');
    expect(sent).toHaveLength(3);
});

test('A message without a name, a real email or a text is not sent', async ({ app, page }) => {
    await app.setContactKey('key-1');
    const sent = await fakeMail(page, accept);
    await app.open(signedOut());
    await write(page, { ...MESSAGE, name: '' });
    await write(page, { ...MESSAGE, email: 'mona' });
    await write(page, { ...MESSAGE, message: '   ' });
    await expect(contact(page).getByRole('alert')).toContainText('Please fill in your name, your email and a message.');
    expect(sent).toEqual([]);
});
