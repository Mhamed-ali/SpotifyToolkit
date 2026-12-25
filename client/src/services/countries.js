import { inBatches } from '../utils/batches.js';
import { createClientLogger } from '../utils/logger.js';

/**
 * Where artists come from. Spotify does not say, so this asks Wikidata, the open database behind
 * Wikipedia, which knows the Spotify ids of many artists. A request holds those ids, and not who asks.
 */
const WIKIDATA_URL = 'https://query.wikidata.org/sparql';
const BATCH_SIZE = 250;
const TIMEOUT_MS = 30000;

/** Stands for the songs whose country is not known. */
export const UNKNOWN_COUNTRY = 'unknown';

const logger = createClientLogger('Countries');
const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });

/** The name of a country in English. Undefined for a code of something else, such as a country of the past. */
export const countryName = (code) => {
    if (code === UNKNOWN_COUNTRY) return 'Unknown country';
    return /^[A-Z]{2}$/.test(code) ? names.of(code) : undefined;
};

/**
 * The country of a band ("origin", "formed") or a person ("citizen", "born"). Someone can be a citizen of
 * several countries, and then the one they were born in counts.
 */
export const chooseCountry = (statements) => {
    const [origin, citizen, formed, born] = ['origin', 'citizen', 'formed', 'born'].map(kind => statements
        .filter(statement => statement.kind === kind && countryName(statement.code))
        .map(({ code }) => code)
        .sort());
    return origin[0] ?? citizen.find(code => born.includes(code)) ?? citizen[0] ?? formed[0] ?? born[0] ?? null;
};

const createQuery = (artistIds) => `SELECT ?id ?kind ?code WHERE {
    VALUES ?id { ${artistIds.map(id => `"${id}"`).join(' ')} }
    ?artist wdt:P1902 ?id.
    { ?artist wdt:P495 ?country. BIND("origin" AS ?kind) }
    UNION { ?artist wdt:P27 ?country. BIND("citizen" AS ?kind) }
    UNION { ?artist wdt:P740/wdt:P17 ?country. BIND("formed" AS ?kind) }
    UNION { ?artist wdt:P19/wdt:P17 ?country. BIND("born" AS ?kind) }
    ?country wdt:P297 ?code.
}`;

const askWikidata = async (artistIds) => {
    const response = await fetch(WIKIDATA_URL, {
        method: 'POST',
        headers: { Accept: 'application/sparql-results+json' },
        body: new URLSearchParams({ query: createQuery(artistIds) }),
        signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!response.ok) throw new Error(`Wikidata answered ${response.status}`);
    const statements = new Map(artistIds.map(id => [id, []]));
    (await response.json()).results.bindings.forEach(({ id, kind, code }) => {
        statements.get(id.value)?.push({ kind: kind.value, code: code.value });
    });
    return [...statements].map(([id, list]) => [id, chooseCountry(list)]);
};

/**
 * Looks up the countries of artists. Returns `{ entries, failedIds }`, where `entries` is a list of
 * `[artist id, country code]`, with null for an artist that Wikidata does not know.
 */
export const fetchCountries = async (artistIds, onProgress = null) => {
    // Only real ids may become part of the query
    const isReal = (id) => /^\w+$/.test(id);
    const ids = artistIds.filter(isReal);
    const entries = artistIds.filter(id => !isReal(id)).map(id => [id, null]);
    const failedIds = [];
    let done = 0;
    for (const batch of inBatches(ids, BATCH_SIZE)) {
        try {
            entries.push(...await askWikidata(batch));
        } catch (err) {
            logger.warn('Could not load the countries of a group of artists', err);
            failedIds.push(...batch);
        }
        done += batch.length;
        onProgress?.(done, ids.length);
    }
    return { entries, failedIds };
};

export const mainArtistId = ({ track }) => track.artists?.[0]?.id;

/** The country of the main artist of a song. `countryMap` maps artist ids to country codes. */
export const countryOf = (item, countryMap) => countryMap?.get(mainArtistId(item)) ?? UNKNOWN_COUNTRY;

/** Counts songs by the country of their main artist, as `{ code, name, count }`. The unknown ones come last. */
export const countByCountry = (tracks, countryMap) => {
    const counts = new Map();
    tracks.forEach(item => {
        const code = countryOf(item, countryMap);
        counts.set(code, (counts.get(code) || 0) + 1);
    });
    return [...counts]
        .map(([code, count]) => ({ code, name: countryName(code), count }))
        .sort((a, b) => (a.code === UNKNOWN_COUNTRY) - (b.code === UNKNOWN_COUNTRY) || b.count - a.count);
};
