import { isTrackUnplayableOrLocal } from './analysis.utils.js';
import { normalizeRecordingTitle, normalizeText, remasterOf } from '../utils/textMatch.js';

/** Which copy of a duplicate song comes first and is kept. */
const byAddedDate = (direction, missingYear) => (a, b) => {
    const [dateA, dateB] = [a._addedAtMs || 0, b._addedAtMs || 0];
    if (dateA !== dateB && dateA > 0 && dateB > 0) return (dateA - dateB) * direction;
    return ((a._releaseYear || missingYear) - (b._releaseYear || missingYear)) * direction;
};
const oldest = byAddedDate(1, 9999);

const isRemaster = (item) => remasterOf(item.track?.name) !== '';
// Dates can be "1975" or "1975-11-21", and a song without one goes last
const releaseDateOf = (item) => item.track?.album?.release_date || '9999';

/** The version that came out first. Many remasters carry the date of the original, so they go last. */
const original = (a, b) =>
    isRemaster(a) - isRemaster(b) ||
    releaseDateOf(a).localeCompare(releaseDateOf(b)) ||
    oldest(a, b);

const KEEP_STRATEGIES = {
    oldest,
    newest: byAddedDate(-1, 0),
    // Spotify may leave popularity out. The oldest copy is kept then.
    popular: (a, b) => (b.track?.popularity || 0) - (a.track?.popularity || 0) || oldest(a, b),
    original
};

/** Titles made of symbols only, such as "+" and "÷", are compared as they are. */
const titleKey = (title) => normalizeRecordingTitle(title) || String(title).trim().toLowerCase();
const artistKey = (artist) => normalizeText(artist?.name) || String(artist?.name ?? 'unknown').trim().toLowerCase();

export class DuplicateDetector {
    /**
     * Groups copies of the same song, within each playlist ('per') or across them ('cross').
     * - strict: the same Spotify track id.
     * - fuzzy: also the same title and main artist with a length within `durationTolerance` seconds.
     *   Editions such as "Remastered 2011" or "(feat. ...)" count as the same title. Live
     *   versions and remixes do not, nor do remasters when `remastersMatch` is false.
     * Local files are left out, because Spotify does not let apps remove them.
     */
    static clusterTracks(
        tracks = [],
        {
            matchCriteria = 'fuzzy',
            durationTolerance = 2,
            remastersMatch = true,
            scope = 'cross'
        } = {}
    ) {
        if (!tracks || tracks.length === 0) return [];

        // PASS 1: Group by Exact Track ID
        const idMap = new Map();
        for (const item of tracks) {
            const t = item?.track;
            if (!t || !t.name || t.is_local) continue;
            const pid = item.sourcePlaylist?.id || 'SINGLE';
            const trackId = t.id || t.uri;
            const key = scope === 'per' ? `${pid}::${trackId}` : trackId;
            if (!idMap.has(key)) idMap.set(key, []);
            idMap.get(key).push(item);
        }

        if (matchCriteria === 'strict') {
            const strictGroups = [];
            for (const instances of idMap.values()) {
                if (instances.length > 1) {
                    strictGroups.push(instances);
                }
            }
            return strictGroups;
        }

        // PASS 2: Group the blocks by title and main artist, then split them by length
        const fuzzyMap = new Map();
        for (const block of idMap.values()) {
            const rep = block[0];
            const normName = titleKey(rep.track.name) + (remastersMatch ? '' : `::${remasterOf(rep.track.name)}`);
            const normArtist = artistKey(rep.track.artists?.[0]);
            const pid = rep.sourcePlaylist?.id || 'SINGLE';
            const key = scope === 'per' ? `${pid}::${normName}::${normArtist}` : `${normName}::${normArtist}`;
            if (!fuzzyMap.has(key)) fuzzyMap.set(key, []);
            fuzzyMap.get(key).push(block);
        }

        const finalClusters = [];
        const toleranceMs = (Number(durationTolerance) || 0) * 1000;

        for (const blockArray of fuzzyMap.values()) {
            blockArray.sort((a, b) => (a[0].track.duration_ms || 0) - (b[0].track.duration_ms || 0));

            let currentSubCluster = [];
            for (const block of blockArray) {
                if (currentSubCluster.length === 0) {
                    currentSubCluster.push(...block);
                } else {
                    const durA = block[0].track.duration_ms || 0;
                    const durB = currentSubCluster[0].track.duration_ms || 0;
                    if (Math.abs(durA - durB) <= toleranceMs) {
                        currentSubCluster.push(...block);
                    } else {
                        if (currentSubCluster.length > 1) {
                            finalClusters.push([...currentSubCluster]);
                        }
                        currentSubCluster = [...block];
                    }
                }
            }

            if (currentSubCluster.length > 1) {
                finalClusters.push(currentSubCluster);
            }
        }

        return finalClusters;
    }

    /** Puts the copy to keep first. A playable copy always comes before one that cannot be played. */
    static sortClusterByKeepStrategy(cluster = [], keepStrategy = 'oldest') {
        const strategyComparator = KEEP_STRATEGIES[keepStrategy] || KEEP_STRATEGIES.oldest;
        return [...cluster].sort((a, b) => {
            const deadA = isTrackUnplayableOrLocal(a);
            const deadB = isTrackUnplayableOrLocal(b);
            if (deadA !== deadB) {
                return deadA ? 1 : -1;
            }
            return strategyComparator(a, b);
        });
    }

    /**
     * Finds the duplicates in a track list and marks one copy of each 'KEEP' and the others 'REMOVE'.
     * `duplicateGroups` holds the selection keys of the copies of each song, the one to keep first.
     */
    static resolveDuplicateClusters(
        tracks = [],
        {
            matchCriteria = 'fuzzy',
            durationTolerance = 2,
            remastersMatch = true,
            scope = 'per',
            keepStrategy = 'oldest'
        } = {}
    ) {
        const dupeClusters = DuplicateDetector.clusterTracks(tracks, {
            matchCriteria,
            durationTolerance,
            remastersMatch,
            scope
        });

        const statusMap = {};
        let removeCount = 0;
        const duplicateInstanceOrder = [];
        const duplicateGroups = [];

        dupeClusters.forEach(cluster => {
            const sorted = DuplicateDetector.sortClusterByKeepStrategy(cluster, keepStrategy);
            duplicateGroups.push(sorted.map(item => item._selectionKey));
            sorted.forEach((item, idx) => {
                if (idx === 0) {
                    statusMap[item._selectionKey] = 'KEEP';
                } else {
                    statusMap[item._selectionKey] = 'REMOVE';
                    removeCount++;
                }
                duplicateInstanceOrder.push(item);
            });
        });

        return {
            duplicateInstanceOrder,
            duplicateGroups,
            duplicateStatusMap: statusMap,
            duplicateRemoveCount: removeCount
        };
    }
}
