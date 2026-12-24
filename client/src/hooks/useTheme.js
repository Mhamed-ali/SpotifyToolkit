import { useEffect } from 'react';
import { useSavedState } from './useSavedState';

const THEMES = ['device', 'light', 'dark'];

const DARK_QUERY = '(prefers-color-scheme: dark)';
const BAR_COLORS = { light: '#f3f7f4', dark: '#0d1311' };

/** The look of the app: 'light', 'dark', or 'device' to follow the device. index.html applies it before the first paint. */
export const useTheme = () => {
    const [theme, setTheme] = useSavedState('toolkit_theme', saved => (THEMES.includes(saved) ? saved : 'device'));

    useEffect(() => {
        const media = window.matchMedia(DARK_QUERY);
        const apply = () => {
            const look = theme === 'device' ? (media.matches ? 'dark' : 'light') : theme;
            document.documentElement.dataset.theme = look;
            document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLORS[look]);
        };
        apply();
        media.addEventListener('change', apply);
        return () => media.removeEventListener('change', apply);
    }, [theme]);

    return [theme, setTheme];
};
