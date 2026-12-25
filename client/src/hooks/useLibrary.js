import { useCallback, useEffect, useRef, useState } from 'react';
import { endLoginSession, onSessionEnded, removeStoredTokens, requestAccessToken } from '../services/auth.service';
import { explainError } from '../services/playlistChanges';
import { createClientLogger } from '../utils/logger';

const logger = createClientLogger('Library');

const LOGIN_ERRORS = {
    access_denied: 'You cancelled the Spotify login. Tap Continue with Spotify when you are ready.',
    state_mismatch: 'That login page was too old or was opened twice. Please tap Continue with Spotify again.',
    invalid_token: 'Spotify did not finish the login. Please tap Continue with Spotify again.'
};

const EMPTY = { profile: null, playlists: [], likedCount: 0, isForbidden: false, isPartial: false };

/**
 * The login, and the user's profile and list of playlists. `status` is one of:
 * - 'restoring': looking for an earlier login
 * - 'signed-out'
 * - 'loading': the library is being loaded, for the first time or again
 * - 'failed': nothing could be loaded
 * - 'ready'
 */
export const useLibrary = ({ provider, showToast }) => {
    const [status, setStatus] = useState('restoring');
    const [library, setLibrary] = useState(EMPTY);
    // What `load` is busy with. An answer that arrives after a logout or a newer request is ignored
    const loadRef = useRef(null);

    const signOutLocally = useCallback(() => {
        loadRef.current = null;
        setStatus('signed-out');
        setLibrary(EMPTY);
    }, []);

    /**
     * Loads the profile and playlists. `openLink` is a playlist to show although it is not in the
     * user's library. `onLoaded({ linked })` runs just before the new library is shown, with that playlist.
     */
    const load = useCallback(async ({ openLink = null, onLoaded } = {}) => {
        const id = Symbol('load');
        loadRef.current = id;
        setStatus('loading');
        const settle = (request) => request.then(value => ({ value }), error => ({ error }));
        const [profile, playlists, liked, linked] = await Promise.all([
            settle(provider.fetchProfile()),
            settle(provider.fetchUserPlaylists()),
            settle(provider.fetchSavedTracks(0, 1)),
            openLink ? settle(provider.fetchPlaylist(openLink)) : {}
        ]);
        if (loadRef.current !== id) return;
        const errors = [profile.error, playlists.error, liked.error].filter(Boolean);
        errors.forEach(error => logger.warn('Part of the library could not be loaded', error));

        if (profile.error?.status === 401) {
            signOutLocally();
            return;
        }
        const isForbidden = [profile.error, playlists.error].some(error => error?.status === 403);
        if (playlists.error && liked.error && !isForbidden) {
            showToast(`Could not load your library: ${explainError(errors[0]) || 'Spotify did not answer'}`, 8000);
            setStatus('failed');
            return;
        }
        if (linked.error) {
            logger.warn('Could not open the playlist link', linked.error);
            showToast(`Could not open that playlist: ${explainLinkError(linked.error)}`, 8000);
        }

        setLibrary(prev => {
            const own = playlists.value?.items || [];
            const ownIds = new Set(own.map(p => p.id));
            const opened = [
                ...(linked.value ? [{ ...linked.value, isOpenedByLink: true }] : []),
                ...prev.playlists.filter(p => p.isOpenedByLink && p.id !== linked.value?.id)
            ].filter(p => !ownIds.has(p.id));
            return {
                profile: profile.value || null,
                playlists: [...opened, ...own],
                likedCount: liked.value?.total || 0,
                isForbidden,
                isPartial: Boolean(playlists.error || liked.error || playlists.value?.isPartial)
            };
        });
        onLoaded?.({ linked: linked.value || null });
        setStatus('ready');
    }, [provider, showToast, signOutLocally]);

    /** Looks for an earlier login when the page opens. Returns whether there is one. */
    const restoreLogin = useCallback(async () => {
        const params = new URLSearchParams(window.location.search);
        const loginError = params.get('error');
        const isReturningFromSpotify = params.get('login') === 'success';
        if (loginError || isReturningFromSpotify) window.history.replaceState({}, document.title, '/');
        removeStoredTokens();
        try {
            await requestAccessToken();
            return true;
        } catch (err) {
            setStatus('signed-out');
            if (loginError) {
                showToast(LOGIN_ERRORS[loginError] || LOGIN_ERRORS.invalid_token, 8000);
            } else if (isReturningFromSpotify) {
                logger.warn('Could not finish Spotify login', err);
                showToast('Spotify login could not be completed. Please tap Continue with Spotify again.', 8000);
            } else if (err.status !== 401) {
                logger.warn('Could not restore the login session', err);
                showToast('Could not restore your login. Reload the page to try again.', 8000);
            }
            return false;
        }
    }, [showToast]);

    useEffect(() => onSessionEnded(() => {
        signOutLocally();
        showToast('Your Spotify login has ended. Please log in again.', 8000);
    }), [signOutLocally, showToast]);

    const logOut = useCallback(async () => {
        signOutLocally();
        window.history.replaceState({}, document.title, '/');
        try {
            await endLoginSession();
        } catch (err) {
            logger.warn('Could not end the login session', err);
            showToast('Logout did not reach the server. Reload the page and log out again.', 8000);
        }
    }, [signOutLocally, showToast]);

    const addPlaylist = useCallback((playlist) => {
        setLibrary(prev => ({ ...prev, playlists: [playlist, ...prev.playlists.filter(p => p.id !== playlist.id)] }));
    }, []);

    return { ...library, status, load, restoreLogin, logOut, addPlaylist };
};

export const explainLinkError = (error) =>
    [400, 404].includes(error?.status) ? 'it does not exist, or it is private' : explainError(error) || 'Spotify did not answer';
