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
