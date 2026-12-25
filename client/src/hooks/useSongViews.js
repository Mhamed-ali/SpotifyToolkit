import { useCallback, useMemo } from 'react';
import { guessGenres, splitByGenre } from '../services/analysis.utils';
import { DuplicateDetector } from '../services/DuplicateDetector';
import { addedDuring, filterTracks, findUnsorted, markArabic, mergeCopies, withOwnDates } from '../services/trackViews';

const NOTHING = [];

const countArabic = (tracks) => tracks.filter(item => item._isArabic).length;

/**
 * Everything the screens show about the loaded songs. `counts` and `everySong` cover the whole
 * library, and the rest the open tool: `scopeTracks` holds the songs of the chosen playlists, and
 * `ownTracks` those of a tool with a list of its own, or null. `periodTracks` are the songs of the open
 * tool that were added in the chosen period. Insights looks at the days the user added songs (`isMine`), and
 * the other tools at the days anybody did.
 */
export const useSongViews = ({
    workflow, playlists, songs, scopePlaylists, scopeTracks, ownTracks, filters, sortBy,
    options, genreMap, countryMap, corrections, canEdit, isMine
}) => {
    const isWholeLibrary = scopePlaylists === playlists;
    const isArabicView = workflow === 'arabic';
    const detection = useMemo(
        () => ({ strictMode: options.strictArabic, genreMap, corrections }),
        [options.strictArabic, genreMap, corrections]
    );

    const everything = useMemo(() => playlists.flatMap(p => songs[p.id] || NOTHING), [playlists, songs]);
    const everySong = useMemo(() => mergeCopies(markArabic(everything, detection)), [everything, detection]);
    const unsorted = useMemo(() => findUnsorted(everything, canEdit), [everything, canEdit]);

    const findDuplicates = useCallback((tracks, playlistCount) => DuplicateDetector.resolveDuplicateClusters(
        // A copy in a playlist the user cannot edit may vanish at any time, so it never counts as the one to keep
        tracks.filter(item => canEdit(item.sourcePlaylist)),
        { ...options, scope: playlistCount > 1 ? options.scope : 'per' }
    ), [options, canEdit]);
    const allDuplicates = useMemo(() => findDuplicates(everything, playlists.length), [findDuplicates, everything, playlists.length]);
    const duplicates = useMemo(
        () => (isWholeLibrary ? allDuplicates : findDuplicates(scopeTracks, scopePlaylists.length)),
        [isWholeLibrary, allDuplicates, findDuplicates, scopeTracks, scopePlaylists.length]
    );

    const uniqueTracks = useMemo(() => {
        if (workflow === 'unsorted') return mergeCopies(markArabic(unsorted, detection));
        if (ownTracks) return markArabic(ownTracks, detection);
        const rows = isWholeLibrary ? everySong : mergeCopies(markArabic(scopeTracks, detection));
        return workflow === 'insights' ? withOwnDates(rows, isMine) : rows;
    }, [workflow, unsorted, ownTracks, scopeTracks, isWholeLibrary, everySong, detection, isMine]);

    const genreGuesses = useMemo(() => guessGenres(everySong, genreMap), [everySong, genreMap]);
    const periodTracks = useMemo(() => addedDuring(uniqueTracks, filters.added), [uniqueTracks, filters.added]);
    const genreBuckets = useMemo(
        () => (workflow === 'insights' ? splitByGenre(periodTracks, genreMap, genreGuesses) : NOTHING),
        [workflow, periodTracks, genreMap, genreGuesses]
    );
    const activeGenre = genreBuckets.find(bucket => bucket.id === filters.genreId) ?? null;

    // The open list, before and after the filters
    const baseTracks = useMemo(
        () => (workflow === 'duplicates' ? markArabic(duplicates.duplicateInstanceOrder, detection) : uniqueTracks),
        [workflow, duplicates, detection, uniqueTracks]
    );
    const shownTracks = useMemo(
        () => filterTracks(baseTracks, { filters, genreTracks: activeGenre?.tracks ?? null, countryMap, isArabicView, sortBy }),
        [baseTracks, filters, activeGenre, countryMap, isArabicView, sortBy]
    );
    const arabicCounts = useMemo(() => {
        if (!isArabicView) return null;
        const arabic = countArabic(uniqueTracks);
        return { arabic, other: uniqueTracks.length - arabic };
    }, [isArabicView, uniqueTracks]);

    return {
        detection,
        everySong,
        counts: {
            songs: everySong.length,
            arabic: useMemo(() => countArabic(everySong), [everySong]),
            duplicates: allDuplicates.duplicateRemoveCount,
            unsorted: unsorted.length
        },
        duplicateStatus: duplicates.duplicateStatusMap,
        duplicateGroups: duplicates.duplicateGroups,
        uniqueTracks,
        periodTracks,
        genreGuesses,
        genreBuckets,
        activeGenre,
        baseTracks,
        shownTracks,
        arabicCounts
    };
};
