import { useCallback, useMemo, useState } from 'react';
import {
    isTrackUnplayableOrLocal,
    matchLocalLibraryReplacements,
    resolveSpotifyTrackReplacement
} from '../services/analysis.utils';
import { sortUnavailable } from '../services/changePlans';

const PARALLEL_SEARCHES = 3;

/**
 * Finds playable versions of unavailable songs, first among the loaded playlists, then, when the
 * user asks for it, on Spotify. `replacements` maps track ids to matches, `noMatchIds` holds the songs
 * that Spotify does not have, and `failedIds` those whose search failed.
 * `toFix` leaves out the songs in `solvedIds`, which have nothing left to do (see sortUnavailable).
 */
export const useReplacementSearch = ({ provider, tracks, songs, canEdit, showToast }) => {
    const [found, setFound] = useState({});
    const [noMatchIds, setNoMatchIds] = useState(() => new Set());
    const [failedIds, setFailedIds] = useState(() => new Set());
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

    const { lockedIds, solvedIds } = useMemo(() => {
        const own = Object.values(songs).flat().filter(item => canEdit(item.sourcePlaylist));
        return sortUnavailable(unavailable, { replacements, canEdit, ownIds: new Set(own.map(item => item.track.id)) });
    }, [unavailable, replacements, songs, canEdit]);
    const toFix = useMemo(() => unavailable.filter(item => !solvedIds.has(item.track.id)), [unavailable, solvedIds]);

    const readyCount = toFix.filter(item => replacements[item.track.id]).length;

    const search = useCallback(async () => {
        const wanted = toFix.filter(({ track }) =>
            !track.is_local && track.id && !found[track.id] && !replacements[track.id]?.isExact);
        if (wanted.length === 0) {
            showToast(readyCount > 0
                ? `All ${readyCount} available replacements are already here.`
                : 'There are no unavailable songs that can be searched for on Spotify.');
            return;
        }

        let foundCount = 0;
        let failedCount = 0;
        setFailedIds(new Set());
        setProgress({ done: 0, total: wanted.length });
        try {
            for (let i = 0; i < wanted.length; i += PARALLEL_SEARCHES) {
                const batch = wanted.slice(i, i + PARALLEL_SEARCHES);
                const answers = await Promise.allSettled(batch.map(item =>
                    resolveSpotifyTrackReplacement(item, provider.searchTracks)));
                const newMatches = {};
                const withoutMatch = [];
                const failed = [];
                batch.forEach(({ track }, idx) => {
                    const { status, value: match } = answers[idx];
                    if (match) newMatches[track.id] = match;
                    else (status === 'rejected' ? failed : withoutMatch).push(track.id);
                    if (match || replacements[track.id]) foundCount++;
                });
                setFound(prev => ({ ...prev, ...newMatches }));
                failedCount += failed.length;
                setNoMatchIds(prev => new Set([...[...prev].filter(id => !failed.includes(id)), ...withoutMatch]));
                setFailedIds(prev => new Set([...prev, ...failed]));
                setProgress({ done: i + batch.length, total: wanted.length });
            }
            const searched = wanted.length - failedCount;
            showToast([
                foundCount > 0 && `Found playable versions of ${foundCount} of ${wanted.length} songs.`,
                foundCount === 0 && searched > 0 && 'Searched Spotify by title and artist, and found no version that plays.',
                failedCount > 0 && `${failedCount} of ${wanted.length} searches failed. Try again in a minute.`
            ].filter(Boolean).join(' '));
        } finally {
            setProgress(null);
        }
    }, [toFix, found, replacements, readyCount, provider, showToast]);

    return { toFix, lockedIds, solvedIds, replacements, readyCount, noMatchIds, failedIds, progress, search };
};
