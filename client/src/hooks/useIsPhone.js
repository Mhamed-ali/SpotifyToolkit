import { useSyncExternalStore } from 'react';

// The same size as in styles/layout.css: narrow, or a phone on its side, which is wide but very low
const media = window.matchMedia('(max-width: 860px), (max-width: 1024px) and (max-height: 500px)');

const subscribe = (onChange) => {
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
};

/** Whether the phone layout is shown, with the menu hidden and the tabs at the bottom. */
export const useIsPhone = () => useSyncExternalStore(subscribe, () => media.matches);
