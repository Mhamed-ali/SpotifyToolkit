import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * A short message that disappears by itself. Returns `[toast, showToast(text, durationMs, undo)]`.
 * `undo` is the change that the message is about, as listChanges returns it, if it can be undone.
 */
export const useToast = () => {
    const [toast, setToast] = useState(null);
    const timerRef = useRef(null);

    const showToast = useCallback((text, durationMs = 3200, undo = null) => {
        setToast({ text, undo });
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setToast(null), durationMs);
    }, []);

    useEffect(() => () => clearTimeout(timerRef.current), []);

    return [toast, showToast];
};
