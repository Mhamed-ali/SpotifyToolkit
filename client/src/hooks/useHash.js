import { useSyncExternalStore } from 'react';

const subscribe = (onChange) => {
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
};

/** The part of the address after the page, such as '#privacy', or ''. */
export const useHash = () => useSyncExternalStore(subscribe, () => window.location.hash);
