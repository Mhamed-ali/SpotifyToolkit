export const PLAYLIST_IDS = {
    LIKED_SONGS: 'LIKED_SONGS'
};

export const isLikedSongs = (playlist) => playlist?.id === PLAYLIST_IDS.LIKED_SONGS;

/** Liked Songs is not a playlist on Spotify. This lets the app treat it as one. */
export const createLikedSongs = (total = 0) => ({
    id: PLAYLIST_IDS.LIKED_SONGS,
    name: 'Liked Songs',
    tracks: { total }
});

/** Whether the user put a song there. In a playlist with several editors, Spotify says who added what. */
export const isAddedBy = ({ sourcePlaylist, added_by: addedBy }, userId) =>
    canEditPlaylist(sourcePlaylist, userId) && (!addedBy?.id || addedBy.id === userId);

export const canEditPlaylist = (playlist, userId) => {
    if (!playlist) return false;
    if (isLikedSongs(playlist) || playlist.collaborative) return true;
    return Boolean(userId) && playlist.owner?.id === userId;
};
