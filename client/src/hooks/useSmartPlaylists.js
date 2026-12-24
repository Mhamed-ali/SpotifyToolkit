import { useCallback, useEffect, useState } from 'react';
import { loadRules, saveRules } from '../services/smartPlaylists';

const NO_RULES = [];

/** The user's smart playlist rules, remembered in this browser per Spotify account. */
export const useSmartPlaylists = (userId) => {
    const [rules, setRules] = useState(NO_RULES);

    useEffect(() => {
        setRules(userId ? loadRules(userId) : NO_RULES);
    }, [userId]);

    /** Returns false if the browser could not save them, so that they are lost when the page closes. */
    const change = useCallback((next) => {
        setRules(next);
        try {
            saveRules(userId, next);
            return true;
        } catch {
            return false;
        }
    }, [userId]);

    /** Adds a rule, or replaces the one of the same playlist. */
    const put = useCallback((rule) => change([rule, ...rules.filter(r => r.id !== rule.id)]), [change, rules]);
    const remove = useCallback((id) => change(rules.filter(r => r.id !== id)), [change, rules]);

    return { rules, put, remove };
};
