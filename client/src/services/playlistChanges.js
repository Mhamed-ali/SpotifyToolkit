import { PLAYLIST_IDS } from '../models/Playlist.js';
import { comparePlaylistTracks } from './analysis.utils.js';
import { planReorderMoves } from './playlistOrder.js';

/**
 * Every change the app makes to the songs in a playlist, except Save Order (playlistOrder.js).
 *
 * Each change re-reads the playlist first and stops if it differs from what the user saw, saves
 * a backup before writing, and reports what Spotify confirmed rather than what was asked for.
 */

const REMOVE_BATCH_SIZE = 100;
const LIKED_BATCH_SIZE = 40;
const RESTORE_ATTEMPTS = 4;

const defaultWait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const uriOf = (item) => item?.track?.uri ?? null;
const isLikedSongs = (playlistId) => playlistId === PLAYLIST_IDS.LIKED_SONGS;
// Spotify does not let apps add local files
const canBeAdded = (uri) => Boolean(uri) && !uri.startsWith('spotify:local:');
const sameSequence = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);

const countUris = (uris) => {
    const counts = new Map();
    uris.forEach(uri => counts.set(uri, (counts.get(uri) || 0) + 1));
    return counts;
};

const inBatches = (list, size) => {
    const batches = [];
    for (let i = 0; i < list.length; i += size) batches.push(list.slice(i, i + size));
    return batches;
};

/** The entries of `wanted` that `current` does not hold, counting copies. */
const subtractUris = (wanted, current) => {
    const available = countUris(current);
    return wanted.filter(uri => {
        const left = available.get(uri) || 0;
        if (left > 0) available.set(uri, left - 1);
        return left === 0;
    });
};

/** Every entry of a playlist or Liked Songs, read from Spotify now. Throws if it cannot be read fully. */
const readItems = async ({ provider }, playlistId) =>
    (await (isLikedSongs(playlistId) ? provider.fetchCompleteLikedSongs() : provider.fetchCompletePlaylist(playlistId))).items;

const readUris = async (ctx, playlistId) => (await readItems(ctx, playlistId)).map(uriOf);

/**
 * Makes sure the playlist holds every copy in `wanted`, adding the missing ones at the end.
 * After an unclear failure it reads the playlist before trying again, so nothing is added twice.
 * Returns the URIs that are still missing.
 */
const ensureSongs = async (ctx, playlistId, wanted, { checkFirst = false } = {}) => {
    const { provider, wait = defaultWait } = ctx;
    let missing = wanted;
    let error = null;

    for (let attempt = 0; attempt < RESTORE_ATTEMPTS && missing.length > 0; attempt++) {
        if (attempt > 0) await wait(1000 * attempt);
        try {
            if (checkFirst || attempt > 0) {
                missing = subtractUris(wanted, await readUris(ctx, playlistId));
                if (missing.length === 0) break;
            }
            await provider.addTracksToPlaylist(playlistId, missing);
            return { missing: [], error: null };
        } catch (err) {
            error = err;
        }
    }

    if (missing.length > 0) {
        try {
            missing = subtractUris(wanted, await readUris(ctx, playlistId));
        } catch (err) {
            error = err;
        }
    }
    return { missing, error: missing.length > 0 ? error : null };
};

/**
 * Moves songs until the playlist matches `desiredUris`. Moving cannot add or remove a song.
 * Returns the playlist as Spotify now has it, or `items: null` if it could not be read.
 */
const applyOrder = async ({ provider, onProgress }, playlistId, desiredUris) => {
    let items = null;
    try {
        const current = await provider.fetchCompletePlaylist(playlistId);
        items = current.items;

        const positions = new Map();
        items.forEach((item, i) => {
            const uri = uriOf(item);
            if (!positions.has(uri)) positions.set(uri, []);
            positions.get(uri).push(i);
        });
        const targetOrder = desiredUris.map(uri => positions.get(uri)?.shift());
        if (targetOrder.length !== items.length || targetOrder.includes(undefined)) {
            return { matches: false, items };
        }

        const moves = planReorderMoves(targetOrder);
        if (moves.length === 0) return { matches: true, items };

        items = null;
        let snapshot = current.snapshotId;
        for (let i = 0; i < moves.length; i++) {
            onProgress?.(i, moves.length);
            snapshot = await provider.movePlaylistItems(playlistId, moves[i], snapshot);
        }
        onProgress?.(moves.length, moves.length);
        items = (await provider.fetchCompletePlaylist(playlistId)).items;
        return { matches: sameSequence(items.map(uriOf), desiredUris), items };
    } catch (error) {
        return { matches: false, items, error };
    }
};

