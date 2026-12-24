const test = require('node:test');
const assert = require('node:assert/strict');

// Intercept axios in require.cache before loading controllers so all OAuth/Proxy HTTP paths are deterministically testable
const axiosPath = require.resolve('axios');
let mockAxiosHandler = async () => ({ data: {} });
const axiosMock = (...args) => mockAxiosHandler(...args);
axiosMock.post = (...args) => mockAxiosHandler(...args);
axiosMock.get = (...args) => mockAxiosHandler(...args);
require.cache[axiosPath] = {
    id: axiosPath,
    filename: axiosPath,
    loaded: true,
    exports: axiosMock
};

const config = require('../config/config');
const { createLogger, requestLoggerMiddleware } = require('../utils/logger');
const authController = require('../controllers/auth.controller');
const authRoutes = require('../routes/auth.routes');

// Helper to create mock Express req/res objects
const createMockReqRes = ({ query = {}, body = {}, cookies = {}, headers = {}, method = 'GET', originalUrl = '/' } = {}) => {
    const res = {
        statusCode: 200,
        cookiesSet: {},
        cookiesCleared: [],
        redirectUrl: null,
        jsonBody: null,
        cookie(name, val, opts) {
            this.cookiesSet[name] = { val, opts };
            return this;
        },
        set() {
            return this;
        },
        clearCookie(name) {
            this.cookiesCleared.push(name);
            return this;
        },
        status(code) {
            this.statusCode = code;
            return this;
        },
        redirect(url) {
            this.redirectUrl = url;
            return this;
        },
        json(payload) {
            this.jsonBody = payload;
            return this;
        },
        end() {
            return this;
        }
    };
    return {
        req: { query, body, cookies, headers, method, originalUrl },
        res
    };
};

test('Suite 1 — Server Config: loads defaults cleanly', () => {
    assert.ok(config.PORT);
    assert.equal(typeof config.USE_HTTPS, 'boolean');
});

test('Suite 2 — Server Logger: redacts sensitive tokens, arrays, circular objects, and debug level', () => {
    const captured = [];
    const origLog = console.log;
    const origDebug = console.debug;
    const origWarn = console.warn;
    const origError = console.error;
    const origLevel = config.LOG_LEVEL;

    console.log = (msg) => captured.push(msg);
    console.debug = (msg) => captured.push(msg);
    console.warn = (msg) => captured.push(msg);
    console.error = (msg) => captured.push(msg);

    try {
        config.LOG_LEVEL = 'debug';
        const logger = createLogger('TestScope');

        // 1. Debug level + array redaction
        logger.debug('Debug message Basic dXNlcjpwYXNz', ['Bearer secret_in_array', 123]);

        // 2. Object redaction + query/Bearer redaction
        logger.info('OAuth callback ?access_token=secret123&refresh_token=ref456 Bearer tok789', {
            access_token: 'secret123',
            refresh_token: 'ref456',
            client_secret: 'my_secret',
            authorization: 'Bearer tok789',
            safeField: 'visible'
        });

        // 3. Unserializable circular meta fallback
        const circular = {};
        circular.self = circular;
        logger.warn('Circular meta test', circular);

        // 4. Error instance formatting
        logger.error('Error test', new Error('Test failure'));

        assert.equal(captured.length, 4);
        assert.ok(captured[0].includes('[DEBUG]'));
        assert.ok(!captured[0].includes('secret_in_array'));
        assert.ok(!captured[1].includes('secret123'), 'access_token should be redacted');
        assert.ok(!captured[1].includes('ref456'), 'refresh_token should be redacted');
        assert.ok(!captured[1].includes('my_secret'), 'client_secret should be redacted');
        assert.ok(!captured[1].includes('tok789'), 'Bearer token should be redacted');
        assert.ok(captured[1].includes('"safeField":"visible"'), 'non-sensitive fields should remain');
        assert.ok(captured[2].includes('[Unserializable Meta]'));
        assert.ok(captured[3].includes('Test failure'));
    } finally {
        config.LOG_LEVEL = origLevel;
        console.log = origLog;
        console.debug = origDebug;
        console.warn = origWarn;
        console.error = origError;
    }
});

