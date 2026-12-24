import { useEffect, useRef } from 'react';

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]';

/**
 * Keyboard behaviour of a dialog: it takes the focus when it opens, keeps Tab inside, closes on
 * Escape, and gives the focus back. Returns the ref for the dialog's element.
 */
export const useDialogFocus = (onClose, isOpen = true) => {
    const ref = useRef(null);

    useEffect(() => {
        if (!isOpen) return undefined;
        const before = document.activeElement;
        ref.current.focus();
        return () => before?.focus?.();
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return undefined;
        const onKeyDown = (event) => {
            if (event.key === 'Escape') onClose();
            if (event.key !== 'Tab') return;
            const stops = [...ref.current.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent !== null);
            const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
            if (document.activeElement === edge || document.activeElement === ref.current) {
                event.preventDefault();
                (event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, onClose]);

    return ref;
};