/**
 * Reads the playlist and pairs each entry the app loaded with the same entry on Spotify.
 * Returns `pairs: null` when the two differ, for example after a page failed to load.
 */
const readAndMatch = async ({ provider }, playlistId, loadedItems) => {
    const { items } = await provider.fetchCompletePlaylist(playlistId);
    // The app does not keep entries that Spotify returns without a song
    const known = items.filter(uriOf);
    const matches = sameSequence(loadedItems.map(uriOf), known.map(uriOf));
    return { items, pairs: matches ? new Map(loadedItems.map((item, i) => [item, known[i]])) : null };
};

const removeFromLikedSongs = async ({ provider, backup }, { playlist, loadedItems, keys, action }) => {
    const uris = [...new Set(loadedItems.filter(i => keys.has(i._selectionKey)).map(uriOf))];
    backup({ action, playlistId: playlist.id, playlistName: playlist.name, uris });

    const removed = new Set();
    let error = null;
    for (const batch of inBatches(uris, LIKED_BATCH_SIZE)) {
        try {
            await provider.removeTracksFromPlaylist(playlist.id, batch);
            batch.forEach(uri => removed.add(uri));
        } catch (err) {
            error = err;
            break;
        }
    }
    return {
        status: error ? 'failed' : 'done',
        changed: removed.size,
        items: loadedItems.filter(item => !removed.has(uriOf(item))),
        error
    };
};

/**
 * Spotify's delete request removes every copy of a song. When some copies are to be kept, they
 * are added back right after each batch, then moved to where they were.
 */
const removeFromPlaylist = async (ctx, { playlist, loadedItems, keys, action }) => {
    const { provider, backup } = ctx;
    const { items, pairs } = await readAndMatch(ctx, playlist.id, loadedItems);
    if (!pairs) return { status: 'changed-on-spotify', changed: 0, items };

    const unwanted = new Set(loadedItems.filter(i => keys.has(i._selectionKey)).map(i => pairs.get(i)));
    const keptUris = items.filter(item => !unwanted.has(item)).map(uriOf);
    const urisToDelete = [...new Set([...unwanted].map(uriOf))];
    backup({ action, playlistId: playlist.id, playlistName: playlist.name, uris: items.map(uriOf) });

    let error = null;
    let missing = [];
    for (const batch of inBatches(urisToDelete, REMOVE_BATCH_SIZE)) {
        const deleted = new Set(batch);
        try {
            await provider.removeTracksFromPlaylist(playlist.id, batch);
        } catch (err) {
            error = err;
        }
        // A failed delete may still have gone through, so the kept copies are checked either way
        const restored = await ensureSongs(
            ctx, playlist.id, keptUris.filter(uri => deleted.has(uri)), { checkFirst: Boolean(error) }
        );
        missing = restored.missing;
        error = error || restored.error;
        if (error || missing.length > 0) break;
    }

    const after = await applyOrder(ctx, playlist.id, keptUris);
    if (missing.length > 0) {
        return { status: 'needs-restore', changed: 0, missing, items: after.items, error };
    }
    if (error) {
        const changed = after.items ? items.length - after.items.length : 0;
        return { status: 'failed', changed, items: after.items, error };
    }
    return { status: after.matches ? 'done' : 'order-unconfirmed', changed: unwanted.size, items: after.items };
};

/**
 * Adds each replacement before deleting the song it replaces, then moves it into the old place.
 * `swaps` maps the URI of an unavailable song to its replacement track.
 */