test('Suite 3 — HTTP Request Logger Middleware: strips query tokens & logs 2xx/4xx/5xx status codes', () => {
    const captured = [];
    const origLog = console.log;
    const origWarn = console.warn;
    const origError = console.error;
    console.log = (msg) => captured.push({ level: 'info', msg });
    console.warn = (msg) => captured.push({ level: 'warn', msg });
    console.error = (msg) => captured.push({ level: 'error', msg });

    try {
        for (const statusCode of [302, 401, 500]) {
            let finishCb = null;
            const req = { method: 'GET', originalUrl: '/callback?code=super_secret_code&state=xyz' };
            const res = {
                statusCode,
                on(event, cb) {
                    if (event === 'finish') finishCb = cb;
                }
            };
            requestLoggerMiddleware(req, res, () => {});
            finishCb();
        }

        assert.equal(captured.length, 3);
        assert.equal(captured[0].level, 'info');
        assert.equal(captured[1].level, 'warn');
        assert.equal(captured[2].level, 'error');
        assert.ok(!captured[0].msg.includes('super_secret_code'));
    } finally {
        console.log = origLog;
        console.warn = origWarn;
        console.error = origError;
    }
});

test('Suite 4 — Spotify Auth Controller (login, callback success/failure, access token success/failure)', async () => {
    // 1. Login sets state cookie and redirects to Spotify Authorize with least-privilege scopes
    const { req: loginReq, res: loginRes } = createMockReqRes();
    authController.login(loginReq, loginRes);
    assert.ok(loginRes.cookiesSet.spotify_auth_state.val);
    assert.ok(loginRes.redirectUrl.startsWith('https://accounts.spotify.com/authorize?'));
    assert.ok(!loginRes.redirectUrl.includes('app-remote-control'));

    // 2. Callback rejects state mismatch
    const { req: cbMismatchReq, res: cbMismatchRes } = createMockReqRes({
        query: { code: 'abc', state: 'wrong_state' },
        cookies: { spotify_auth_state: 'expected_state' }
    });
    await authController.callback(cbMismatchReq, cbMismatchRes);
    assert.ok(cbMismatchRes.redirectUrl.includes('error=state_mismatch'));
    assert.ok(cbMismatchRes.cookiesCleared.includes('spotify_auth_state'));

    // 3. Callback succeeds when state matches and axios resolves
    mockAxiosHandler = async () => ({
        data: { access_token: 'sp_acc_1', refresh_token: 'sp_ref_1', expires_in: 3600 }
    });
    const { req: cbOkReq, res: cbOkRes } = createMockReqRes({
        query: { code: 'valid_code', state: 'valid_state' },
        cookies: { spotify_auth_state: 'valid_state' }
    });
    await authController.callback(cbOkReq, cbOkRes);
    assert.ok(cbOkRes.cookiesCleared.includes('spotify_auth_state'));
    assert.equal(cbOkRes.redirectUrl, `${config.FRONTEND_URI}/?login=success`);
    const { val: sessionValue, opts: sessionOpts } = cbOkRes.cookiesSet.spotify_session;
    assert.equal(sessionValue, 'sp_ref_1');
    assert.equal(sessionOpts.httpOnly, true);
    assert.equal(sessionOpts.sameSite, 'strict');
    assert.equal(sessionOpts.path, '/api/auth');

    // 4. Callback handles token exchange error gracefully
    mockAxiosHandler = async () => {
        const err = new Error('Spotify API error');
        err.response = { data: { error: 'invalid_grant' } };
        throw err;
    };
    const { req: cbErrReq, res: cbErrRes } = createMockReqRes({
        query: { code: 'bad_code', state: 'valid_state' },
        cookies: { spotify_auth_state: 'valid_state' }
    });
    await authController.callback(cbErrReq, cbErrRes);
    assert.ok(cbErrRes.redirectUrl.includes('error=invalid_token'));

    // 5. A session needs the cookie: tokens in the URL or body are ignored
    const { req: missingReq, res: missingRes } = createMockReqRes({
        query: { refresh_token: 'ignored' },
        body: { refresh_token: 'ignored' }
    });
    await authController.createAccessToken(missingReq, missingRes);
    assert.equal(missingRes.statusCode, 401);

    // 6. The response holds the access token only, and a replaced refresh token goes to the cookie
    const callSession = async () => {
        const { req, res } = createMockReqRes({ cookies: { spotify_session: 'ref_old' } });
        await authController.createAccessToken(req, res);
        return res;
    };
    mockAxiosHandler = async () => ({
        data: { access_token: 'new_sp_acc', refresh_token: 'ref_new', expires_in: 3600 }
    });
    const rotated = await callSession();
    assert.deepEqual(rotated.jsonBody, { access_token: 'new_sp_acc', expires_in: 3600 });
    assert.equal(rotated.cookiesSet.spotify_session.val, 'ref_new');

    mockAxiosHandler = async () => ({ data: { access_token: 'new_sp_acc', expires_in: 3600 } });
    assert.equal((await callSession()).cookiesSet.spotify_session.val, 'ref_old');

    // 7. A revoked login ends the session, but a Spotify outage keeps it
    mockAxiosHandler = async () => {
        throw Object.assign(new Error('Rejected'), { response: { data: { error: 'invalid_grant' } } });
    };
    const revoked = await callSession();
    assert.equal(revoked.statusCode, 401);
    assert.ok(revoked.cookiesCleared.includes('spotify_session'));

    for (const handler of [async () => { throw new Error('Outage'); }, async () => ({ data: {} })]) {
        mockAxiosHandler = handler;
        const outage = await callSession();
        assert.equal(outage.statusCode, 502);
        assert.deepEqual(outage.cookiesCleared, []);
    }

    // 8. A login without a refresh token is refused
    mockAxiosHandler = async () => ({ data: { access_token: 'only_access' } });
    const { req: noRefReq, res: noRefRes } = createMockReqRes({
        query: { code: 'valid_code', state: 'valid_state' },
        cookies: { spotify_auth_state: 'valid_state' }
    });
    await authController.callback(noRefReq, noRefRes);
    assert.ok(noRefRes.redirectUrl.includes('error=invalid_token'));

    // 9. A cancelled login says so. Neither it nor a callback without a code contacts Spotify.
    mockAxiosHandler = async () => assert.fail('Spotify was contacted');
    for (const [query, expected] of [
        [{ error: 'access_denied' }, 'access_denied'],
        [{ error: 'server_error' }, 'invalid_token'],
        [{}, 'invalid_token']
    ]) {
        const { req, res } = createMockReqRes({
            query: { ...query, state: 'valid_state' },
            cookies: { spotify_auth_state: 'valid_state' }
        });
        await authController.callback(req, res);
        assert.equal(res.redirectUrl, `${config.FRONTEND_URI}/?error=${expected}`);
    }

    // 10. No request to Spotify can hang
    let timeout = 0;
    mockAxiosHandler = async (options) => {
        timeout = options.timeout;
        return { data: { access_token: 'acc', refresh_token: 'ref' } };
    };
    await callSession();
    assert.ok(timeout > 0);
});

