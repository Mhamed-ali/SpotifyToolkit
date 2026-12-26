import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYLIST_IDS } from '../src/models/Playlist.js';
import {
    addMissingSongs,
    createPlaylistWithSongs,
    describeResults,
    moveSongs,
    removeSongs,
    replaceSongs,
    restoreBackup
} from '../src/services/playlistChanges.js';
import { fakeSpotify, loaded, song } from './helpers.js';

// Changes to playlists must never lose, duplicate or misreport songs

const removalJob = (id, tracks, positions) => {
    const loadedItems = loaded(id, tracks);
    return { playlist: { id, name: id }, loadedItems, keys: new Set(positions.map(p => loadedItems[p]._selectionKey)) };
};

test('Remove: the kept copy of a duplicate survives in its place, and a backup comes first', async () => {
    const tracks = [song('a'), song('b'), song('a'), song('c'), song('d')];
    const spotify = fakeSpotify({ p: tracks });
    const [result] = await removeSongs(spotify.ctx, [removalJob('p', tracks, [2, 3])]);
    assert.equal(result.status, 'done');
    assert.equal(result.changed, 2);
    assert.deepEqual(spotify.ids('p'), ['a', 'b', 'd']);
    assert.deepEqual(spotify.backups[0].uris, tracks.map(t => t.uri));
});

test('Remove: a kept copy survives any single lost or refused request', async () => {
    const tracks = [song('a'), song('b'), song('a'), song('c')];
    for (const failure of ['refused', 'lost']) {
        for (let failing = 0; failing < 4; failing++) {
            const spotify = fakeSpotify({ p: tracks }, call => (call.index === failing ? failure : null));
            const [result] = await removeSongs(spotify.ctx, [removalJob('p', tracks, [2])]);
            const left = spotify.ids('p');
            assert.ok(left.filter(id => id === 'a').length >= 1, `${failure} at ${failing}`);
            assert.ok(left.includes('b') && left.includes('c'));
            assert.equal(result.changed, tracks.length - left.length, `${failure} at ${failing} is reported truthfully`);
        }
    }
});

test('Remove: says so when a kept copy cannot be put back, and Backups restores it', async () => {
    const tracks = [song('a'), song('b'), song('a')];
    let addWorks = false;
    const spotify = fakeSpotify({ p: tracks }, call => (call.name === 'add' && !addWorks ? 'refused' : null));
    const results = await removeSongs(spotify.ctx, [removalJob('p', tracks, [2])]);
    assert.equal(results[0].status, 'needs-restore');
    assert.match(describeResults(results, { done: 'Removed' }).text, /1 song you kept could not be put back.*Backups/);

    addWorks = true;
    const restored = await restoreBackup(spotify.ctx, { ...spotify.backups[0] });
    assert.deepEqual(restored.missing, []);
    assert.deepEqual(spotify.ids('p'), ['a', 'b', 'a']);
});

test('Remove: a refused or outdated playlist is untouched and not reported as removed', async () => {
    const tracks = [song('a'), song('b')];
    const refused = fakeSpotify({ p: tracks, q: tracks }, call => (call.name === 'delete' && call.playlistId === 'p' ? 'refused' : null));
    const results = await removeSongs(refused.ctx, [removalJob('p', tracks, [0]), removalJob('q', tracks, [0])]);
    assert.deepEqual(results.map(r => [r.status, r.changed]), [['failed', 0], ['done', 1]]);
    const { text, hasProblem } = describeResults(results, { done: 'Removed' });
    assert.equal(hasProblem, true);
    assert.match(text, /^Removed 1 song in 1 playlist\. "p" was not fully updated \(Spotify did not allow it\)/);

    // The app loaded only part of the playlist
    const partial = fakeSpotify({ p: tracks });
    const [outdated] = await removeSongs(partial.ctx, [removalJob('p', tracks.slice(0, 1), [0])]);
    assert.equal(outdated.status, 'changed-on-spotify');
    assert.equal(partial.calls.length, 0);
});

