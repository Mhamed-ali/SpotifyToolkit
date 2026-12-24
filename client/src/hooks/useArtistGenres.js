import { useCallback, useRef, useState } from 'react';
import { readGenres, writeGenres } from '../services/songCache';

/**
 * The Spotify genres of artists, loaded on request. `genreMap` (artist id -> genres) is a new Map
 * after every load, so anything calculated from it is calculated again. `failedIds` holds the artists
 * whose request failed, and `retry` asks for them again.
 */
export const useArtistGenres = (provider) => {
    const [genreMap, setGenreMap] = useState(() => new Map());
    const [progress, setProgress] = useState(null); // { done, total } while loading
    const [failedIds, setFailedIds] = useState(() => new Set());
    // Artists that were asked for, with or without an answer
    const requestedRef = useRef(new Set());

    const load = useCallback(async (artistIds) => {
        const requested = requestedRef.current;
        const ids = [...new Set(artistIds)].filter(id => id && !requested.has(id));
        if (ids.length === 0) return;
        ids.forEach(id => requested.add(id));

        setProgress({ done: 0, total: ids.length });
        const remembered = await readGenres();
        const known = ids.filter(id => remembered.has(id)).map(id => [id, remembered.get(id)]);
        const { artists, failedIds: failed } = await provider.fetchArtistsBatch(
            ids.filter(id => !remembered.has(id)),
            (done, total) => setProgress({ done, total })
        );
        const loaded = artists.map(a => [a.id, a.genres || []]);
        setProgress(null);
        setFailedIds(prev => new Set([...[...prev].filter(id => !ids.includes(id)), ...failed]));
        if (known.length + loaded.length > 0) setGenreMap(prev => new Map([...prev, ...known, ...loaded]));
        if (loaded.length > 0) writeGenres(loaded);
    }, [provider]);

    const retry = useCallback(() => {
        failedIds.forEach(id => requestedRef.current.delete(id));
        load([...failedIds]);
    }, [failedIds, load]);

    return { genreMap, progress, failedIds, load, retry };
};
