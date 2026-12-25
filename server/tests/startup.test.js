const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const https = require('node:https');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const freePort = () => new Promise(resolve => {
    const probe = net.createServer().listen(0, '127.0.0.1', () => {
        const { port } = probe.address();
        probe.close(() => resolve(port));
    });
});

/** Runs the real server as its own program while `run({ port, log })` uses it. Spotify is never contacted. */
const withServer = async (env, run) => {
    const port = await freePort();
    // From another folder, so that it does not read the real server/.env
    const server = spawn(process.execPath, [path.join(__dirname, '..', 'index.js')], {
        cwd: os.tmpdir(),
        env: {
            PATH: process.env.PATH,
            SystemRoot: process.env.SystemRoot,
            HOST: '127.0.0.1',
            PORT: String(port),
            USE_HTTPS: 'false',
            SPOTIFY_CLIENT_ID: 'my-client',
            SPOTIFY_CLIENT_SECRET: 'my-secret',
            FRONTEND_URI: 'https://127.0.0.1:5173',
            REDIRECT_URI: 'https://127.0.0.1:8888/callback',
            ...env
        }
    });
    let log = '';
    try {
        await new Promise((resolve, reject) => {
            const read = (chunk) => {
                log += chunk;
                if (/Server listening/.test(log)) resolve();
            };
            server.stdout.on('data', read);
            server.stderr.on('data', read);
            server.on('error', reject);
            server.on('exit', code => reject(new Error(`The server stopped with code ${code}: ${log}`)));
        });
        // Warnings arrive on a channel of their own, so they can be a moment later
        await new Promise(resolve => { setTimeout(resolve, 100); });
        await run({ port, readLog: () => log });
    } finally {
        server.removeAllListeners('exit');
        const hasStopped = new Promise(resolve => { server.on('exit', resolve); });
        server.kill();
        await hasStopped;
    }
};

test('The server starts over HTTP, as on the live site, and answers at every address the site uses', async () => {
    await withServer({}, async ({ port, readLog }) => {
        const request = (address, options) => fetch(`http://127.0.0.1:${port}${address}`, { redirect: 'manual', ...options });

        for (const address of ['/', '/health']) {
            const health = await request(address);
            assert.equal(health.status, 200);
            assert.deepEqual(await health.json(), {
                message: 'Spotify Toolkit Auth Server is running',
                providers: { spotify: true }
            });
        }

        // The app opens /login. The live site sends Spotify's answer to /api/auth/callback, a computer at home to /callback.
        for (const address of ['/login', '/api/auth/login']) {
            const login = new URL((await request(address)).headers.get('location'));
            assert.equal(login.origin + login.pathname, 'https://accounts.spotify.com/authorize');
            assert.equal(login.searchParams.get('client_id'), 'my-client');
            assert.equal(login.searchParams.get('redirect_uri'), 'https://127.0.0.1:8888/callback');
        }
        for (const address of ['/callback', '/api/auth/callback']) {
            const callback = await request(`${address}?code=abc&state=unknown`);
            assert.equal(callback.headers.get('location'), 'https://127.0.0.1:5173/?error=state_mismatch');
        }

        assert.equal((await request('/api/auth/session', { method: 'POST' })).status, 401);
        assert.equal((await request('/api/auth/logout', { method: 'POST' })).status, 204);
        assert.equal((await request('/refresh_token')).status, 404);
        assert.ok(!readLog().includes('my-secret'));
        assert.ok(!readLog().includes('code=abc'));
    });
});

test('The server says when it has no Spotify app', async () => {
    await withServer({ SPOTIFY_CLIENT_ID: '' }, async ({ port }) => {
        const health = await fetch(`http://127.0.0.1:${port}/health`);
        assert.deepEqual((await health.json()).providers, { spotify: false });
    });
});

test('The server starts over HTTPS with a certificate of its own, as on a computer at home', async () => {
    await withServer({ USE_HTTPS: undefined, SSL_COMMON_NAME: 'toolkit.test' }, async ({ port }) => {
        const { status, name } = await new Promise((resolve, reject) => {
            // Nobody else vouches for the certificate, and that is expected here
            https.get({ host: '127.0.0.1', port, path: '/health', rejectUnauthorized: false }, res => {
                resolve({ status: res.statusCode, name: res.socket.getPeerCertificate().subject.CN });
                res.resume();
            }).on('error', reject);
        });
        assert.equal(status, 200);
        assert.equal(name, 'toolkit.test');
    });
});

test('Two addresses with different hosts are named in the log, because the login would fail', async () => {
    await withServer({}, async ({ readLog }) => assert.ok(!readLog().includes('different hostnames')));
    await withServer({ FRONTEND_URI: 'https://localhost:5173' }, async ({ readLog }) => {
        assert.match(readLog(), /\[WARN\].*different hostnames.*"redirectHost":"127\.0\.0\.1","frontendHost":"localhost"/);
    });
});

test('A broken request gets a short answer, without the folders of the server', async () => {
    await withServer({}, async ({ port }) => {
        const ask = (path, options) => fetch(`http://127.0.0.1:${port}${path}`, options);
        // The server reads no bodies, so a broken one changes nothing: nobody is logged in
        const session = await ask('/api/auth/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
        assert.equal(session.status, 401);
        // An address that cannot be read
        const address = await ask('/%E0%A4%A');
        const text = await address.text();
        assert.ok(!text.includes('node_modules') && !text.includes(' at '), text);
    });
});
