import { useCallback, useMemo, useState } from 'react';

/**
 * Which songs are ticked. Only the extra copies in `duplicateStatus` are ticked from the start.
 * Everything else waits for the user, and those ticks survive sorting, searching and a library that
 * is still loading.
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
    const tickAll = useCallback((items, isOn) => {
        setManual(prev => new Map([...prev, ...items.map(item => [item._selectionKey, isOn])]));
    }, []);
    const clear = useCallback(() => setManual(new Map()), []);

    return { isTicked, selected, toggle, tickAll, clear };
};
