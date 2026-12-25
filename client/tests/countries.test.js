import assert from 'node:assert/strict';
import test from 'node:test';
import {
    UNKNOWN_COUNTRY, chooseCountry, countByCountry, countryName, countryOf, fetchCountries
} from '../src/services/countries.js';
import { song } from './helpers.js';

/** Answers requests to Wikidata with `answer(query)`, which returns a list of [id, kind, code], or throws. */
const withWikidata = async (t, answer) => {
    const queries = [];
    t.mock.method(globalThis, 'fetch', async (url, { body }) => {
        const query = body.get('query');
        queries.push(query);
        const rows = answer(query);
        if (!rows) return { ok: false, status: 429 };
        const bindings = rows.map(([id, kind, code]) => ({ id: { value: id }, kind: { value: kind }, code: { value: code } }));
        return { ok: true, json: async () => ({ results: { bindings } }) };
    });
    return queries;
};
const by = (artistId) => ({ track: song('s', { artists: artistId ? [{ id: artistId }, { id: 'guest' }] : [] }) });

test('Countries: what counts when Wikidata says several things', () => {
    const choose = (...pairs) => chooseCountry(pairs.map(([kind, code]) => ({ kind, code })));
    assert.equal(choose(['born', 'EG'], ['origin', 'GB']), 'GB');
    assert.equal(choose(['citizen', 'US'], ['citizen', 'LB'], ['born', 'LB']), 'LB');
    assert.equal(choose(['citizen', 'LB'], ['born', 'KW']), 'LB');
    assert.equal(choose(['formed', 'EG'], ['born', 'SA']), 'EG');
    // The same answer, in whatever order Wikidata sends it
    assert.equal(choose(['citizen', 'US'], ['citizen', 'CA']), choose(['citizen', 'CA'], ['citizen', 'US']));
    assert.equal(choose(['origin', 'not a code'], ['born', 'EG']), 'EG');
    assert.equal(choose(), null);
});

test('Countries: names in English, and none for a code that is not a country', () => {
    assert.equal(countryName('EG'), 'Egypt');
    assert.equal(countryName(UNKNOWN_COUNTRY), 'Unknown country');
    assert.equal(countryName('nonsense'), undefined);
});

test('Countries: a lookup sends the ids of artists, and only real ones', async (t) => {
    const queries = await withWikidata(t, () => [['amr', 'citizen', 'EG'], ['someone else', 'citizen', 'US']]);
    const progress = [];
    const { entries, failedIds } = await fetchCountries(['amr', 'quiet', 'bad" } DROP'], (...step) => progress.push(step));
    assert.deepEqual(Object.fromEntries(entries), { amr: 'EG', quiet: null, 'bad" } DROP': null });
    assert.deepEqual(failedIds, []);
    assert.equal(queries.length, 1);
    assert.ok(queries[0].includes('"amr" "quiet" }'));
    assert.ok(!queries[0].includes('DROP'));
    assert.deepEqual(progress, [[2, 2]]);
});

test('Countries: many artists go in groups, and a group that fails can be asked again', async (t) => {
    const ids = Array.from({ length: 600 }, (_, i) => `a${i}`);
    const queries = await withWikidata(t, query => (query.includes('"a300"') ? null : [['a0', 'origin', 'EG'], ['a599', 'origin', 'FR']]));
    const { entries, failedIds } = await fetchCountries(ids);
    assert.equal(queries.length, 3);
    assert.equal(entries.length, 350);
    assert.equal(failedIds.length, 250);
    assert.ok(failedIds.includes('a300'));
    assert.equal(new Map(entries).get('a599'), 'FR');
});

test('Countries: songs count for their main artist, with the unknown ones last', () => {
    const map = new Map([['amr', 'EG'], ['adele', 'GB'], ['guest', 'US'], ['quiet', null]]);
    assert.equal(countryOf(by('amr'), map), 'EG');
    assert.equal(countryOf(by('quiet'), map), UNKNOWN_COUNTRY);
    assert.equal(countryOf(by(null), map), UNKNOWN_COUNTRY);
    const counts = countByCountry([by('quiet'), by('quiet'), by('new'), by('adele'), by('amr'), by('amr')], map);
    assert.deepEqual(counts.map(({ name, count }) => [name, count]), [['Egypt', 2], ['United Kingdom', 1], ['Unknown country', 3]]);
});
