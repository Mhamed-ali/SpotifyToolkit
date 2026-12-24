/** The numbers of the Insights dashboard. Every period is a value of `filters.added`. */
import { addedDuring, countByYearAdded } from './trackViews.js';

/**
 * `topRange` is the Spotify list of most played songs that fits the period best. Spotify has only three:
 * about 4 weeks, 6 months and a year.
 */
export const PERIODS = [
    { id: 'any', label: 'All time', text: 'Every song in your library, also from playlists you follow.', topRange: 'long_term' },
    { id: '365d', label: 'Last year', text: 'Songs you added in the last 12 months.', topRange: 'long_term' },
    { id: '180d', label: '6 months', text: 'Songs you added in the last 6 months.', topRange: 'medium_term' },
    { id: '90d', label: '3 months', text: 'Songs you added in the last 3 months.', topRange: 'medium_term' },
    { id: '30d', label: '1 month', text: 'Songs you added in the last 30 days.', topRange: 'short_term' }
];

/** The period, also for a choice that only the list of songs offers, such as one year. */
export const findPeriod = (added) => PERIODS.find(({ id }) => id === added) ?? {
    id: added,
    text: added === 'this-year' ? 'Songs you added this year.' : `Songs you added in ${added}.`,
    topRange: 'long_term'
};

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_YEARS = 14;
// How many days one column covers in the short periods
const DAYS_PER_COLUMN = { '90d': 10, '30d': 3 };

const lengthInDays = (added) => (/^\d+d$/.test(added) ? parseInt(added, 10) : null);

const showDay = (date) => date.toLocaleDateString([], { month: 'short', day: 'numeric' });

const byDays = (tracks, days, size, now) => Array.from({ length: days / size }, (_, i) => {
    const start = now - days * DAY_MS + i * size * DAY_MS;
    const end = start + size * DAY_MS;
    const count = tracks.filter(({ _addedAtMs: at }) => at > start && at <= end).length;
    return {
        id: String(start),
        label: showDay(new Date(end)),
        name: `added from ${showDay(new Date(start))} to ${showDay(new Date(end))}`,
        count
    };
});

const byMonths = (tracks, start, end) => {
    const counts = new Map();
    for (let month = new Date(start.getFullYear(), start.getMonth()); month <= end; month = new Date(month.getFullYear(), month.getMonth() + 1)) {
        counts.set(month.getTime(), 0);
    }
    tracks.forEach(({ _addedAtMs: at }) => {
        const day = new Date(at);
        const month = new Date(day.getFullYear(), day.getMonth()).getTime();
        if (counts.has(month)) counts.set(month, counts.get(month) + 1);
    });
    return [...counts].map(([month, count]) => ({
        id: String(month),
        label: new Date(month).toLocaleDateString([], { month: 'short' }),
        name: `added in ${new Date(month).toLocaleDateString([], { month: 'long', year: 'numeric' })}`,
        count
    }));
};

/**
 * How many songs were added over time, as `{ unit, columns }` for a ColumnChart. `unit` is 'year',
 * 'month' or 'days'. `tracks` are the songs of the period.
 */
export const countOverTime = (tracks, added, now = Date.now()) => {
    if (added === 'any') {
        const columns = countByYearAdded(tracks).slice(-MAX_YEARS)
            .map(({ year, count }) => ({ id: String(year), label: String(year), name: `added in ${year}`, count }));
        return { unit: 'year', columns };
    }
    if (DAYS_PER_COLUMN[added]) {
        return { unit: 'days', columns: byDays(tracks, lengthInDays(added), DAYS_PER_COLUMN[added], now) };
    }
    const today = new Date(now);
    const days = lengthInDays(added);
    const year = added === 'this-year' ? today.getFullYear() : Number(added);
    const start = days ? new Date(now - days * DAY_MS) : new Date(year, 0);
    const end = days || year === today.getFullYear() ? today : new Date(year, 11);
    return { unit: 'month', columns: byMonths(tracks, start, end) };
};

/** How many songs were added in the same number of days before the period, or null if it has no such time. */
export const countBefore = (tracks, added, now = Date.now()) => {
    const days = lengthInDays(added);
    return days && addedDuring(tracks, added, now - days * DAY_MS).filter(item => item._addedAtMs <= now - days * DAY_MS).length;
};

const mainArtist = ({ track }) => track.artists?.[0]?.name;

/** Counts the main artists of the period, and those whose first song came in it. `all` has every song. */
export const countArtists = (tracks, all) => {
    const names = new Set(tracks.map(mainArtist).filter(Boolean));
    const inPeriod = new Set(tracks);
    const known = new Set(all.filter(item => !inPeriod.has(item)).map(mainArtist));
    return { total: names.size, fresh: [...names].filter(name => !known.has(name)).length };
};

/** The release year in the middle: half of the songs are older. Null without release years. */
export const middleYear = (tracks) => {
    const years = tracks.map(item => item._releaseYear).filter(year => year > 0).sort((a, b) => a - b);
    return years.length > 0 ? years[Math.floor(years.length / 2)] : null;
};

/** The month in which most songs were added, as `{ name, count }`, or null. */
export const busiestMonth = (tracks) => {
    const dated = tracks.filter(item => item._addedAtMs > 0);
    if (dated.length === 0) return null;
    const times = dated.map(item => item._addedAtMs);
    const [first, last] = times.reduce(([min, max], at) => [Math.min(min, at), Math.max(max, at)], [Infinity, 0]);
    const best = byMonths(dated, new Date(first), new Date(last)).reduce((a, b) => (b.count > a.count ? b : a));
    return { name: new Date(Number(best.id)).toLocaleDateString([], { month: 'short', year: 'numeric' }), count: best.count };
};

/**
 * The playlists that the user added songs to in the period, most songs first, as `{ id, name, count }`.
 * `isMine(copy)` says which copies the user added.
 */
export const countByPlaylist = (tracks, added, isMine, now = Date.now()) => {
    const counts = new Map();
    addedDuring(tracks.flatMap(item => item._instances ?? [item]).filter(isMine), added, now).forEach(({ sourcePlaylist: { id, name } }) => {
        counts.set(id, { id, name, count: (counts.get(id)?.count ?? 0) + 1 });
    });
    return [...counts.values()].sort((a, b) => b.count - a.count);
};

const LONG_UNITS = [['year', 365 * 24 * 60], ['month', 30 * 24 * 60], ['day', 24 * 60]];

/** A playing time of a day or more in years, months (of 30 days), days and hours. Null when it is shorter. */
export const describeLongTime = (minutes) => {
    let left = minutes;
    const parts = LONG_UNITS.map(([unit, size]) => {
        const count = Math.floor(left / size);
        left %= size;
        return count > 0 && `${count} ${unit}${count === 1 ? '' : 's'}`;
    }).filter(Boolean);
    if (parts.length === 0) return null;
    const hours = Math.floor(left / 60);
    return [...parts, hours > 0 && `${hours} hr`].filter(Boolean).join(', ');
};

/** Spotify's popularity number, from 0 to 100, in words. */
export const describePopularity = (average) => {
    if (average === null) return 'Spotify did not share it';
    if (average < 35) return 'Mostly lesser-known songs';
    return average < 65 ? 'Hits and lesser-known songs' : 'Mostly hits';
};

/** Why songs have no genre: `failed` could not be looked up, and for `unlisted` Spotify has none. */
export const explainUnknown = (tracks, failedIds) => {
    const failed = tracks.filter(({ track }) => track.artists?.some(a => failedIds.has(a.id))).length;
    return { failed, unlisted: tracks.length - failed };
};
