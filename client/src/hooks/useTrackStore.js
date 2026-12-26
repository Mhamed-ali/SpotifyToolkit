import { useCallback, useMemo, useRef, useState } from 'react';
import { isLikedSongs } from '../models/Playlist';
import { needsPlayabilityCheck } from '../services/analysis.utils';
import { forgetEverything, forgetSongs, readPlayability, readSongs, writePlayability, writeSongs } from '../services/songCache';
import { extractReleaseYear } from '../utils/formatters';
import { createClientLogger } from '../utils/logger';

const logger = createClientLogger('TrackStore');

/** Adds what the app needs to a song: its playlist, its place there, year, date added, and a key that is unique per copy. */
export const enrichTrack = (item, playlist, index, isPlayable) => ({
    ...item,
    track: { ...item.track, is_playable: item.track.is_playable ?? isPlayable },
    sourcePlaylist: playlist,
    _place: index,
    _releaseYear: parseInt(extractReleaseYear(item.track.album?.release_date), 10) || 0,
    _addedAtMs: Date.parse(item.added_at) || 0,
    _selectionKey: `${playlist.id}::${item.track.uri}::${index}`
});

/** Spotify returns entries without a song when it no longer has it. The app leaves those out. */
const hasSong = (item) => Boolean(item?.track?.uri);

/**
 * Loads all songs of a playlist, or takes them from an earlier visit if they did not change since.
 * Spotify gives a playlist a new `snapshot_id` with every change. Liked Songs has none, so there the
 * newest songs and the total are compared.
 */
const fetchSongs = async (provider, playlist, onProgress) => {
    const known = await readSongs(playlist.id);
    if (isLikedSongs(playlist)) return provider.fetchAllTracksForPlaylist(playlist.id, onProgress, known);
    const isUnchanged = known && known.version === playlist.snapshot_id && known.total === playlist.tracks?.total;
    return isUnchanged ? { ...known, missing: 0, isKnown: true } : provider.fetchAllTracksForPlaylist(playlist.id, onProgress);
};

/** Remembers songs for the next visit, unless the playlist changed while they were loading. */
const rememberSongs = (playlist, { items, total, missing, isKnown }) => {
    const { id, snapshot_id: version } = playlist;
    if (isKnown || missing > 0 || (!isLikedSongs(playlist) && (!version || total !== playlist.tracks?.total))) return;
    writeSongs(id, { version, total, items });
};

/**
 * The songs of every playlist loaded so far, so that switching between playlists is instant.
 * - `songs`: playlist id -> its songs
 * - `problems`: playlist id -> `{ name, kind, missing }` for playlists that did not load fully, where
 *   `kind` is 'no-access' (Spotify does not let this app read it), 'failed' or 'partial'
 * - `totals`: playlist id -> how many entries it has on Spotify, once that is known from loading it
 * - `progress`: playlist id -> `{ loaded, total }` while it is loading
 * - `uncheckedIds`: songs that may not play, for which Spotify could not be asked. They look like normal
 *   songs until `checkAgain` gets an answer
 */
