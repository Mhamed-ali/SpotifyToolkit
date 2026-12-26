import { useCallback } from 'react';
import { loadRules, rulesKey, saveRules } from '../services/smartPlaylists';
import { useAccountStorage } from './useAccountStorage';

const STORAGE = { empty: [], keyOf: rulesKey, load: loadRules, save: saveRules };

/**
 * The user's smart playlist rules. `put` and `update` return false if the browser could not save them,
 * so that they are lost when the page closes.
 */
export const useSmartPlaylists = (userId) => {
    const [rules, change] = useAccountStorage(userId, STORAGE);

    /** Adds a rule, or replaces the one of the same playlist. */
    const put = useCallback((rule) => change(saved => [rule, ...saved.filter(r => r.id !== rule.id)]), [change]);
    /** Replaces a rule by `edit(rule)`. */
    const update = useCallback((id, edit) => change(saved => saved.map(r => (r.id === id ? edit(r) : r))), [change]);
    const remove = useCallback((id) => change(saved => saved.filter(r => r.id !== id)), [change]);

    return { rules, put, update, remove };
};