test('Nothing is written when the backup cannot be saved', async () => {
    const tracks = [song('a'), song('b')];
    const spotify = fakeSpotify({ p: tracks, [PLAYLIST_IDS.LIKED_SONGS]: tracks });
    spotify.ctx.backup = () => { throw new Error('No room'); };
    const swaps = new Map([[song('a').uri, song('new')]]);
    for (const id of ['p', PLAYLIST_IDS.LIKED_SONGS]) {
        const removal = await removeSongs(spotify.ctx, [removalJob(id, tracks, [0])]);
        const replacement = await replaceSongs(spotify.ctx, [{ playlist: { id, name: id }, loadedItems: loaded(id, tracks), swaps }]);
        assert.equal(removal[0].status, 'failed');
        assert.equal(replacement[0].status, 'failed');
    }
    await assert.rejects(addMissingSongs(spotify.ctx, { playlist: { id: 'p', name: 'p' }, candidates: loaded('x', [song('z')]) }), /No room/);
    assert.equal(spotify.calls.length, 0);
});

test('Remove from Liked Songs counts only the batches Spotify accepted', async () => {
    const liked = PLAYLIST_IDS.LIKED_SONGS;
    const tracks = Array.from({ length: 90 }, (_, i) => song(`l${i}`));
    const spotify = fakeSpotify({ [liked]: tracks }, call => (call.index === 1 ? 'refused' : null));
    const [result] = await removeSongs(spotify.ctx, [removalJob(liked, tracks, tracks.map((_, i) => i))]);
    assert.equal(result.status, 'failed');
    assert.equal(result.changed, 40);
    assert.equal(result.items.length, 50);
    assert.equal(spotify.ids(liked).length, 50);
});

test('Replace: takes the old place, and never deletes when the new song was not added', async () => {
    const tracks = [song('a'), song('dead'), song('b')];
    const job = () => ({
        playlist: { id: 'p', name: 'p' },
        loadedItems: loaded('p', tracks),
        swaps: new Map([[song('dead').uri, song('new')]])
    });
    const working = fakeSpotify({ p: tracks });
    const [done] = await replaceSongs(working.ctx, [job()]);
    assert.equal(done.status, 'done');
    assert.deepEqual(working.ids('p'), ['a', 'new', 'b']);

    const refused = fakeSpotify({ p: tracks }, call => (call.name === 'add' ? 'refused' : null));
    const [failed] = await replaceSongs(refused.ctx, [job()]);
    assert.equal(failed.status, 'failed');
    assert.deepEqual(refused.ids('p'), ['a', 'dead', 'b']);
});

test('Remove from Liked Songs: a list that did not load completely is not taken for all of them', async () => {
    const tracks = [song('a'), song('b'), song('c')];
    const spotify = fakeSpotify({ [PLAYLIST_IDS.LIKED_SONGS]: tracks });
    const job = removalJob(PLAYLIST_IDS.LIKED_SONGS, tracks.slice(0, 2), [0]);
    const [result] = await removeSongs(spotify.ctx, [{ ...job, isIncomplete: true }]);
    assert.equal(result.changed, 1);
    assert.equal(result.items, null, 'unknown, so that the app loads them again');
});

test('Replace: in Liked Songs the new song is liked first, and in a playlist a refused delete leaves both', async () => {
    const liked = PLAYLIST_IDS.LIKED_SONGS;
    const tracks = [song('a'), song('dead'), song('b')];
    const swaps = new Map([[song('dead').uri, song('new')]]);
    const job = (id) => ({ playlist: { id, name: id }, loadedItems: loaded(id, tracks), swaps });

    const inLiked = fakeSpotify({ [liked]: tracks });
    const [done] = await replaceSongs(inLiked.ctx, [job(liked)]);
    assert.deepEqual([done.status, done.changed], ['done', 1]);
    assert.deepEqual(inLiked.ids(liked), ['a', 'b', 'new']);
    assert.deepEqual(inLiked.calls.map(call => call.name), ['add', 'delete']);
    await restoreBackup(inLiked.ctx, inLiked.backups[0]);
    assert.deepEqual(inLiked.ids(liked).sort(), ['a', 'b', 'dead']);

    for (const id of [liked, 'p']) {
        const refused = fakeSpotify({ [id]: tracks }, call => (call.name === 'delete' ? 'refused' : null));
        const results = await replaceSongs(refused.ctx, [job(id)]);
        assert.equal(results[0].status, 'old-songs-left');
        assert.deepEqual(refused.ids(id), ['a', 'dead', 'b', 'new']);
        assert.match(describeResults(results, { done: 'Replaced' }).text, /the old songs are still there/);
    }
});

