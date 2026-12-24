import * as spotifyService from '../services/spotify.service.js';

const PROVIDERS = {
    SPOTIFY: 'spotify'
};

const PLAYLIST_ID = /^[A-Za-z0-9]{22}$/;
// Any link or URI with "playlist" and an id: with or without https, a language, a user or "embed"
const PLAYLIST_LINK = /(?:^|[/:])playlist[/:]([A-Za-z0-9]{22})(?![A-Za-z0-9])/;

const spotifyProvider = {
    ...spotifyService,
    id: PROVIDERS.SPOTIFY,
    displayName: 'Spotify',
    supportsWrite: true,

    /** Returns the playlist id in a link, URI or bare id, or null if there is none. */
    extractPlaylistIdFromInput(input) {
        const text = String(input ?? '').trim();
        if (PLAYLIST_ID.test(text)) return text;
        return text.match(PLAYLIST_LINK)?.[1] ?? null;
    }
};

export const getMusicProvider = () => spotifyProvider;
