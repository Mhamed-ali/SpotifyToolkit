import { useCallback } from 'react';
import { NO_CORRECTIONS, correct, correctionsKey, loadCorrections, saveCorrections } from '../services/arabicCorrections';
import { useAccountStorage } from './useAccountStorage';

const STORAGE = { empty: NO_CORRECTIONS, keyOf: correctionsKey, load: loadCorrections, save: saveCorrections };

/** The user's corrections of the Arabic detection, remembered in this browser per Spotify account. */
export const useCorrections = (userId) => {
    const [corrections, change] = useAccountStorage(userId, STORAGE);

    /** Returns false if they work for now but the browser could not save them. */
    const mark = useCallback(
        (tracks, isArabic, options) => change(saved => correct(saved, tracks, isArabic, options)),
        [change]
    );
    const forgetAll = useCallback(() => change(() => NO_CORRECTIONS), [change]);

    return { corrections, mark, forgetAll };
};
