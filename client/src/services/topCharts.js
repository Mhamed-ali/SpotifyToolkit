/**
 * Rankings: which songs, artists and genres the user plays most, and what moved since the last
 * visit. Spotify sends only the order, so this browser remembers the earlier one.
 */
const storageKey = (userId) => `toolkit_rankings_${userId}`;

const dayOf = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(number => String(number).padStart(2, '0')).join('-');

const isRanking = (value) => typeof value?.day === 'string' && Array.isArray(value.ids);

const readAll = (userId, storage) => {
    try {
        const saved = JSON.parse(storage.getItem(storageKey(userId)));
        return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    } catch {
        return {};
    }
};

/**
 * The genres of the user's top artists, most played first, as `{ id, name, artists }`. An artist
 * higher on the list counts more, because Spotify does not rank genres itself.
 */
export const rankGenres = (artists) => {
    const genres = new Map();
    artists.forEach((artist, i) => (artist.genres || []).forEach(name => {
        const genre = genres.get(name) ?? { id: name, name, artists: [], score: 0 };
        genre.score += artists.length - i;
        genre.artists.push(artist.name);
        genres.set(name, genre);
    }));
    return [...genres.values()]
        .sort((a, b) => b.score - a.score)
        .map(({ score: _, ...genre }) => genre);
};

/**
 * Remembers a ranking and returns the one to compare it with: `{ day, ids }` of the last visit on
 * an earlier day, or null. Spotify changes these lists about once a day, so a second visit on the
 * same day keeps comparing with that earlier day.
 */
export const rememberRanking = (userId, name, ids, now = new Date(), storage = localStorage) => {
    const all = readAll(userId, storage);
    const saved = isRanking(all[name]) ? all[name] : null;
    const day = dayOf(now);
    const earlier = saved?.day === day ? saved.before : saved;
    const before = isRanking(earlier) ? { day: earlier.day, ids: earlier.ids } : null;
    try {
        storage.setItem(storageKey(userId), JSON.stringify({ ...all, [name]: { day, ids, before } }));
    } catch {
        // Storage is full or blocked. The next visit then has nothing to compare with.
    }
    return before;
};

/** A Map of id to how many places it went up (negative: down), or 'new'. Empty without an earlier ranking. */
export const compareRanking = (ids, before) => {
    if (!before) return new Map();
    const places = new Map(before.ids.map((id, i) => [id, i]));
    return new Map(ids.map((id, i) => [id, places.has(id) ? places.get(id) - i : 'new']));
};
