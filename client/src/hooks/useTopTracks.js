import { useEffect, useState } from 'react';
import { explainError } from '../services/playlistChanges';
import { compareRanking, rankGenres, rememberRanking } from '../services/topCharts';
import { enrichTrack } from './useTrackStore';

// Spotify calls the longest one "long_term" and calculates it from about a year
export const TOP_RANGES = [
    { id: 'short_term', label: 'Last 4 weeks', short: '4-Week Top 50', playlistName: 'My Top 50, last 4 weeks' },
    { id: 'medium_term', label: 'Last 6 months', short: '6-Month Top 50', playlistName: 'My Top 50, last 6 months' },
    { id: 'long_term', label: 'Last 12 months', short: '12-Month Top 50', playlistName: 'My Top 50, last 12 months' },
    { id: 'recent', label: 'Recently played', short: 'Recent 50', playlistName: 'Recently Played' }
];

const NO_CHANGES = new Map();
const EMPTY = {
    items: [], artists: [], genres: [], changes: NO_CHANGES, comparedWith: null,
    isLoading: false, needsLogin: false, error: null
};

export const songKey = ({ track }) => track.id || track.uri;

/**
 * The songs, artists and genres the user plays most, or the songs played last. Loads them when
 * `isActive`, and again when the range changes. `changes` says what moved since the last visit, for
 * songs by songKey and for artists and genres by id, and `comparedWith` is the day of that visit.
 */
export const useTopTracks = ({ provider, userId, isActive, range }) => {
    const [state, setState] = useState(EMPTY);

    useEffect(() => {
        if (!isActive) return undefined;
        let isCancelled = false;
        const show = (next) => {
            if (!isCancelled) setState({ ...EMPTY, ...next });
        };

        const load = async () => {
            setState({ ...EMPTY, isLoading: true });
            // In the history, the date of a song is when it was played
            const source = { id: `TOP_${range}`, name: TOP_RANGES.find(r => r.id === range).short, isHistory: range === 'recent' };
            const enrich = (items) => items
                .filter(item => item?.track?.uri)
                .map((item, idx) => enrichTrack(item, source, idx));
            try {
                if (range === 'recent') {
                    show({ items: enrich(await provider.fetchRecentlyPlayed()) });
                    return;
                }
                const [tracks, artists] = await Promise.all([
                    provider.fetchTopTracks(range),
                    provider.fetchTopArtists(range).catch(() => [])
                ]);
                const items = enrich(tracks);
                const genres = rankGenres(artists);
                const rankings = { songs: items.map(songKey), artists: artists.map(a => a.id), genres: genres.map(g => g.id) };
                const compared = Object.entries(rankings).filter(([, ids]) => userId && ids.length > 0).map(([kind, ids]) => {
                    const before = rememberRanking(userId, `${range} ${kind}`, ids);
                    return { day: before?.day ?? null, changes: compareRanking(ids, before) };
                });
                show({
                    items,
                    artists,
                    genres,
                    // The ids of songs, artists and genres never look alike
                    changes: new Map(compared.flatMap(({ changes }) => [...changes])),
                    comparedWith: compared[0]?.day ?? null
                });
            } catch (err) {
                const needsLogin = [401, 403].includes(err?.status);
                show({ needsLogin, error: needsLogin ? null : explainError(err) || 'Spotify did not answer' });
            }
        };
        load();
        return () => {
            isCancelled = true;
        };
    }, [isActive, range, provider, userId]);

    return state;
};
