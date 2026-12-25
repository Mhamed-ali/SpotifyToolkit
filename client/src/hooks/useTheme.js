import { useEffect, useSyncExternalStore } from 'react';
import { DEFAULT_SKIN, DEFAULT_THEME, findSkin } from '../config/skins';
import { useSavedState } from './useSavedState';

const THEMES = ['device', 'light', 'dark'];

const darkDevice = window.matchMedia('(prefers-color-scheme: dark)');

const subscribe = (onChange) => {
    darkDevice.addEventListener('change', onChange);
    return () => darkDevice.removeEventListener('change', onChange);
};

/**
 * The look of the app. `theme` is 'light', 'dark', or 'device' to follow the device, and `skin` is one
 * of config/skins.js. `look` is what `theme` comes down to now: 'light' or 'dark'. index.html applies
 * both before the first paint.
 */
export const useTheme = () => {
    const [theme, setTheme] = useSavedState('toolkit_theme', saved => (THEMES.includes(saved) ? saved : DEFAULT_THEME));
    const [skin, setSkin] = useSavedState('toolkit_skin', saved => findSkin(saved)?.id ?? DEFAULT_SKIN);
    const isDeviceDark = useSyncExternalStore(subscribe, () => darkDevice.matches);
    const look = theme === 'device' ? (isDeviceDark ? 'dark' : 'light') : theme;

    useEffect(() => {
        const root = document.documentElement;
        root.dataset.theme = look;
        root.dataset.skin = skin;
        // On phones, the browser's own bar gets the color of the page
        const pageColor = getComputedStyle(root).getPropertyValue('--bg').trim();
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', pageColor);
    }, [look, skin]);

    return { theme, setTheme, skin, setSkin, look };
};
