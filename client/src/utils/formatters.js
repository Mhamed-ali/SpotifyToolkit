/**
 * Shared formatting utilities (Single Source of Truth - DRY)
 */

export const formatDuration = (ms) => {
    if (!ms || typeof ms !== 'number' || ms < 0) return '0:00';
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
};

export const extractReleaseYear = (dateString) => {
    if (!dateString || typeof dateString !== 'string') return '';
    return dateString.substring(0, 4);
};

/** A count with its word, such as "1 song" or "1,200 songs". */
export const plural = (count, word) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;

/** The day on the clock of the user, such as "2026-12-24". */
export const toDay = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(number => String(number).padStart(2, '0')).join('-');

/** A year, month or day such as "2026", "2026-12" or "2026-12-24", in words. */
export const describeDate = (text) => {
    const [year, month, day] = text.split('-').map(Number);
    if (day) return new Date(year, month - 1, day).toLocaleDateString([], { dateStyle: 'medium' });
    if (month) return new Date(year, month - 1).toLocaleDateString([], { month: 'long', year: 'numeric' });
    return text;
};

const AGO_UNITS = [['day', 24 * 60 * 60 * 1000], ['hour', 60 * 60 * 1000], ['minute', 60 * 1000]];

/** How long ago something was, such as "3 hours ago". */
export const describeAgo = (time, now = Date.now()) => {
    const passed = Math.max(0, now - time);
    const [unit, size] = AGO_UNITS.find(([, length]) => passed >= length) ?? AGO_UNITS.at(-1);
    return new Intl.RelativeTimeFormat([], { numeric: 'auto' }).format(-Math.floor(passed / size), unit);
};
