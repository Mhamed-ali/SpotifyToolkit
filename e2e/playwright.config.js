import { existsSync } from 'node:fs';
import { chromium, defineConfig } from '@playwright/test';

const PORT = 4199;

// Uses the browser that Playwright downloads, or else the Edge that every Windows computer has
const browser = existsSync(chromium.executablePath()) ? {} : { channel: 'msedge' };

export default defineConfig({
    testDir: './tests',
    timeout: 30000,
    fullyParallel: true,
    forbidOnly: Boolean(process.env.CI),
    reporter: [['list']],
    outputDir: './results',
    use: {
        ...browser,
        baseURL: `https://localhost:${PORT}`,
        ignoreHTTPSErrors: true,
        actionTimeout: 8000,
        screenshot: 'only-on-failure',
        trace: 'retain-on-failure'
    },
    projects: [
        {
            name: 'computer',
            testIgnore: /phone\.spec\.js/,
            use: { viewport: { width: 1366, height: 860 } }
        },
        {
            name: 'phone',
            testMatch: /phone\.spec\.js/,
            use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
        }
    ],
    // Tests the same build that goes live, in a folder of its own
    webServer: {
        command: `npx vite build --outDir ../e2e/build --emptyOutDir --logLevel warn && npx vite preview --outDir ../e2e/build --port ${PORT} --strictPort`,
        cwd: '../client',
        url: `https://localhost:${PORT}`,
        ignoreHTTPSErrors: true,
        reuseExistingServer: false,
        timeout: 60000
    }
});
