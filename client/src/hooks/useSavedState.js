import { useEffect, useState } from 'react';

const read = (key) => {
    try {
        return JSON.parse(localStorage.getItem(key));
    } catch {
        return null;
    }
};

/**
 * State that this browser remembers. `restore(saved)` turns the saved value, which may be null or
 * come from an older version of the app, into a valid one.
 */
export const useSavedState = (key, restore) => {
    const [value, setValue] = useState(() => restore(read(key)));

    useEffect(() => {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch {
            // Storage is full or blocked. The setting still works until the page is closed.
        }
    }, [key, value]);

    return [value, setValue];
};
