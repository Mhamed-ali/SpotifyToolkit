/** The numbers of the Insights dashboard. Every period is a value of `filters.added`. */
import { calculatePlaylistStats, calculateTopArtists } from './analysis.utils.js';
import { addedDuring, countByYearAdded, describeBand, popularityBand } from './trackViews.js';
import { describeDate, plural, toDay } from '../utils/formatters.js';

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

/** The period, also for one that is not in the list, such as a year from a chart or a month from the recaps. */
export const findPeriod = (added) => PERIODS.find(({ id }) => id === added) ?? {
    id: added,
    text: added === 'this-year' ? 'Songs you added this year.' : `Songs you added in ${describeDate(added)}.`,
    topRange: 'long_term'
};

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_YEARS = 14;
// How many days one column covers in the short periods
const DAYS_PER_COLUMN = { '90d': 10, '30d': 3 };

// The days of a month that have room for a number below their column
const DAY_LABELS = new Set([1, 5, 10, 15, 20, 25, 30]);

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

/** Every day from `start` to `end`, as `{ id, date, count }`, where `id` is a day such as "2026-12-24". */
const listDays = (tracks, start, end) => {
    const counts = new Map();
    tracks.filter(item => item._addedAtMs > 0).forEach(({ _addedAtMs: at }) => {
        const id = toDay(new Date(at));
        counts.set(id, (counts.get(id) || 0) + 1);
    });
    const days = [];
    for (let date = new Date(start.getFullYear(), start.getMonth(), start.getDate()); date <= end;
        date = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)) {
        const id = toDay(date);
        days.push({ id, date, count: counts.get(id) || 0 });
    }
    return days;
};

const monthOf = (date) => toDay(date).slice(0, 7);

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
        id: monthOf(new Date(month)),
        label: new Date(month).toLocaleDateString([], { month: 'short' }),
        name: `added in ${describeDate(monthOf(new Date(month)))}`,
        count
    }));
};

/** The first and last day of a period, never after today. All time gives the last 12 months. */
const boundsOf = (added, now) => {
    const today = new Date(now);
    const days = added === 'any' ? 365 : lengthInDays(added);
    if (days) return { start: new Date(now - days * DAY_MS), end: today };
    const [year, month] = added === 'this-year' ? [today.getFullYear()] : added.split('-').map(Number);
    const start = new Date(year, month ? month - 1 : 0);
    const end = month ? new Date(year, month, 0) : new Date(year, 11, 31);
    return { start, end: end > today && start <= today ? today : end };
};

/**
 * How many songs were added over time, as `{ unit, columns }` for a ColumnChart. `unit` is 'year',
 * 'month', 'days' or 'day'. The ids of years, months and days are values of `filters.added`.
 * `tracks` are the songs of the period.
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
    const { start, end } = boundsOf(added, now);
    if (/^\d+-\d+$/.test(added)) {
        const columns = listDays(tracks, start, end)
            .map(({ id, date, count }) => ({ id, label: DAY_LABELS.has(date.getDate()) ? date.getDate() : null, name: `added on ${describeDate(id)}`, count }));
        return { unit: 'day', columns };
    }
    return { unit: 'month', columns: byMonths(tracks, start, end) };
};

const LEVELS = 4;

/**
 * The days of a period in weeks that start on Sunday, as a list of `{ id, month, days }`. `days` has seven
 * places, with null outside the period, or `{ id, name, count, level }`. `level` goes from 0, for no songs,
 * to 4. It compares a day with the other days, so that one day with hundreds of songs does not make all the others
 * look empty. `month` is a name above the week in which a month starts.
 */
export const calendarOf = (tracks, added, now = Date.now()) => {
    const { start, end } = boundsOf(added, now);
    const days = listDays(tracks, start, end);
    const counts = [...new Set(days.map(({ count }) => count).filter(count => count > 0))].sort((a, b) => a - b);
    const levelOf = (count) => (count === 0 ? 0 : Math.ceil(((counts.indexOf(count) + 1) / counts.length) * LEVELS));

    const places = [...Array(days[0].date.getDay()).fill(null), ...days.map(({ id, date, count }) => ({
        id,
        name: `${plural(count, 'song')} added on ${describeDate(id)}`,
        month: date.getDate() === 1 ? date.toLocaleDateString([], { month: 'short' }) : null,
        count,
        level: levelOf(count)
    }))];
    return Array.from({ length: Math.ceil(places.length / 7) }, (_, i) => {
        const week = Array.from({ length: 7 }, (_, day) => places[i * 7 + day] ?? null);
        return { id: week.find(Boolean).id, month: week.find(day => day?.month)?.month ?? null, days: week };
    });
};

/** How many songs are how well known, from the least to the best known, for a ColumnChart. Empty if Spotify did not say. */
export const countByPopularity = (tracks) => {
    const bands = tracks.map(({ track }) => popularityBand(track)).filter(band => band !== null);
    return bands.length === 0 ? [] : [0, 20, 40, 60, 80].map(band => ({
        id: band,
        label: describeBand(band).replace(' to ', '-'),
        name: `with a popularity of ${describeBand(band)}`,
        count: bands.filter(other => other === band).length
    }));
};

const MAX_COVERS = 4;
const RECAP_ARTISTS = 2;

/**
 * What was added in each month, the last one first, as `{ id, name, tracks, duration, artists, covers }`. Months
 * without songs are left out. `covers` holds the pictures of up to four different albums, as Spotify sends them.
 */
export const monthlyRecaps = (tracks) => {
    const months = new Map();
    tracks.filter(item => item._addedAtMs > 0).forEach(item => {
        const id = monthOf(new Date(item._addedAtMs));
        if (!months.has(id)) months.set(id, []);
        months.get(id).push(item);
    });
    return [...months].sort(([a], [b]) => b.localeCompare(a)).map(([id, items]) => {
        const albums = new Map(items.map(({ track }) => track.album).filter(album => album?.images?.length > 0).map(album => [album.id, album.images]));
        return {
            id,
            name: describeDate(id),
            tracks: items,
            duration: calculatePlaylistStats(items).duration,
            artists: calculateTopArtists(items).slice(0, RECAP_ARTISTS).map(({ name }) => name),
            covers: [...albums.values()].slice(0, MAX_COVERS)
        };
    });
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
    return { name: new Date(`${best.id}-01T00:00`).toLocaleDateString([], { month: 'short', year: 'numeric' }), count: best.count };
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
