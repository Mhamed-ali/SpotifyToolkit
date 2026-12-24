const SESSION_TIMEOUT_MS = 15000;

// The refresh token stays in an HttpOnly cookie. The access token is only ever held here, in memory.
let accessToken = null;
let sessionRequest = null;
const sessionEndedListeners = new Set();

const requestSession = async () => {
    const res = await fetch('/api/auth/session', {
        method: 'POST',
        credentials: 'same-origin',
        signal: AbortSignal.timeout(SESSION_TIMEOUT_MS)
    });
    if (!res.ok) {
        throw Object.assign(new Error(`Login session request failed (${res.status})`), { status: res.status });
    }
    const { access_token: token } = await res.json();
    if (!token) throw new Error('Login session had no access token');
    return token;
};

/** Asks the server for an access token. Simultaneous callers share one request. */
export const requestAccessToken = () => {
    if (!sessionRequest) {
        sessionRequest = requestSession()
            .then(token => {
                accessToken = token;
                return token;
            })
            .finally(() => {
                sessionRequest = null;
            });
    }
    return sessionRequest;
};

/** The current token, or null when nobody is logged in. */
export const getAccessToken = () => accessToken;

/**
 * Gets a token to use instead of one that Spotify rejected. Tokens last an hour, so a long job
 * meets this midway. If another request already renewed the token, that one is used.
 */
export const renewAccessToken = async (rejectedToken) => {
    if (accessToken !== rejectedToken) return accessToken;
    try {
        return await requestAccessToken();
    } catch (err) {
        if (err.status === 401 && accessToken) {
            accessToken = null;
            sessionEndedListeners.forEach(listener => listener());
        }
        throw err;
    }
};

/** Calls `listener` when the login has ended and only a new login can help. Returns an unsubscribe function. */
export const onSessionEnded = (listener) => {
    sessionEndedListeners.add(listener);
    return () => sessionEndedListeners.delete(listener);
};

/**
 * Ends the login on the server. Waits for a token request in progress, because its response
 * would otherwise set the cookie again.
 */
export const endLoginSession = async () => {
    await sessionRequest?.catch(() => {});
    accessToken = null;
    const res = await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    if (!res.ok) throw new Error(`Logout request failed (${res.status})`);
};

/** Deletes tokens that earlier versions of the app saved in the browser. */
export const removeStoredTokens = () => {
    localStorage.removeItem('spotify_access_token');
    localStorage.removeItem('spotify_refresh_token');
};
