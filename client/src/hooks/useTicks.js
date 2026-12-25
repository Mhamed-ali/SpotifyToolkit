import { useCallback, useMemo, useRef, useState } from 'react';
import { findRange, summarizeTicks } from '../services/tickSummary';

/**
 * Which songs are ticked. Only the extra copies in `duplicateStatus` are ticked from the start.
 * Everything else waits for the user, and those ticks survive sorting, searching and a library that
 * is still loading. `summarize` and `toggleAll` take any part of the list, such as the songs of one playlist.
 * `rows` are the shown songs in the order on the screen, for ticking all songs between two clicks.
 */
export const useTicks = ({ shownTracks, rows, duplicateStatus }) => {
    // Ticks the user changed by hand: selection key -> ticked
    const [manual, setManual] = useState(() => new Map());

    const isTicked = useCallback(
        (item) => manual.get(item._selectionKey) ?? duplicateStatus?.[item._selectionKey] === 'REMOVE',
        [manual, duplicateStatus]
    );
    const selected = useMemo(() => shownTracks.filter(isTicked), [shownTracks, isTicked]);

    const setAll = useCallback((items, isOn) => {
        setManual(prev => new Map([...prev, ...items.map(item => [item._selectionKey, isOn])]));
    }, []);
    const lastKeyRef = useRef(null); // the song that was ticked or unticked last
    const toggle = useCallback((item, isOn, { isRange = false } = {}) => {
        setAll(isRange ? findRange(rows, lastKeyRef.current, item, duplicateStatus) : [item], isOn);
        lastKeyRef.current = item._selectionKey;
    }, [setAll, rows, duplicateStatus]);
    const untickAll = useCallback((items) => setAll(items, false), [setAll]);
    const summarize = useCallback((items) => summarizeTicks(items, isTicked, duplicateStatus), [isTicked, duplicateStatus]);
    const toggleAll = useCallback((items) => {
        const { targets, isAll } = summarize(items);
        // With no extra copies on screen, all there is to do is to untick the others
        if (isAll || targets.length === 0) untickAll(items);
        else setAll(targets, true);
    }, [summarize, setAll, untickAll]);
    const clear = useCallback(() => {
        setManual(new Map());
        lastKeyRef.current = null;
    }, []);

    return { isTicked, selected, summarize, toggle, toggleAll, untickAll, clear };
};
