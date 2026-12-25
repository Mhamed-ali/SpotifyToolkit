// Bugs that are known and not fixed yet. Each test says what should happen, and "test.fail" keeps the
// run green while it does not. After a fix the test turns red: write "test" instead of "test.fail"
// and move it to the file of its feature.
import { expect, test } from '../support/app.js';
import { library } from '../support/library.js';

test.fail('In a window of medium width, covers do not touch the titles', async ({ app, page }) => {
    await page.setViewportSize({ width: 1000, height: 800 });
    await app.start(library());
    await app.go('All songs');
    const cover = await app.row('Yellow').locator('.cover').boundingBox();
    const title = await app.titles.filter({ hasText: 'Yellow' }).boundingBox();
    expect(title.x).toBeGreaterThanOrEqual(cover.x + cover.width);
});
