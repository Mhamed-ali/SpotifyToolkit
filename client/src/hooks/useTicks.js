import { useCallback, useMemo, useState } from 'react';
import { summarizeTicks } from '../services/tickSummary';

/**
 * Which songs are ticked. Only the extra copies in `duplicateStatus` are ticked from the start.
 * Everything else waits for the user, and those ticks survive sorting, searching and a library that
 * is still loading. `summarize` and `toggleAll` take any part of the list, such as the songs of one playlist.
 */
export const useTicks = ({ shownTracks, duplicateStatus }) => {
    // Ticks the user changed by hand: selection key -> ticked
    const [manual, setManual] = useState(() => new Map());

    const isTicked = useCallback(
        (item) => manual.get(item._selectionKey) ?? duplicateStatus?.[item._selectionKey] === 'REMOVE',
        [manual, duplicateStatus]
    );
    const selected = useMemo(() => shownTracks.filter(isTicked), [shownTracks, isTicked]);

    const toggle = useCallback((item, isOn) => {
        setManual(prev => new Map(prev).set(item._selectionKey, isOn));
    }, []);
    const setAll = useCallback((items, isOn) => {
        setManual(prev => new Map([...prev, ...items.map(item => [item._selectionKey, isOn])]));
    }, []);
    const untickAll = useCallback((items) => setAll(items, false), [setAll]);
    const summarize = useCallback((items) => summarizeTicks(items, isTicked, duplicateStatus), [isTicked, duplicateStatus]);
    const toggleAll = useCallback((items) => {
        const { targets, isAll } = summarize(items);
        // With no extra copies on screen, all there is to do is to untick the others
        if (isAll || targets.length === 0) untickAll(items);
        else setAll(targets, true);
    }, [summarize, setAll, untickAll]);
    const clear = useCallback(() => setManual(new Map()), []);

    return { isTicked, selected, summarize, toggle, toggleAll, untickAll, clear };
};
