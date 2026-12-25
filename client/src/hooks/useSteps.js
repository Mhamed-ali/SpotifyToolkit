import { useCallback, useEffect, useRef } from 'react';

const readStep = () => ({ hash: window.location.hash, isCover: Boolean(window.history.state?.isCover) });

/**
 * The steps that the Back button of the browser or the phone goes through. Returns `goTo(hash)`, which adds the
 * address of a tool as a step, and `onArrive(hash)` hears where Back and Forward lead.
 *
 * A menu or dialog over the page, while `isCovered` is true, is a step too: Back calls `onUncover` to close it.
 * When it is closed in another way its step stays, until the next step takes its place. Back passes over it.
 */
export const useSteps = ({ isCovered, onUncover, onArrive }) => {
    const stepRef = useRef(null);

    useEffect(() => {
        stepRef.current = readStep();
    }, []);

    useEffect(() => {
        if (!isCovered || readStep().isCover) return;
        window.history.pushState({ isCover: true }, '');
        stepRef.current = readStep();
    }, [isCovered]);

    useEffect(() => {
        const onPopState = () => {
            const before = stepRef.current;
            const now = readStep();
            stepRef.current = now;
            if (isCovered) onUncover();
            if (now.hash !== before.hash) onArrive(now.hash);
            else if (before.isCover && !now.isCover && !isCovered) window.history.back();
        };
        window.addEventListener('popstate', onPopState);
        return () => window.removeEventListener('popstate', onPopState);
    }, [isCovered, onUncover, onArrive]);

    return useCallback((hash, { isReplacing = false } = {}) => {
        const step = readStep();
        if (hash === step.hash) return;
        const change = isReplacing || step.isCover ? 'replaceState' : 'pushState';
        window.history[change]({}, '', hash || window.location.pathname);
        stepRef.current = readStep();
    }, []);
};