export const useTrackStore = (provider) => {
    const [songs, setSongs] = useState({});
    const [problems, setProblems] = useState({});
    const [totals, setTotals] = useState({});
    const [progress, setProgress] = useState({});
    const [uncheckedIds, setUncheckedIds] = useState(() => new Set());
    // The same songs, for work that started before the latest change
    const songsRef = useRef(songs);
    const loadsRef = useRef(new Map());
    const playabilityRef = useRef(new Map());

    const change = useCallback((next) => {
        songsRef.current = next;
        setSongs(next);
    }, []);

    const enrichAll = useCallback((items, playlist) => {
        const source = {
            id: playlist.id,
            name: playlist.name,
            owner: playlist.owner,
            collaborative: playlist.collaborative
        };
        return items.filter(hasSong).map((item, idx) =>
            enrichTrack(item, source, idx, playabilityRef.current.get(item.track.id)));
    }, []);

    const checkPlayability = useCallback(async (items) => {
        const known = playabilityRef.current;
        const ids = [...new Set(items
            .map(item => item?.track)
            .filter(track => needsPlayabilityCheck(track) && !known.has(track.id))
            .map(track => track.id))];
        if (ids.length === 0) return;
        const answers = await provider.fetchPlayability(ids);
        const earlier = await readPlayability();
        // Cleared meanwhile, for example by a logout
        if (known !== playabilityRef.current) return;
        answers.forEach((isPlayable, id) => known.set(id, isPlayable));
        const failed = ids.filter(id => !answers.has(id));
        // What Spotify said on an earlier visit is better than nothing
        failed.filter(id => earlier.has(id)).forEach(id => known.set(id, earlier.get(id)));
        if (answers.size > 0) writePlayability(new Map([...earlier, ...answers]));
        setUncheckedIds(prev => new Set([...[...prev].filter(id => !known.has(id)), ...failed.filter(id => !known.has(id))]));
    }, [provider]);

    /** Asks Spotify again about the songs in `uncheckedIds`. */
    const checkAgain = useCallback(async () => {
        await checkPlayability(Object.values(songsRef.current).flat());
        const known = playabilityRef.current;
        const withAnswer = (item) => (needsPlayabilityCheck(item.track) && known.has(item.track.id)
            ? { ...item, track: { ...item.track, is_playable: known.get(item.track.id) } }
            : item);
        change(Object.fromEntries(Object.entries(songsRef.current).map(([id, list]) => [id, list.map(withAnswer)])));
    }, [checkPlayability, change]);

    /** Loads a playlist unless it is loaded or loading. Failures are kept in `problems`. */
    const load = useCallback((playlist) => {
        const { id, name } = playlist;
        if (songsRef.current[id] || loadsRef.current.has(id)) return;
        const loadId = Symbol(id);
        loadsRef.current.set(id, loadId);
        // False after the store was cleared or the playlist changed, when this answer is out of date
        const isCurrent = () => loadsRef.current.get(id) === loadId;

        const run = async () => {
            let answer = { items: [] };
            let problem = null;
            try {
                answer = await fetchSongs(provider, playlist, (loaded, total) => {
                    if (isCurrent()) setProgress(prev => ({ ...prev, [id]: { loaded, total } }));
                });
                if (answer.missing > 0) problem = { name, kind: 'partial', missing: answer.missing };
                await checkPlayability(answer.items);
            } catch (err) {
                logger.warn(`Could not load "${name}"`, err);
                problem = { name, kind: [403, 404].includes(err?.status) ? 'no-access' : 'failed' };
            }
            if (!isCurrent()) return;
            const { items, total } = answer;
            if (total !== undefined) rememberSongs(playlist, answer);
            loadsRef.current.delete(id);
            setProgress(({ [id]: _, ...rest }) => rest);
            setProblems(({ [id]: _, ...rest }) => (problem ? { ...rest, [id]: problem } : rest));
            if (total !== undefined) setTotals(prev => ({ ...prev, [id]: total }));
            change({ ...songsRef.current, [id]: enrichAll(items, playlist) });
        };
        run();
    }, [provider, change, enrichAll, checkPlayability]);

    /** Forgets playlists, so that they are loaded again. */
    const forget = useCallback((ids) => {
        forgetSongs(ids);
        const without = (map) => Object.fromEntries(Object.entries(map).filter(([id]) => !ids.includes(id)));
        ids.forEach(id => loadsRef.current.delete(id));
        setProblems(without);
        setTotals(without);
        setProgress(without);
        change(without(songsRef.current));
    }, [change]);

    /** Forgets everything, also what this browser remembers for the next visit. */
    const clear = useCallback(() => {
        forgetEverything();
        loadsRef.current.clear();
        playabilityRef.current = new Map();
        setProblems({});
        setTotals({});
        setProgress({});
        setUncheckedIds(new Set());
        change({});
    }, [change]);

    /** Shows what a playlist now holds on Spotify. Without items it is loaded again. */
    const setContents = useCallback((playlist, items) => {
        if (!items) {
            forget([playlist.id]);
            return;
        }
        forgetSongs([playlist.id]);
        loadsRef.current.delete(playlist.id);
        setProblems(({ [playlist.id]: _, ...rest }) => rest);
        setTotals(prev => ({ ...prev, [playlist.id]: items.length }));
        change({ ...songsRef.current, [playlist.id]: enrichAll(items, playlist) });
    }, [change, enrichAll, forget]);

    const getSongs = useCallback((id) => songsRef.current[id] || [], []);

    return useMemo(
        () => ({ songs, problems, totals, progress, uncheckedIds, checkAgain, load, forget, clear, setContents, getSongs }),
        [songs, problems, totals, progress, uncheckedIds, checkAgain, load, forget, clear, setContents, getSongs]
    );
};