const replaceInPlaylist = async (ctx, { playlist, loadedItems, swaps }) => {
    const { provider, backup } = ctx;
    const isLiked = isLikedSongs(playlist.id);
    let items = loadedItems;
    if (!isLiked) {
        const current = await readAndMatch(ctx, playlist.id, loadedItems);
        items = current.items;
        if (!current.pairs) return { status: 'changed-on-spotify', changed: 0, items };
    }

    const before = items.map(uriOf);
    const deadUris = [...swaps.keys()].filter(uri => before.includes(uri));
    if (deadUris.length === 0) return { status: 'done', changed: 0, items };

    const present = new Set(before);
    const urisToAdd = [];
    const desired = [];
    before.forEach(uri => {
        if (!swaps.has(uri)) {
            desired.push(uri);
            return;
        }
        const newUri = swaps.get(uri).uri;
        if (present.has(newUri)) return; // already in the playlist, or added for another copy
        present.add(newUri);
        urisToAdd.push(newUri);
        desired.push(newUri);
    });
    backup({
        action: 'Replace',
        playlistId: playlist.id,
        playlistName: playlist.name,
        uris: isLiked ? deadUris : before,
        added: urisToAdd
    });

    if (isLiked) {
        if (urisToAdd.length > 0) await provider.addTracksToPlaylist(playlist.id, urisToAdd);
    } else {
        const added = await ensureSongs(ctx, playlist.id, urisToAdd);
        if (added.missing.length > 0) return { status: 'failed', changed: 0, items: null, error: added.error };
    }

    try {
        await provider.removeTracksFromPlaylist(playlist.id, deadUris);
    } catch (error) {
        return { status: 'old-songs-left', changed: 0, items: null, error };
    }
    if (isLiked) return { status: 'done', changed: deadUris.length, items: null };

    const after = await applyOrder(ctx, playlist.id, desired);
    return { status: after.matches ? 'done' : 'order-unconfirmed', changed: deadUris.length, items: after.items };
};

/** Runs one job per playlist. A failure in one playlist is reported and does not stop the others. */
const runJobs = async (jobs, change) => {
    const results = [];
    for (const job of jobs) {
        let result;
        try {
            result = await change(job);
        } catch (error) {
            result = { status: 'failed', changed: 0, items: null, error };
        }
        results.push({ playlistId: job.playlist.id, playlistName: job.playlist.name, ...result });
    }
    return results;
};

/**
 * `ctx` is `{ provider, backup, onProgress }`. `backup(entry)` throws if it cannot save.
 * `onProgress(done, total)` counts the moves that put songs back in order, one request each.
 * Each job is `{ playlist, loadedItems, keys }`, where `keys` holds the `_selectionKey` of every
 * entry to remove. In results, `items` is the playlist's new contents, or null if unknown.
 */
export const removeSongs = (ctx, jobs, action = 'Remove') =>
    runJobs(jobs, job => (isLikedSongs(job.playlist.id) ? removeFromLikedSongs : removeFromPlaylist)(ctx, { ...job, action }));

/** Each job is `{ playlist, loadedItems, swaps }`. */
export const replaceSongs = (ctx, jobs) => runJobs(jobs, job => replaceInPlaylist(ctx, job));

/**
 * Adds the candidates that the target playlist does not already have, judged on a fresh, full read.
 * Another edition of the same song counts as already there, unless `isExact`.
 */
export const addMissingSongs = async (ctx, { playlist, candidates, action = 'Sync', isExact = false }) => {
    const items = await readItems(ctx, playlist.id);
    const present = new Set(items.map(uriOf));
    const absent = isExact
        ? candidates.filter(item => !present.has(uriOf(item)))
        : comparePlaylistTracks(candidates, items, 'diff');
    const uris = [...new Set(absent.map(uriOf).filter(canBeAdded))];
    if (uris.length === 0) return { added: 0, missing: [], items };

    ctx.backup({
        action,
        playlistId: playlist.id,
        playlistName: playlist.name,
        // Liked Songs has no order to go back to, only the songs that are about to be added
        uris: isLikedSongs(playlist.id) ? [] : items.map(uriOf),
        added: uris.filter(uri => !present.has(uri))
    });
    const { missing, error } = await ensureSongs(ctx, playlist.id, uris);
    const after = await readItems(ctx, playlist.id).catch(() => null);
    return { added: uris.length - missing.length, missing, error, items: after };
};

/**
 * Moves songs to another playlist: adds them there, and removes only those that Spotify confirms
 * the playlist now holds. `jobs` says what to remove where, as in removeSongs.
 * Returns what addMissingSongs returns, with the results of removing in `removals`.
 */
