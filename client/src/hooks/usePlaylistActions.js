import { useCallback, useState } from 'react';
import { PLAYLIST_IDS } from '../models/Playlist';
import { saveBackup } from '../services/playlistBackups';
import {
    addMissingSongs,
    createPlaylistWithSongs,
    describeResults,
    explainError,
    moveSongs,
    removeSongs,
    replaceSongs,
    restoreBackup
} from '../services/playlistChanges';
import { savePlaylistOrder } from '../services/playlistOrder';
import { createClientLogger } from '../utils/logger';

const logger = createClientLogger('PlaylistActions');

const LONG_TOAST_MS = 12000;
const DESCRIPTION = 'Created with Spotify Toolkit';
// The newest backup is of the undo itself, so it is not the one to choose there
const TRY_UNDO_AGAIN = 'Choose Undo to try again, or find this change in Backups.';
const explainFailure = (error) => explainError(error) || 'Spotify refused the change';
const plural = (count, word) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;

/**
 * Everything that changes playlists on Spotify. One change runs at a time: `running` names it, and
 * `progress` is `{ done, total }` while songs are put in order. Each action tells the user what
 * happened, offers to undo it, and returns whether it finished.
 */
export const usePlaylistActions = ({ provider, userId, findPlaylist, store, showToast, onChanged }) => {
    const [running, setRunning] = useState(null);
    const [progress, setProgress] = useState(null);

    /** Shows what Spotify now holds. Playlists with unknown contents are loaded again. */
    const showContents = useCallback((results) => {
        results.forEach(({ playlistId, items }) => {
            const playlist = findPlaylist(playlistId);
            if (playlist) store.setContents(playlist, items);
            else store.forget([playlistId]);
        });
        onChanged();
    }, [findPlaylist, store, onChanged]);

    /**
     * Runs `action(ctx)`. `ctx.change` holds the backups it makes, which together can undo it. `toRepeat`
     * is the change that a failed undo was about.
     */
    const run = async (name, action, describeFailure, toRepeat = null) => {
        const backups = [];
        const changeId = crypto.randomUUID?.() ?? `${Date.now()}`;
        setRunning(name);
        try {
            return await action({
                provider,
                change: { id: changeId, backups },
                backup: (entry) => backups.push(saveBackup(userId, { ...entry, changeId })),
                onProgress: (done, total) => setProgress({ done, total })
            });
        } catch (err) {
            logger.error(`"${name}" failed`, err);
            showToast(`${describeFailure}: ${explainFailure(err)}.${toRepeat ? ` ${TRY_UNDO_AGAIN}` : ''}`, LONG_TOAST_MS, toRepeat);
            return false;
        } finally {
            setRunning(null);
            setProgress(null);
        }
    };

    /** Says what happened. While the message is shown, the user can undo the change. */
    const report = (ctx, text) => showToast(text, LONG_TOAST_MS, ctx.change.backups.length > 0 ? ctx.change : null);

    const describeChanges = (results, done) => {
        results.filter(r => r.error).forEach(r => logger.error(`Change to "${r.playlistName}" failed`, r.error));
        return describeResults(results, { done });
    };

    const toJobs = (groups) => groups.map(({ playlist, copies }) => ({
        playlist,
        loadedItems: store.getSongs(playlist.id),
        keys: new Set(copies.map(copy => copy._selectionKey)),
        isIncomplete: Boolean(store.problems[playlist.id])
    }));

    /** `groups` comes from planRemoval. */
    const remove = (groups) => run('remove', async (ctx) => {
        const results = await removeSongs(ctx, toJobs(groups));
        showContents(results);
        report(ctx, describeChanges(results, 'Removed').text);
        return true;
    }, 'Nothing was removed');

    /** `rows` comes from planReplacements. Replacements without a playlist to edit go to Liked Songs. */
    const replace = (rows) => run('replace', async (ctx) => {
        const jobs = new Map();
        rows.forEach(({ dead, match, playlists }) => playlists.forEach(playlist => {
            if (!jobs.has(playlist.id)) {
                jobs.set(playlist.id, { playlist, loadedItems: store.getSongs(playlist.id), swaps: new Map() });
            }
            jobs.get(playlist.id).swaps.set(dead.uri, match.track);
        }));
        const results = await replaceSongs(ctx, [...jobs.values()]);
        const contents = [...results];
        const messages = results.length > 0 ? [describeChanges(results, 'Replaced').text] : [];

        const toLike = rows.filter(row => row.playlists.length === 0).map(row => ({ track: row.match.track }));
        if (toLike.length > 0) {
            const playlist = findPlaylist(PLAYLIST_IDS.LIKED_SONGS);
            try {
                const { added, missing, items } = await addMissingSongs(ctx, { playlist, candidates: toLike, action: 'Replace', isExact: true });
                contents.push({ playlistId: playlist.id, items });
                if (added > 0) messages.push(`Added ${plural(added, 'song')} to Liked Songs.`);
                if (missing.length > 0) messages.push(`${plural(missing.length, 'song')} could not be added to Liked Songs, so try again.`);
                if (added + missing.length === 0) messages.push('Your Liked Songs already have the new version.');
            } catch (err) {
                logger.error('Could not add replacements to Liked Songs', err);
                messages.push('Could not add the replacements to Liked Songs.');
            }
        }
        showContents(contents);
        report(ctx, messages.join(' '));
        return true;
    }, 'Nothing was replaced');

    /** Adds the songs the playlist does not have yet. `action` names it in the list of backups. */
    const addTo = (playlist, candidates, action) => run('add', async (ctx) => {
        const { added, missing, error, items } = await addMissingSongs(ctx, { playlist, candidates, action });
        showContents([{ playlistId: playlist.id, items }]);
        if (missing.length > 0) {
            logger.error('Some songs could not be added', error);
            report(ctx, `Added ${plural(added, 'song')} to "${playlist.name}". ${missing.length} could not be added, so try again.`);
            return false;
        }
        const alreadyThere = candidates.length - added;
        report(ctx, added > 0
            ? `Added ${plural(added, 'song')} to "${playlist.name}".${alreadyThere > 0 ? ` ${alreadyThere.toLocaleString()} were already there or can't be added.` : ''}`
            : `"${playlist.name}" already has all of these songs. Nothing was added.`);
        return true;
    }, 'Could not add the songs');

    const asNewPlaylist = (playlist, name, count) =>
        ({ ...playlist, name, tracks: { total: count }, owner: playlist.owner || { id: userId } });

    /** Returns `{ playlist, missing }`, or false. `missing` holds the URIs of the songs that are not in it. */
    const create = (name, items) => run('create', async (ctx) => {
        const uris = [...new Set(items.map(item => item.track.uri))];
        const { playlist, added, missing, error } = await createPlaylistWithSongs(ctx, { name, description: DESCRIPTION, uris });
        onChanged();
        if (missing.length > 0) {
            logger.error('New playlist is incomplete', error);
            report(ctx, `Created "${name}", but ${missing.length} of ${uris.length} songs could not be added.`);
        } else {
            report(ctx, `Created "${name}" with ${plural(added, 'song')}.`);
        }
        return { playlist: asNewPlaylist(playlist, name, added), missing };
    }, 'Could not create the playlist');

    /**
     * Moves songs to a playlist, or to a new one when `target` is a name. `groups` comes from
     * planRemoval and says where they are taken out. Returns `{ playlist }` with the target, or false.
     */
    const move = (target, candidates, groups) => run('move', async (ctx) => {
        const isNew = typeof target === 'string';
        const playlist = isNew
            ? asNewPlaylist(await provider.createPlaylist(target, DESCRIPTION), target, 0)
            : target;
        const jobs = toJobs(groups.filter(group => group.playlist.id !== playlist.id));
        let result;
        try {
            result = await moveSongs(ctx, { playlist, candidates, jobs });
        } catch (err) {
            if (!isNew) throw err;
            logger.error('The new playlist stayed empty', err);
            report(ctx, `Nothing was moved: ${explainFailure(err)}. The new playlist "${playlist.name}" is empty, so you can delete it in Spotify.`);
            return { playlist };
        }
        const { missing, items, error, removals } = result;
        showContents([{ playlistId: playlist.id, items }, ...removals]);
        if (missing.length > 0 || !items) {
            logger.error('Songs did not arrive, so none were removed', error);
            report(ctx, `Not moved: ${missing.length > 0 ? `${plural(missing.length, 'song')} could not be added to` : 'Spotify did not confirm the songs in'} "${playlist.name}". Nothing was removed from the old place.`);
            return isNew && { playlist };
        }
        const { hasProblem, text } = describeChanges(removals, 'Moved');
        report(ctx, hasProblem ? `The songs are in "${playlist.name}" now. ${text}` : `Moved ${plural(new Set(candidates.map(item => item.track.uri)).size, 'song')} to "${playlist.name}".`);
        return { playlist: { ...playlist, tracks: { total: items.length } } };
    }, 'Nothing was moved');

    /** Saves a sort order for the whole playlist, including songs hidden by filters. */
    const saveOrder = (playlist, sortBy) => run('order', async (ctx) => {
        const result = await savePlaylistOrder({
            provider,
            playlistId: playlist.id,
            loadedItems: store.getSongs(playlist.id),
            sortBy,
            backup: (items) => ctx.backup({
                action: 'Save Order',
                playlistId: playlist.id,
                playlistName: playlist.name,
                uris: items.map(item => item?.track?.uri ?? null)
            }),
            onProgress: ctx.onProgress
        });
        showContents([{ playlistId: playlist.id, items: result.items }]);

        if (result.status === 'saved') {
            report(ctx, `Saved the new order of "${playlist.name}" on Spotify.`);
            return true;
        }
        if (result.status === 'not-fully-loaded') {
            report(ctx, `Not saved: "${playlist.name}" was not fully loaded. It is now, so check it and save again.`);
        } else {
            logger.error('Playlist order only partly saved', result.error);
            report(ctx, `"${playlist.name}" is only partly sorted. No songs were removed. Save again to finish.`);
        }
        return false;
    }, 'Not saved, nothing was changed');

    /**
     * Undoes a change from listChanges. The playlist that was changed last goes back first, and it
     * stops when songs are missing, so that undoing a move never takes them out of both playlists.
     */
    const undo = (change) => run(`undo ${change.id}`, async (ctx) => {
        const { backups } = change;
        const unordered = [];
        for (const saved of [...backups].reverse()) {
            const { missing, orderRestored, items } = await restoreBackup(ctx, saved);
            showContents([{ playlistId: saved.playlistId, items }]);
            if (missing.length > 0) {
                showToast(`${plural(missing.length, 'song')} could not be put back in "${saved.playlistName}". ${TRY_UNDO_AGAIN}`, LONG_TOAST_MS, change);
                return false;
            }
            if (orderRestored === false) unordered.push(`"${saved.playlistName}"`);
        }
        if (unordered.length > 0) {
            showToast(`The songs are back, but maybe not in their earlier order in ${unordered.join(' and ')}. ${TRY_UNDO_AGAIN}`, LONG_TOAST_MS, change);
            return false;
        }
        const names = [...new Set(backups.map(saved => `"${saved.playlistName}"`))];
        showToast(`Undone. ${names.join(' and ')} ${names.length === 1 ? 'is' : 'are'} back as before.`, 6000);
        return true;
    }, 'Could not undo all of it', change);

    return { running, progress, remove, replace, addTo, create, move, saveOrder, undo };
};
