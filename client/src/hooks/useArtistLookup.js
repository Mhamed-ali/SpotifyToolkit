import { useCallback, useRef, useState } from 'react';
import { fetchCountries } from '../services/countries';
import { readArtists, writeArtists } from '../services/songCache';

/**
 * Something about artists that is loaded on request and remembered for the next visit. `kind` is where
 * songCache keeps it, and `fetchValues(ids, onProgress)` returns `{ entries, failedIds }`.
 *
 * `values` (artist id -> value) is a new Map after every load, so anything calculated from it is
 * calculated again. `failedIds` holds the artists whose request failed, and `retry` asks for them again.
 */
const useArtistLookup = (kind, fetchValues) => {
    const [values, setValues] = useState(() => new Map());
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
        const remembered = await readArtists(kind);
        const known = ids.filter(id => remembered.has(id)).map(id => [id, remembered.get(id)]);
        const { entries, failedIds: failed } = await fetchValues(
            ids.filter(id => !remembered.has(id)),
            (done, total) => setProgress({ done, total })
        );
        setProgress(null);
        setFailedIds(prev => new Set([...[...prev].filter(id => !ids.includes(id)), ...failed]));
        if (known.length + entries.length > 0) setValues(prev => new Map([...prev, ...known, ...entries]));
        if (entries.length > 0) writeArtists(kind, entries);
    }, [kind, fetchValues]);

    const retry = useCallback(() => {
        failedIds.forEach(id => requestedRef.current.delete(id));
        load([...failedIds]);
    }, [failedIds, load]);

    return { values, progress, failedIds, load, retry };
};

/** The Spotify genres of artists. */
export const useArtistGenres = (provider) => useArtistLookup('genres', useCallback(async (ids, onProgress) => {
    const { artists, failedIds } = await provider.fetchArtistsBatch(ids, onProgress);
    return { entries: artists.map(a => [a.id, a.genres || []]), failedIds };
}, [provider]));

/** The country codes of artists, null when nobody knows. */
export const useArtistCountries = () => useArtistLookup('countries', fetchCountries);