export const moveSongs = async (ctx, { playlist, candidates, jobs }) => {
    const target = await addMissingSongs(ctx, { playlist, candidates, action: 'Move', isExact: true });
    if (target.missing.length > 0 || !target.items) return { ...target, removals: [] };

    const arrived = new Set(target.items.map(uriOf));
    const safeJobs = jobs.map(job => ({
        ...job,
        keys: new Set(job.loadedItems.filter(i => job.keys.has(i._selectionKey) && arrived.has(uriOf(i))).map(i => i._selectionKey))
    }));
    return { ...target, removals: await removeSongs(ctx, safeJobs.filter(job => job.keys.size > 0), 'Move') };
};

/** Creates a playlist and fills it. The playlist is returned even if some songs could not be added. */
export const createPlaylistWithSongs = async (ctx, { name, description, uris }) => {
    const wanted = uris.filter(canBeAdded);
    const playlist = await ctx.provider.createPlaylist(name, description);
    const { missing, error } = await ensureSongs(ctx, playlist.id, wanted);
    return { playlist, added: wanted.length - missing.length, missing, error };
};

/**
 * Puts back the songs and order saved in a backup, and takes out the songs that the change had
 * added. Any other song added since then stays, at the end.
 */
export const restoreBackup = async (ctx, saved) => {
    const { provider } = ctx;
    const { playlistId, added = [] } = saved;
    if (isLikedSongs(playlistId)) {
        if (saved.uris.length > 0) await provider.addTracksToPlaylist(playlistId, saved.uris);
        if (added.length > 0) await provider.removeTracksFromPlaylist(playlistId, added);
        return { missing: [], items: null };
    }
    const wanted = saved.uris.filter(canBeAdded);
    const current = await readUris(ctx, playlistId);
    ctx.backup({
        ...saved,
        action: 'Undo',
        uris: current,
        added: [...new Set(wanted)].filter(uri => !current.includes(uri))
    });

    const { missing, error } = await ensureSongs(ctx, playlistId, wanted, { checkFirst: true });
    if (missing.length > 0) return { missing, error, items: null };

    const toTakeOut = added.filter(uri => current.includes(uri) && !saved.uris.includes(uri));
    if (toTakeOut.length > 0) await provider.removeTracksFromPlaylist(playlistId, toTakeOut);

    const now = await readUris(ctx, playlistId);
    const gone = subtractUris(saved.uris, now);
    const desired = [...subtractUris(saved.uris, gone), ...subtractUris(now, saved.uris)];
    const after = await applyOrder(ctx, playlistId, desired);
    return { missing: [], orderRestored: after.matches, items: after.items };
};

/** Why Spotify refused a request, in words for the user. May be empty. */
export const explainError = (error) => {
    if (error?.status === 403) return 'Spotify did not allow it';
    if (error?.status === 429) return 'Spotify asked the app to slow down, so wait a few minutes';
    if (error?.name === 'TimeoutError') return 'Spotify did not answer in time';
    return error?.message || '';
};

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** One message that says what really happened in each playlist. */
export const describeResults = (results, { done }) => {
    const changed = results.reduce((sum, r) => sum + r.changed, 0);
    const succeeded = results.filter(r => r.changed > 0).length;
    const problems = results.flatMap(({ status, playlistName: name, missing, error }) => {
        const reason = explainError(error);
        switch (status) {
            case 'failed': return [`"${name}" was not fully updated${reason ? ` (${reason})` : ''}.`];
            case 'changed-on-spotify': return [`"${name}" differs from what was loaded, so nothing was changed. It is reloaded now, so check it and try again.`];
            case 'needs-restore': return [`${plural(missing.length, 'song')} you kept could not be put back in "${name}". Open Backups to restore it.`];
            case 'old-songs-left': return [`Replacements were added to "${name}", but the old songs are still there.`];
            case 'order-unconfirmed': return [`"${name}" may not be in its earlier order.`];
            default: return [];
        }
    });
    const summary = changed > 0 ? `${done} ${plural(changed, 'song')} in ${plural(succeeded, 'playlist')}.` : '';
    return {
        text: [summary, ...problems].filter(Boolean).join(' ') || 'Nothing needed to change.',
        hasProblem: problems.length > 0
    };
};
