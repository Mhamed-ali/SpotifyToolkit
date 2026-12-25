import test from 'node:test';
import assert from 'node:assert/strict';
import { readAddress, writeAddress } from '../src/config/address.js';
import { WORKFLOWS } from '../src/config/workflows.js';

const ALL = new Set(['ALL']);

test('Addresses: every tool has one, and it leads back to the tool', () => {
    WORKFLOWS.forEach(({ id, usesScope }) => {
        assert.deepEqual(readAddress(writeAddress(id, ALL)), { workflow: id, scopeIds: usesScope ? ALL : null });
    });
    assert.equal(writeAddress('home', ALL), '');
    assert.equal(writeAddress('duplicates', ALL), '#duplicates');
});

test('Addresses: the chosen playlists are in it, for the tools that use them', () => {
    const chosen = new Set(['LIKED_SONGS', '37i9dQZF1DX']);
    assert.equal(writeAddress('songs', chosen), '#songs/LIKED_SONGS,37i9dQZF1DX');
    assert.deepEqual(readAddress('#songs/LIKED_SONGS,37i9dQZF1DX'), { workflow: 'songs', scopeIds: chosen });
    assert.equal(writeAddress('compare', chosen), '#compare');
    assert.deepEqual(readAddress('#compare/37i9dQZF1DX'), { workflow: 'compare', scopeIds: null });
    assert.deepEqual(readAddress('#songs/,'), { workflow: 'songs', scopeIds: ALL });
});

test('Addresses: those of other pages, and nonsense, are no tool', () => {
    ['#privacy', '#contact', '#nothing', '#songs2'].forEach(hash => assert.equal(readAddress(hash), null, hash));
});