test('Sync: judges what is missing on a full read, and a lost answer adds nothing twice', async () => {
    const all = Array.from({ length: 5 }, (_, i) => song(`s${i}`));
    const candidates = loaded('a', all);
    const spotify = fakeSpotify({ p: all.slice(0, 3) }, call => (call.index === 0 ? 'lost' : null));
    const result = await addMissingSongs(spotify.ctx, { playlist: { id: 'p', name: 'p' }, candidates });
    assert.equal(result.added, 2);
    assert.deepEqual(spotify.ids('p'), ['s0', 's1', 's2', 's3', 's4']);
    assert.equal((await addMissingSongs(spotify.ctx, { playlist: { id: 'p', name: 'p' }, candidates })).added, 0);
});

test('Create: reports the songs that could not be added', async () => {
    const spotify = fakeSpotify({ p: [] }, call => (call.name === 'add' ? 'refused' : null));
    const result = await createPlaylistWithSongs(spotify.ctx, { name: 'New', uris: [song('a').uri] });
    assert.equal(result.playlist.id, 'created');
    assert.equal(result.added, 0);
    assert.equal(result.missing.length, 1);
});

test('Create: songs count as missing when Spotify refuses them and cannot be asked again', async () => {
    const spotify = fakeSpotify({ p: [] }, () => 'refused');
    const uris = [song('a').uri, song('b').uri];
    const result = await createPlaylistWithSongs(spotify.ctx, { name: 'New', uris });
    assert.deepEqual([result.added, result.missing], [0, uris]);
});

test('Restore: reports each move, and a second run finishes an interrupted order', async () => {
    const all = Array.from({ length: 12 }, (_, i) => song(`r${i}`));
    let failAfter = 2;
    const spotify = fakeSpotify({ p: all.filter((_, i) => i % 2 === 0) }, call =>
        (call.name === 'move' && failAfter-- <= 0 ? 'refused' : null));
    const progress = [];
    spotify.ctx.onProgress = (done, total) => progress.push([done, total]);
    const saved = { action: 'Remove', playlistId: 'p', playlistName: 'p', uris: all.map(t => t.uri) };

    const interrupted = await restoreBackup(spotify.ctx, saved);
    assert.deepEqual(interrupted.missing, []);
    assert.equal(interrupted.orderRestored, false);
    assert.equal(spotify.ids('p').length, 12);

    failAfter = Infinity;
    progress.length = 0;
    const finished = await restoreBackup(spotify.ctx, saved);
    assert.equal(finished.orderRestored, true);
    assert.deepEqual(spotify.ids('p'), all.map(t => t.id));
    const total = progress[0][1];
    assert.deepEqual(progress, Array.from({ length: total + 1 }, (_, i) => [i, total]));
});

test('Add songs: to Liked Songs too, and Undo takes out only what was added', async () => {
    const liked = PLAYLIST_IDS.LIKED_SONGS;
    const spotify = fakeSpotify({ [liked]: [song('a')], p: [song('x'), song('y')] });
    const candidates = loaded('elsewhere', [song('a'), song('b')]);
    const result = await addMissingSongs(spotify.ctx, { playlist: { id: liked, name: 'Liked Songs' }, candidates });
    assert.equal(result.added, 1);
    assert.deepEqual(spotify.ids(liked), ['a', 'b']);
    await restoreBackup(spotify.ctx, spotify.backups[0]);
    assert.deepEqual(spotify.ids(liked), ['a']);

    await addMissingSongs(spotify.ctx, { playlist: { id: 'p', name: 'p' }, candidates });
    const [, backup] = spotify.backups;
    // Added in the Spotify app since then, so it is not part of what is undone
    await spotify.ctx.provider.addTracksToPlaylist('p', ['spotify:track:later']);
    const undone = await restoreBackup(spotify.ctx, backup);
    assert.equal(undone.orderRestored, true);
    assert.deepEqual(spotify.ids('p'), ['x', 'y', 'later']);
});

