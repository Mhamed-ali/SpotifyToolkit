/** Settings that this browser remembers. */
export const DEFAULT_OPTIONS = {
    matchCriteria: 'fuzzy', // 'strict' | 'fuzzy'
    durationTolerance: 2, // 0 to 5 seconds
    remastersMatch: true, // a remaster counts as the same song
    scope: 'per', // 'per' playlist | 'cross' playlists
    keepStrategy: 'oldest', // 'oldest' | 'newest' | 'popular' | 'original'
    strictArabic: false // true: title and known artists only
};

const isValid = {
    matchCriteria: value => ['strict', 'fuzzy'].includes(value),
    durationTolerance: value => Number.isInteger(value) && value >= 0 && value <= 5,
    remastersMatch: value => typeof value === 'boolean',
    scope: value => ['per', 'cross'].includes(value),
    keepStrategy: value => ['oldest', 'newest', 'popular', 'original'].includes(value),
    strictArabic: value => typeof value === 'boolean'
};

/** The saved options, with the default for anything that is missing or not valid. */
export const restoreOptions = (saved) => Object.fromEntries(
    Object.entries(DEFAULT_OPTIONS).map(([key, fallback]) => [key, isValid[key](saved?.[key]) ? saved[key] : fallback])
);
