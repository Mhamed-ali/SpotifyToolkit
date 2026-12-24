import { useSyncExternalStore } from 'react';

// The same width as in styles/layout.css
const media = window.matchMedia('(max-width: 860px)');

const subscribe = (onChange) => {
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
};

/** Whether the narrow layout is shown, with the menu hidden and the tabs at the bottom. */
export const useIsPhone = () => useSyncExternalStore(subscribe, () => media.matches);