test('Undo: the unavailable song comes back in its place, and its replacement goes', async () => {
    const all = ['a', 'dead', 'c'].map(id => song(id));
    const spotify = fakeSpotify({ p: all });
    const swaps = new Map([['spotify:track:dead', song('new')]]);
    await replaceSongs(spotify.ctx, [{ playlist: { id: 'p', name: 'p' }, loadedItems: loaded('p', all), swaps }]);
    assert.deepEqual(spotify.ids('p'), ['a', 'new', 'c']);
    await restoreBackup(spotify.ctx, spotify.backups[0]);
    assert.deepEqual(spotify.ids('p'), ['a', 'dead', 'c']);
});

const moveJob = (id, tracks, picked) => {
    const loadedItems = loaded(id, tracks);
    return {
        playlist: { id, name: id },
        loadedItems,
        keys: new Set(loadedItems.filter(i => picked.includes(i.track.id)).map(i => i._selectionKey))
    };
};

test('Move: the songs leave the old playlist only once the new one has them', async () => {
    const from = ['a', 'b', 'c'].map(id => song(id));
    const spotify = fakeSpotify({ from, to: [song('x'), song('b')] });
    const job = moveJob('from', from, ['a', 'b']);
    const move = () => moveSongs(spotify.ctx, {
        playlist: { id: 'to', name: 'to' },
        candidates: job.loadedItems.filter(i => job.keys.has(i._selectionKey)),
        jobs: [job]
    });
    const result = await move();
    assert.deepEqual([spotify.ids('from'), spotify.ids('to')], [['c'], ['x', 'b', 'a']]);
    assert.deepEqual([result.added, result.removals[0].status], [1, 'done']);
    assert.deepEqual(spotify.backups.map(b => [b.action, b.playlistId]), [['Move', 'to'], ['Move', 'from']]);

    // Undo goes backwards, so that no song is ever in neither playlist
    for (const backup of [...spotify.backups].reverse()) await restoreBackup(spotify.ctx, backup);
    assert.deepEqual([spotify.ids('from'), spotify.ids('to')], [['a', 'b', 'c'], ['x', 'b']]);
});

test('Move: nothing is removed when the songs did not arrive, or that cannot be confirmed', async () => {
    const from = ['a', 'b'].map(id => song(id));
    for (const fail of [
        call => (call.name === 'add' ? 'refused' : null),
        call => (call.name === 'read' && call.playlistId === 'to' && call.after > 0 ? 'refused' : null)
    ]) {
        const spotify = fakeSpotify({ from, to: [] }, fail);
        const job = moveJob('from', from, ['a', 'b']);
        const result = await moveSongs(spotify.ctx, {
            playlist: { id: 'to', name: 'to' }, candidates: job.loadedItems, jobs: [job]
        });
        assert.deepEqual(spotify.ids('from'), ['a', 'b']);
        assert.deepEqual(result.removals, []);
    }
});

test('Move: another edition in the new playlist does not count as the same song', async () => {
    const from = [song('a', { name: 'Yellow', artists: [{ name: 'Coldplay' }] })];
    const to = [song('a2', { name: 'Yellow', artists: [{ name: 'Coldplay' }] })];
    const spotify = fakeSpotify({ from, to });
    const job = moveJob('from', from, ['a']);
    await moveSongs(spotify.ctx, { playlist: { id: 'to', name: 'to' }, candidates: job.loadedItems, jobs: [job] });
    assert.deepEqual([spotify.ids('from'), spotify.ids('to')], [[], ['a2', 'a']]);
});

test('Add songs: nothing is written when the target cannot be read, and local files are left out', async () => {
    const unreadable = fakeSpotify({ p: [song('a')] }, call => (call.name === 'read' ? 'refused' : null));
    await assert.rejects(addMissingSongs(unreadable.ctx, { playlist: { id: 'p', name: 'p' }, candidates: loaded('x', [song('b')]) }));
    assert.equal(unreadable.calls.length, 0);

    const spotify = fakeSpotify({ p: [song('a')] });
    const local = song('l', { uri: 'spotify:local:a:b:c:1', is_local: true });
    const result = await addMissingSongs(spotify.ctx, {
        playlist: { id: 'p', name: 'p' }, candidates: loaded('x', [local, song('b')]), action: 'Add Songs'
    });
    assert.equal(result.added, 1);
    assert.equal(spotify.backups[0].action, 'Add Songs');
    assert.deepEqual(spotify.ids('p'), ['a', 'b']);
});
