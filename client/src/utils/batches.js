/** Cuts a list into lists of at most `size`. */
export const inBatches = (list, size) =>
    Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
