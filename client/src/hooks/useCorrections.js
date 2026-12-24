import { useCallback, useEffect, useState } from 'react';
import { NO_CORRECTIONS, correct, loadCorrections, saveCorrections } from '../services/arabicCorrections';

/** The user's corrections of the Arabic detection, remembered in this browser per Spotify account. */
export const useCorrections = (userId) => {
    const [corrections, setCorrections] = useState(NO_CORRECTIONS);

    useEffect(() => {
        setCorrections(userId ? loadCorrections(userId) : NO_CORRECTIONS);
    }, [userId]);

    /** Returns false if they work for now but the browser could not save them. */
    const change = useCallback((next) => {
        setCorrections(next);
        try {
            saveCorrections(userId, next);
            return true;
        } catch {
            return false;
        }
    }, [userId]);

    const mark = useCallback(
        (tracks, isArabic, options) => change(correct(corrections, tracks, isArabic, options)),
        [change, corrections]
    );
    const forgetAll = useCallback(() => change(NO_CORRECTIONS), [change]);

    return { corrections, mark, forgetAll };
};
