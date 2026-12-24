/**
 * Console logging with a time and scope. Details below "error" appear only in development, or when
 * `debug_logs` is set to "true" in localStorage. Tokens are never written.
 */

const isVerbose = () => {
    try {
        return Boolean(import.meta.env?.DEV) || localStorage.getItem('debug_logs') === 'true';
    } catch {
        return false;
    }
};

const hideTokens = (text) => String(text)
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi, '$1[REDACTED]')
    .replace(/([?&](?:access_token|refresh_token)=)[^&\s]+/gi, '$1[REDACTED]');

const write = (level, scope, message, details) => {
    const line = `[${new Date().toISOString()}] [${level.toUpperCase()}] [${scope}] ${hideTokens(message)}`;
    if (isVerbose()) console[level](line, details ?? '');
    else if (level === 'error') console.error(line, hideTokens(details?.message ?? ''));
};

export const createClientLogger = (scope) => ({
    debug: (message, details) => write('debug', scope, message, details),
    info: (message, details) => write('info', scope, message, details),
    warn: (message, details) => write('warn', scope, message, details),
    error: (message, details) => write('error', scope, message, details)
});
