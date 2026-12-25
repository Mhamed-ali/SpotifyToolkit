import test from 'node:test';
import assert from 'node:assert/strict';
import { exportBackups, importBackups, listBackups, listChanges, saveBackup } from '../src/services/playlistBackups.js';
import { memoryStorage } from './helpers.js';

const entry = (n) => ({ action: 'Remove', playlistId: 'p', playlistName: `P${n}`, uris: ['spotify:track:a', null] });

test('Backups: newest first, one list per user, older ones make room, and a full browser is an error', () => {
    const roomy = memoryStorage();
    for (let i = 0; i < 45; i++) saveBackup('me', entry(i), roomy);
    assert.equal(listBackups('me', roomy).length, 40);
    assert.equal(listBackups('me', roomy)[0].playlistName, 'P44');
    assert.equal(new Set(listBackups('me', roomy).map(b => b.id)).size, 40);
    assert.deepEqual(listBackups('other', roomy), []);

    const small = memoryStorage(400);
    for (let i = 0; i < 5; i++) saveBackup('me', entry(i), small);
    assert.equal(listBackups('me', small)[0].playlistName, 'P4');
    assert.throws(() => saveBackup('me', entry(0), memoryStorage(10)), /could not be saved/);
    assert.throws(() => saveBackup(undefined, entry(0), roomy), /profile/);
});

test('Changes: backups of one change belong together, in the order they were made', () => {
    const storage = memoryStorage();
    saveBackup('me', entry(1), storage); // from a version without changes
    saveBackup('me', { ...entry(2), action: 'Move', changeId: 'move' }, storage);
    saveBackup('me', { ...entry(3), action: 'Move', changeId: 'move' }, storage);
    saveBackup('me', { ...entry(4), changeId: 'other' }, storage);

    const changes = listChanges('me', storage);
    assert.deepEqual(changes.map(change => change.action), ['Remove', 'Move', 'Remove']);
    assert.deepEqual(changes.map(change => change.backups.map(b => b.playlistName)), [['P4'], ['P2', 'P3'], ['P1']]);
    assert.deepEqual(listChanges('other', storage), []);
});

test('Backup files: move to another browser, and loading one twice adds nothing', () => {
    const [first, second] = [memoryStorage(), memoryStorage()];
    saveBackup('me', entry(1), first);
    saveBackup('me', entry(2), first);
    const file = exportBackups('me', first);

    assert.deepEqual(importBackups('me', file, second), { added: 2, dropped: 0 });
    assert.deepEqual(listBackups('me', second), listBackups('me', first));
    assert.deepEqual(importBackups('me', file, second), { added: 0, dropped: 0 });

    // A backup made here before the change stays, and the newest are first
    saveBackup('me', entry(3), first);
    assert.deepEqual(importBackups('me', file, first), { added: 0, dropped: 0 });
    assert.equal(listBackups('me', first)[0].playlistName, 'P3');
});

test('Backup files: other files, other accounts and made-up ids are refused, and nothing changes', () => {
    const storage = memoryStorage();
    saveBackup('me', entry(1), storage);
    const before = listBackups('me', storage);
    const file = JSON.parse(exportBackups('me', storage));
    const altered = (change) => JSON.stringify({ ...file, backups: [{ ...file.backups[0], id: 'new', ...change }] });

    ['', 'not json', '[]', '{"type":"other","backups":[]}', altered({ playlistId: '../me' }), altered({ uris: 'x' }),
        altered({ uris: ['https://example.com'] }), altered({ at: 'never' }), altered({ playlistName: { a: 1 } })
    ].forEach(text => assert.throws(() => importBackups('me', text, storage), /not a backup file/, text));
    assert.throws(() => importBackups('someone else', JSON.stringify(file), storage), /another Spotify account/);
    assert.deepEqual(listBackups('me', storage), before);
});

test('Backups: damaged storage counts as no backups, and new ones can be saved again', () => {
    for (const damaged of ['{"half', '"text"', '{}', 'null']) {
        const storage = memoryStorage();
        storage.setItem('toolkit_backups_me', damaged);
        assert.deepEqual(listBackups('me', storage), [], damaged);
        assert.deepEqual(listChanges('me', storage), [], damaged);
        saveBackup('me', entry(1), storage);
        assert.equal(listBackups('me', storage).length, 1, damaged);
    }
});

test('Backups: one change keeps the backups of all its playlists', () => {
    const change = (storage, count) => {
        for (let i = 0; i < count; i++) saveBackup('me', { ...entry(i), changeId: 'one' }, storage);
        return listChanges('me', storage)[0].backups.length;
    };
    assert.equal(change(memoryStorage(), 50), 50, 'more than 40 playlists');
    // When there is no room for all of them, the change has to stop instead of going on without
    assert.throws(() => change(memoryStorage(1000), 8), /could not be saved/, 'full storage');
});

test('Backups: older changes go as a whole, because undoing half of a move loses songs', () => {
    const move = (storage, id) => [1, 2, 3].forEach(n => saveBackup('me', { ...entry(n), action: 'Move', changeId: id }, storage));
    const sizes = (storage) => listChanges('me', storage).map(change => change.backups.length);

    const roomy = memoryStorage();
    for (let i = 0; i < 45; i++) move(roomy, `move ${i}`);
    assert.deepEqual(sizes(roomy), Array(40).fill(3), 'the last 40 changes');

    const small = memoryStorage(1500);
    for (let i = 0; i < 6; i++) move(small, `move ${i}`);
    assert.ok(sizes(small).length > 1);
    assert.ok(sizes(small).every(size => size === 3), `full storage: ${sizes(small)}`);
});

test('Backups: leave room in the browser for smart playlists and settings', () => {
    const storage = memoryStorage(5_000_000);
    const uris = Array.from({ length: 10_000 }, (_, i) => `spotify:track:${String(i).padStart(22, '0')}`);
    for (let i = 0; i < 15; i++) saveBackup('me', { ...entry(i), uris }, storage);
    assert.ok(listBackups('me', storage).length > 5);
    storage.setItem('toolkit_smart_me', 'x'.repeat(500_000));
});

test('Backup files: a playlist with an episode of a podcast can be loaded again', () => {
    const storage = memoryStorage();
    saveBackup('me', { ...entry(1), added: ['spotify:episode:e1'] }, storage);
    assert.deepEqual(importBackups('me', exportBackups('me', storage), memoryStorage()), { added: 1, dropped: 0 });
});
