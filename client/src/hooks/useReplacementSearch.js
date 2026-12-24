import { useCallback, useMemo, useState } from 'react';
import {
    isTrackUnplayableOrLocal,
    matchLocalLibraryReplacements,
    resolveSpotifyTrackReplacement
} from '../services/analysis.utils';

const PARALLEL_SEARCHES = 3;

/**
 * Finds playable versions of unavailable songs, first among the loaded playlists, then, when the
 * user asks for it, on Spotify. `replacements` maps track ids to matches.
 */
export const useReplacementSearch = ({ provider, tracks, songs, showToast }) => {
    const [found, setFound] = useState({});
    const [noMatchIds, setNoMatchIds] = useState(() => new Set());
    const [progress, setProgress] = useState(null); // { done, total } while searching

    const unavailable = useMemo(() => tracks.filter(isTrackUnplayableOrLocal), [tracks]);

    const inLibrary = useMemo(
        () => matchLocalLibraryReplacements(unavailable, Object.values(songs).flat()),
        [unavailable, songs]
    );

    const replacements = useMemo(() => {
        const merged = { ...inLibrary, ...found };
        Object.entries(inLibrary).forEach(([id, match]) => {
            if (match.isExact && !merged[id].isExact) merged[id] = match;
        });
        return merged;
    }, [inLibrary, found]);

    const readyCount = unavailable.filter(item => replacements[item.track.id]).length;

    const search = useCallback(async () => {
        const wanted = unavailable.filter(({ track }) =>
            !track.is_local && track.id && !found[track.id] && !replacements[track.id]?.isExact);
        if (wanted.length === 0) {
            showToast(readyCount > 0
                ? `All ${readyCount} available replacements are already here.`
                : 'There are no unavailable songs that can be searched for on Spotify.');
            return;
        }

        let foundCount = 0;
        setProgress({ done: 0, total: wanted.length });
        try {
            for (let i = 0; i < wanted.length; i += PARALLEL_SEARCHES) {
                const batch = wanted.slice(i, i + PARALLEL_SEARCHES);
                const matches = await Promise.all(batch.map(item =>
                    resolveSpotifyTrackReplacement(item, provider.searchTracks)));
                const newMatches = {};
                const withoutMatch = [];
                batch.forEach(({ track }, idx) => {
                    if (matches[idx]) newMatches[track.id] = matches[idx];
                    else withoutMatch.push(track.id);
                    if (matches[idx] || replacements[track.id]) foundCount++;
                });
                setFound(prev => ({ ...prev, ...newMatches }));
                setNoMatchIds(prev => new Set([...prev, ...withoutMatch]));
                setProgress({ done: i + batch.length, total: wanted.length });
            }
            showToast(foundCount > 0
                ? `Found playable versions of ${foundCount} of ${wanted.length} songs.`
                : 'Spotify has no playable version of these songs.');
        } finally {
            setProgress(null);
        }
    }, [unavailable, found, replacements, readyCount, provider, showToast]);

    return { unavailable, replacements, readyCount, noMatchIds, progress, search };
};
