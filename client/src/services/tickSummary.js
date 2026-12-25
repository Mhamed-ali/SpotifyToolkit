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

/**
 * The songs from the one with `fromKey` up to `item`, in the order of `rows`. Only `item` when the other is not
 * there. In Duplicates the copies to keep between the two are left out, as with "Select all".
 */
export const findRange = (rows, fromKey, item, duplicateStatus) => {
    const from = rows.findIndex(row => row._selectionKey === fromKey);
    const to = rows.findIndex(row => row._selectionKey === item._selectionKey);
    if (from < 0 || to < 0) return [item];
    return rows.slice(Math.min(from, to), Math.max(from, to) + 1)
        .filter(row => row === item || !duplicateStatus || duplicateStatus[row._selectionKey] === 'REMOVE');
};
