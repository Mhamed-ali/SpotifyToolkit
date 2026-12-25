/**
 * What "Select all" ticks among `items`, and how much of it is ticked, in words. In Duplicates only the
 * extra copies count, so that one copy of each song stays. `duplicateStatus` is null in the other tools.
 */
export const summarizeTicks = (items, isTicked, duplicateStatus) => {
    const targets = duplicateStatus ? items.filter(item => duplicateStatus[item._selectionKey] === 'REMOVE') : items;
    const count = items.filter(isTicked).length;
    const targetCount = targets.filter(isTicked).length;
    const keptCount = count - targetCount;
    const kind = duplicateStatus ? ` extra ${targets.length === 1 ? 'copy' : 'copies'}` : '';
    const kept = keptCount > 0 ? ` and ${keptCount.toLocaleString()} to keep` : '';
    return {
        targets,
        count,
        isAll: targets.length > 0 && targetCount === targets.length,
        text: `${targetCount.toLocaleString()} of ${targets.length.toLocaleString()}${kind}${kept} selected`
    };
};
