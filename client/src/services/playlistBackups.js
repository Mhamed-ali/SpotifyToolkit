const MAX_CHANGES = 40;
// Browsers give a site about 5 million characters. Smart playlists and settings need some of them
const MAX_LENGTH = 4_000_000;
const FILE_TYPE = 'spotify-toolkit-backups';

const storageKey = (userId) => `toolkit_backups_${userId}`;

// Ids and URIs from a file end up in requests to Spotify, so their form is checked
const isBackup = (entry) =>
    [entry?.id, entry?.playlistName, entry?.action].every(value => typeof value === 'string') &&
    /^\w+$/.test(entry.playlistId) &&
    !Number.isNaN(Date.parse(entry.at)) &&
    Array.isArray(entry.uris) &&
    entry.uris.every(uri => uri === null || String(uri).startsWith('spotify:')) &&
    ['string', 'undefined'].includes(typeof entry.changeId) &&
    (entry.added === undefined ||
        (Array.isArray(entry.added) && entry.added.every(uri => /^spotify:(track|episode):/.test(uri))));

// Earlier versions saved backups without a `changeId`
const changeIdOf = (backup) => backup.changeId ?? backup.id;

/** Newest first. A damaged entry in storage counts as no backups. */
export const listBackups = (userId, storage = localStorage) => {
    try {
        const saved = JSON.parse(storage.getItem(storageKey(userId)));
        return Array.isArray(saved) ? saved : [];
    } catch {
        return [];
    }
};

/**
 * The changes that can be undone, newest first: `{ id, at, action, backups }`. One change can touch
 * several playlists. Its backups belong together, because undoing only half of a move loses songs.
 */
export const listChanges = (userId, storage = localStorage) => {
    const changes = new Map();
    listBackups(userId, storage).forEach(backup => {
        const id = changeIdOf(backup);
        if (!changes.has(id)) changes.set(id, { id, at: backup.at, action: backup.action, backups: [] });
        changes.get(id).backups.unshift(backup);
    });
    return [...changes.values()];
};

/**
 * Saves the backups, without the oldest changes if there is no room for all. Changes go as a whole,
 * and the newest one never does. Returns the backups that were saved: none if that change does not fit.
 */
const store = (userId, backups, storage) => {
    const ids = [...new Set(backups.map(changeIdOf))].slice(0, MAX_CHANGES);
    for (; ids.length > 0; ids.pop()) {
        const kept = backups.filter(backup => ids.includes(changeIdOf(backup)));
        const text = JSON.stringify(kept);
        if (text.length > MAX_LENGTH && ids.length > 1) continue;
        try {
            storage.setItem(storageKey(userId), text);
            return kept;
        } catch {
            // Full. Tries again without the oldest change
        }
    }
    return [];
};

/**
 * Saves a playlist's songs and order in this browser, before the app changes them. `added` holds
 * the songs that the change is about to add, so that undoing it can take them out again. Backups
 * of the same change share a `changeId`.
 * Older changes are dropped to make room. Throws if the new one cannot be saved, so that
 * callers stop before changing anything.
 */
export const saveBackup = (userId, { action, playlistId, playlistName, uris, added, changeId }, storage = localStorage) => {
    if (!userId) throw new Error('Your Spotify profile is not loaded yet');
    const at = new Date().toISOString();
    const backup = { id: `${at}-${Math.random().toString(36).slice(2, 8)}`, at, action, playlistId, playlistName, uris, added, changeId };
    if (store(userId, [backup, ...listBackups(userId, storage)], storage).length === 0) {
        throw new Error('A backup could not be saved in this browser');
    }
    return backup;
};

/** The text of a file that holds all backups, to keep outside the browser. */
export const exportBackups = (userId, storage = localStorage) =>
    JSON.stringify({ type: FILE_TYPE, version: 1, userId, backups: listBackups(userId, storage) }, null, 1);

/**
 * Adds the backups from a file to those in this browser. Returns how many were new, and how many
 * of those did not fit. Throws if the file is not a backup file of this user.
 */
export const importBackups = (userId, text, storage = localStorage) => {
    let file;
    try {
        file = JSON.parse(text);
    } catch {
        file = null;
    }
    if (file?.type !== FILE_TYPE || !Array.isArray(file.backups) || !file.backups.every(isBackup)) {
        throw new Error('This is not a backup file from this app');
    }
    if (file.userId !== userId) throw new Error('This file belongs to another Spotify account');

    const current = listBackups(userId, storage);
    const known = new Set(current.map(backup => backup.id));
    const added = file.backups.filter(backup => !known.has(backup.id));
    if (added.length === 0) return { added: 0, dropped: 0 };

    const newestFirst = [...current, ...added].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    const kept = new Set(store(userId, newestFirst, storage).map(backup => backup.id));
    const stored = added.filter(backup => kept.has(backup.id)).length;
    return { added: stored, dropped: added.length - stored };
};
