import { useEffect, useRef } from 'react';

/** Closes a small pop-up on Escape and on a click elsewhere. Returns the ref for the element with it and its button. */
export const usePopup = (isOpen, onClose) => {
    const ref = useRef(null);
    useEffect(() => {
        if (!isOpen) return undefined;
        const onKeyDown = (event) => {
            if (event.key !== 'Escape') return;
            // Closes only the pop-up, not the menu it is in
            event.stopPropagation();
            onClose();
            ref.current.querySelector('[aria-expanded]').focus();
        };
        const onPointerDown = (event) => {
            if (!ref.current.contains(event.target)) onClose();
        };
        window.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('pointerdown', onPointerDown);
        return () => {
            window.removeEventListener('keydown', onKeyDown, true);
            window.removeEventListener('pointerdown', onPointerDown);
        };
    }, [isOpen, onClose]);
    return ref;
};
