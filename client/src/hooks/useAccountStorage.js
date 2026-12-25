import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Something the user made that this browser remembers per Spotify account. `storage` says how, and must
 * stay the same object: `load(userId)`, `save(userId, value)`, which throws if there is no room,
 * `keyOf(userId)`, and `empty` for when nobody is logged in.
 *
 * The app can be open in several tabs. So every change is made to what the browser holds now, and what
 * another tab saves is shown here too.
 */
export const useAccountStorage = (userId, { empty, keyOf, load, save }) => {
    const [value, setValue] = useState(empty);
    // The same value, and whether the browser could not save it. Then this tab knows more than the browser
    const latestRef = useRef({ value: empty, isUnsaved: true });

    const show = useCallback((next, isUnsaved) => {
        latestRef.current = { value: next, isUnsaved };
        setValue(next);
    }, []);

    useEffect(() => {
        if (!userId) {
            show(empty, true);
            return undefined;
        }
        show(load(userId), false);
        const onOtherTab = (event) => {
            if (event.key === keyOf(userId) && !latestRef.current.isUnsaved) show(load(userId), false);
        };
        window.addEventListener('storage', onOtherTab);
        return () => window.removeEventListener('storage', onOtherTab);
    }, [userId, empty, keyOf, load, show]);

    /** Shows and saves `update(value)`. Returns false if it could not be saved, and is lost when the page closes. */
    const change = useCallback((update) => {
        const { value: shown, isUnsaved } = latestRef.current;
        const next = update(isUnsaved ? shown : load(userId));
        try {
            if (!userId) throw new Error('Nobody is logged in');
            save(userId, next);
            show(next, false);
            return true;
        } catch {
            show(next, true);
            return false;
        }
    }, [userId, load, save, show]);

    return [value, change];
};
