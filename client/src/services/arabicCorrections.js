/**
 * What the user said about songs and artists that the Arabic detection got wrong, remembered in
 * this browser. A corrections object is `{ tracks, artists }`: ids mapped to true (Arabic) or false.
 */
export const NO_CORRECTIONS = { tracks: {}, artists: {} };

export const correctionsKey = (userId) => `toolkit_arabic_corrections_${userId}`;

const mainArtistOf = (track) => track?.artists?.[0];
const trackKey = (track) => track?.id || track?.uri;

export const loadCorrections = (userId, storage = localStorage) => {
    try {
        const saved = JSON.parse(storage.getItem(correctionsKey(userId)));
        return { tracks: { ...saved?.tracks }, artists: { ...saved?.artists } };
    } catch {
        return NO_CORRECTIONS;
    }
};

/** Throws if the browser cannot save them. */
export const saveCorrections = (userId, corrections, storage = localStorage) =>
    storage.setItem(correctionsKey(userId), JSON.stringify(corrections));

/** The user's answer for a song: true, false, or undefined if they gave none. A song's own answer comes first. */
export const findCorrection = (corrections, track) =>
    corrections.tracks[trackKey(track)] ?? corrections.artists[mainArtistOf(track)?.id];

/** Marks the songs, or with `wholeArtists` everything by their main artists. */
export const correct = (corrections, tracks, isArabic, { wholeArtists = false } = {}) => {
    const next = { tracks: { ...corrections.tracks }, artists: { ...corrections.artists } };
    tracks.forEach(track => {
        const artistId = mainArtistOf(track)?.id;
        if (wholeArtists && artistId) {
            next.artists[artistId] = isArabic;
            // An older answer for this song would win over the artist's
            delete next.tracks[trackKey(track)];
        } else {
            next.tracks[trackKey(track)] = isArabic;
        }
    });
    return next;
};

export const countCorrections = ({ tracks, artists }) => ({
    songs: Object.keys(tracks).length,
    artists: Object.keys(artists).length
});
