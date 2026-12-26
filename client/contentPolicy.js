import { createHash } from 'node:crypto';

/** What the page may load, and from where. Anything else, such as a script that somebody slipped in, is refused. */
const POLICY = {
    'default-src': "'self'",
    'script-src': "'self'",
    // Covers and photos come from many addresses, which Spotify changes
    'img-src': "'self' data: https:",
    'connect-src': "'self' https://api.spotify.com https://query.wikidata.org https://api.web3forms.com",
    'frame-src': 'https://open.spotify.com',
    'object-src': "'none'",
    'base-uri': "'none'"
};

const hashOf = (script) => `'sha256-${createHash('sha256').update(script.replaceAll('\r\n', '\n')).digest('base64')}'`;

/**
 * Writes the policy into index.html, with the scripts that stand in it. Only in a build, because the
 * development server adds scripts of its own.
 */
export const contentPolicy = () => ({
    name: 'content-policy',
    apply: 'build',
    transformIndexHtml: {
        order: 'post',
        handler: (html) => {
            const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, script]) => hashOf(script));
            const content = Object.entries({ ...POLICY, 'script-src': [POLICY['script-src'], ...scripts].join(' ') })
                .map(([name, sources]) => `${name} ${sources}`).join('; ');
            // Before the first script, because it counts from there on
            return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content }, injectTo: 'head-prepend' }];
        }
    }
});