test('Suite 5 — Express Auth Routes Registration', () => {
    const registeredPaths = authRoutes.stack
        .filter(layer => layer.route)
        .map(layer => layer.route.path);

    assert.ok(registeredPaths.includes('/login'));
    assert.ok(registeredPaths.includes('/callback'));
    assert.ok(registeredPaths.includes('/logout'));
    assert.ok(!registeredPaths.includes('/refresh_token'));
    assert.ok(registeredPaths.includes('/session'));
});

// Runs the real routes over HTTP with a browser-like cookie jar. Only Spotify itself is faked.
const withAuthServer = async (run) => {
    const express = require('express');
    const cookieParser = require('cookie-parser');
    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use('/', authRoutes);
    app.use('/api/auth', authRoutes);

    const server = await new Promise(resolve => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const jar = new Map();

    const request = async (path, options = {}) => {
        const cookie = [...jar.values()]
            .filter(c => path.startsWith(c.path))
            .map(c => c.pair)
            .join('; ');
        const res = await realFetch(base + path, {
            ...options,
            redirect: 'manual',
            headers: { ...(options.headers || {}), ...(cookie ? { cookie } : {}) }
        });
        for (const line of res.headers.getSetCookie()) {
            const [pair, ...attrs] = line.split('; ');
            const attr = (name) => attrs.find(a => a.startsWith(`${name}=`))?.slice(name.length + 1);
            const name = pair.split('=')[0];
            if (new Date(attr('Expires')) < new Date()) jar.delete(name);
            else jar.set(name, { pair, path: attr('Path') });
        }
        return res;
    };

    try {
        await run({ request, jar });
    } finally {
        await new Promise(resolve => server.close(resolve));
    }
};
const realFetch = global.fetch;

const startLogin = async (request) =>
    new URL((await request('/login')).headers.get('location')).searchParams.get('state');

test('Suite 6 — OAuth state: rejects missing or mismatched state without contacting Spotify', async () => {
    let exchanges = 0;
    mockAxiosHandler = async () => {
        exchanges++;
        return { data: { access_token: 'must_not_be_issued', expires_in: 3600 } };
    };

    const cases = {
        'cookie missing': async ({ request, jar }) => {
            const state = await startLogin(request);
            jar.clear();
            return `state=${state}`;
        },
        'state missing': async ({ request }) => {
            await startLogin(request);
            return '';
        },
        'both missing': async () => '',
        'state different': async ({ request }) => {
            await startLogin(request);
            return 'state=attacker_state';
        },
        'state repeated': async ({ request }) => {
            const state = await startLogin(request);
            return `state=${state}&state=${state}`;
        }
    };

    for (const [name, prepare] of Object.entries(cases)) {
        await withAuthServer(async (ctx) => {
            const query = await prepare(ctx);
            const res = await ctx.request(`/callback?code=abc&${query}`);
            assert.equal(res.headers.get('location'), `${config.FRONTEND_URI}/?error=state_mismatch`, name);
            assert.ok(!ctx.jar.has('spotify_session'), name);
            assert.equal((await ctx.request('/api/auth/session', { method: 'POST' })).status, 401, name);
        });
    }
    assert.equal(exchanges, 0);
});

test('Suite 7 — Login end to end: the page never receives or stores the refresh token', async () => {
    const { requestAccessToken, endLoginSession, removeStoredTokens } =
        await import('../../client/src/services/auth.service.js');
    const { fetchProfile } = await import('../../client/src/services/spotify.service.js');
    const originals = { fetch: global.fetch, localStorage: global.localStorage };
    const storage = new Map([['spotify_access_token', 'legacy'], ['spotify_refresh_token', 'legacy']]);
    const urls = [];
    const pageBodies = [];
    let issued = 0;
    let expired = '';
    global.localStorage = {
        getItem: (k) => storage.get(k) ?? null,
        setItem: (k, v) => storage.set(k, v),
        removeItem: (k) => storage.delete(k)
    };

    try {
        await withAuthServer(async ({ request, jar }) => {
            global.fetch = async (url, options = {}) => {
                urls.push(url);
                if (url.startsWith('/')) {
                    const res = await request(url, options);
                    pageBodies.push(await res.clone().text());
                    return res;
                }
                // Fake Spotify API: only the newest token is accepted
                const token = options.headers.Authorization.replace('Bearer ', '');
                return token === `acc_${issued}` && token !== expired
                    ? Response.json({ id: 'user_1' })
                    : Response.json({ error: { status: 401 } }, { status: 401 });
            };
            mockAxiosHandler = async ({ data }) => {
                issued++;
                assert.ok(issued === 1 || data.includes(`refresh_token=ref_${issued - 1}`), data);
                return { data: { access_token: `acc_${issued}`, refresh_token: `ref_${issued}`, expires_in: 3600 } };
            };

            // 1. Log in
            removeStoredTokens();
            const state = await startLogin(request);
            const callback = await request(`/callback?code=good&state=${state}`);
            assert.equal(callback.headers.get('location'), `${config.FRONTEND_URI}/?login=success`);
            const replay = await request(`/callback?code=good&state=${state}`);
            assert.ok(replay.headers.get('location').endsWith('error=state_mismatch'));

            // 2. Simultaneous requests share one refresh
            assert.deepEqual(await Promise.all([requestAccessToken(), requestAccessToken()]), ['acc_2', 'acc_2']);

            // 3. A reload works again, and an expired access token is replaced
            assert.equal(await requestAccessToken(), 'acc_3');
            expired = 'acc_3';
            assert.deepEqual(await Promise.all([fetchProfile(), fetchProfile()]), [{ id: 'user_1' }, { id: 'user_1' }]);
            assert.equal(issued, 4);

            // 4. Logout wins over a token request in progress
            const pending = requestAccessToken();
            await endLoginSession();
            await pending;
            assert.equal(jar.size, 0);
            await assert.rejects(requestAccessToken(), { status: 401 });
        });
        assert.equal(storage.size, 0);
        assert.ok(pageBodies.every(body => !body.includes('ref_')), pageBodies.join(' '));
        assert.ok(urls.every(url => !/acc_|ref_/.test(url)), urls.join(' '));
    } finally {
        Object.assign(global, originals);
    }
});
