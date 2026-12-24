const querystring = require('querystring');
const crypto = require('crypto');
const axios = require('axios');
const config = require('../config/config');
const { createLogger } = require('../utils/logger');

const logger = createLogger('SpotifyAuth');
const STATE_COOKIE_KEY = 'spotify_auth_state';
const SESSION_COOKIE_KEY = 'spotify_session';
const STATE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SPOTIFY_TIMEOUT_MS = 10 * 1000;

// Least-privilege scopes required by Spotify Toolkit
const SPOTIFY_SCOPES = [
    'user-read-private',
    'user-read-email',
    'user-library-read',
    'user-library-modify',
    'playlist-read-private',
    'playlist-read-collaborative',
    'playlist-modify-public',
    'playlist-modify-private',
    'user-top-read',
    'user-read-recently-played'
].join(' ');

const generateRandomString = (length = 16) =>
    crypto.randomBytes(length).toString('hex').slice(0, length);

const getBasicAuthHeader = () =>
    'Basic ' + Buffer.from(`${config.CLIENT_ID}:${config.CLIENT_SECRET}`).toString('base64');

// Browsers only return Secure cookies over HTTPS, so require it on both ends of the login.
const usesHttps = () =>
    [config.REDIRECT_URI, config.FRONTEND_URI].every(uri => String(uri).startsWith('https://'));

const stateCookieOptions = () => ({
    httpOnly: true,
    sameSite: 'lax', // must survive the top-level redirect back from Spotify
    secure: usesHttps()
});

// Holds the refresh token. Page scripts cannot read it, and only the auth routes receive it.
const sessionCookieOptions = () => ({
    httpOnly: true,
    sameSite: 'strict',
    secure: usesHttps(),
    path: '/api/auth'
});

const requestSpotifyToken = async (params) => {
    const { data } = await axios({
        method: 'post',
        url: 'https://accounts.spotify.com/api/token',
        data: querystring.stringify(params),
        timeout: SPOTIFY_TIMEOUT_MS,
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Authorization': getBasicAuthHeader()
        }
    });
    if (!data.access_token) {
        throw new Error('Spotify token response had no access_token');
    }
    return data;
};

const setSessionCookie = (res, refreshToken) =>
    res.cookie(SESSION_COOKIE_KEY, refreshToken, { ...sessionCookieOptions(), maxAge: SESSION_TTL_MS });

const clearSessionCookie = (res) => res.clearCookie(SESSION_COOKIE_KEY, sessionCookieOptions());

exports.login = (req, res) => {
    const state = generateRandomString(16);
    res.cookie(STATE_COOKIE_KEY, state, { ...stateCookieOptions(), maxAge: STATE_TTL_MS });

    logger.info('Redirecting user to Spotify OAuth authorization');

    res.redirect('https://accounts.spotify.com/authorize?' +
        querystring.stringify({
            response_type: 'code',
            client_id: config.CLIENT_ID,
            scope: SPOTIFY_SCOPES,
            redirect_uri: config.REDIRECT_URI,
            state: state,
            show_dialog: true
        }));
};

exports.callback = async (req, res) => {
    const { code, state, error: loginError } = req.query;
    const storedState = req.cookies ? req.cookies[STATE_COOKIE_KEY] : null;

    // Single use: a state value is spent whether or not it matches.
    res.clearCookie(STATE_COOKIE_KEY, stateCookieOptions());

    if (typeof state !== 'string' || !storedState || state !== storedState) {
        logger.warn('Spotify OAuth state mismatch detected', { hasState: Boolean(state), hasCookie: Boolean(storedState) });
        return res.redirect(`${config.FRONTEND_URI}/?` +
            querystring.stringify({ error: 'state_mismatch' }));
    }

    if (loginError === 'access_denied') {
        logger.info('The user cancelled the Spotify login');
        return res.redirect(`${config.FRONTEND_URI}/?error=access_denied`);
    }

    try {
        if (typeof code !== 'string') {
            throw new Error(`Spotify returned no login code (${loginError || 'no reason given'})`);
        }
        const { refresh_token, expires_in } = await requestSpotifyToken({
            code,
            redirect_uri: config.REDIRECT_URI,
            grant_type: 'authorization_code'
        });
        if (!refresh_token) {
            throw new Error('Spotify token response had no refresh_token');
        }
        logger.info('Spotify OAuth token exchange succeeded', { expires_in });

        setSessionCookie(res, refresh_token);
        res.redirect(`${config.FRONTEND_URI}/?login=success`);
    } catch (error) {
        logger.error('Spotify token exchange failed', error.response ? error.response.data : error);
        res.redirect(`${config.FRONTEND_URI}/?error=invalid_token`);
    }
};

/**
 * Issues a short-lived access token from the session cookie. The refresh token never leaves the server.
 */
exports.createAccessToken = async (req, res) => {
    const refreshToken = req.cookies ? req.cookies[SESSION_COOKIE_KEY] : null;
    res.set('Cache-Control', 'no-store');

    if (!refreshToken || typeof refreshToken !== 'string') {
        return res.status(401).json({ error: 'No login session' });
    }

    try {
        const { access_token, refresh_token, expires_in } = await requestSpotifyToken({
            grant_type: 'refresh_token',
            refresh_token: refreshToken
        });
        logger.info('Spotify access token issued successfully');

        // Spotify may replace the refresh token. Setting it again also extends the session.
        setSessionCookie(res, refresh_token || refreshToken);
        return res.json({ access_token, expires_in });
    } catch (error) {
        logger.error('Failed to refresh Spotify access token', error.response ? error.response.data : error);

        if (error.response?.data?.error === 'invalid_grant') {
            clearSessionCookie(res);
            return res.status(401).json({ error: 'Login session expired' });
        }
        // Spotify may be unavailable for a moment, so the session is kept.
        return res.status(502).json({ error: 'Could not reach Spotify' });
    }
};

exports.logout = (req, res) => {
    clearSessionCookie(res);
    return res.status(204).end();
};
