const clamp = (value, min, max) => Math.max(min, Math.min(max, Math.round(value)));

/**
 * What is being loaded now, or null when everything is there. First the list of playlists, then the
 * songs, which fill the first 78% of the bar, and then the genres of their artists.
 */
export const describeScan = ({ isListLoading, playlists, songs, progress, genreProgress }) => {
    if (isListLoading) return { title: 'Loading your playlists', detail: '', percent: 1 };
    const next = playlists.find(p => !songs[p.id]);
    if (next) {
        const { loaded = 0, total = next.count } = progress[next.id] || {};
        const loadedBefore = playlists.reduce((sum, p) => sum + (songs[p.id]?.length || 0), 0);
        const expected = Math.max(1, playlists.reduce((sum, p) => sum + p.count, 0));
        const position = playlists.filter(p => songs[p.id]).length + 1;
        return {
            title: `Loading ${next.name}`,
            detail: `Playlist ${position} of ${playlists.length}, ${loaded.toLocaleString()} of ${total.toLocaleString()} songs`,
            percent: clamp(2 + ((loadedBefore + loaded) / expected) * 76, 2, 78)
        };
    }
    if (genreProgress) {
        const { done, total } = genreProgress;
        return {
            title: 'Looking up genres',
            detail: `${done.toLocaleString()} of ${total.toLocaleString()} artists`,
            percent: clamp(80 + (done / total) * 19, 80, 99)
        };
    }
    return null;
};
