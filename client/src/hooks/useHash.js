import { useEffect, useSyncExternalStore } from 'react';

const subscribe = (onChange) => {
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
};

/** The part of the address after the page, such as '#privacy', or ''. */
export const useHash = () => useSyncExternalStore(subscribe, () => window.location.hash);

/** Scrolls to what `hash` points to. The browser does so too, but only when it is already on the page. */
export const useScrollToHash = (hash) => {
    useEffect(() => {
        if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    }, [hash]);
};
