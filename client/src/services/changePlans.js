/**
 * What a confirmation dialog shows, and then runs. It is fixed when the dialog opens, so that a
 * view that changes behind the dialog cannot change what happens.
 */

/** Every copy of a song that is behind one row of the list. */
export const copiesOf = (item) => item._instances || [item];

/**
 * Groups the ticked songs by playlist: `[{ playlist, isEditable, isChecked, copies }]`.
 * When a song is in several playlists the user must choose, unless each copy was picked by itself.
 */
export const planRemoval = (items, { canEdit, isPickedByCopy }) => {
    const groups = new Map();
    items.flatMap(copiesOf).filter(copy => !copy.track.is_local).forEach(copy => {
        const playlist = copy.sourcePlaylist;
        if (!groups.has(playlist.id)) groups.set(playlist.id, { playlist, isEditable: canEdit(playlist), copies: [] });
        groups.get(playlist.id).copies.push(copy);
    });
    const list = [...groups.values()];
    const isPreselected = isPickedByCopy || list.filter(group => group.isEditable).length === 1;
    return list.map(group => ({ ...group, isChecked: group.isEditable && isPreselected }));
};

/**
 * The copies to keep of the duplicate songs of which every copy is ticked, as a set of selection keys.
 * Removing these too would leave nothing of the song. `duplicateGroups` comes from DuplicateDetector.
 */
export const findLastCopies = (items, duplicateGroups) => {
    const ticked = new Set(items.map(item => item._selectionKey));
    return new Set(duplicateGroups.filter(keys => keys.every(key => ticked.has(key))).map(([kept]) => kept));
};

/**
 * Pairs unavailable songs with their replacements: `[{ dead, match, playlists, lockedPlaylists, isChecked }]`, where
 * `playlists` holds those the user can edit and `lockedPlaylists` the others. In a bulk replace only exact
 * matches start ticked. Without a playlist to edit, the replacement goes to Liked Songs, so that is never
 * ticked in a bulk replace.
 */
export const planReplacements = (items, { replacements, canEdit, isBulk }) =>
    items.filter(item => replacements[item.track.id]).map(item => {
        const match = replacements[item.track.id];
        const playlists = new Map(copiesOf(item).map(copy => [copy.sourcePlaylist.id, copy.sourcePlaylist]));
        const editable = [...playlists.values()].filter(canEdit);
        return {
            dead: item.track,
            match,
            playlists: editable,
            lockedPlaylists: [...playlists.values()].filter(playlist => !canEdit(playlist)),
            isChecked: !isBulk || (match.isExact && editable.length > 0)
        };
    });

/**
 * Sorts out which unavailable songs the user can do something about, as sets of track ids. `lockedIds`
 * are only in playlists that the user cannot edit. Of those, `solvedIds` have a replacement that is
 * already in a playlist of the user, so there is nothing left to do. `ownIds` holds the songs in those.
 */
export const sortUnavailable = (unavailable, { replacements, canEdit, ownIds }) => {
    const locked = unavailable.filter(item => !copiesOf(item).some(copy => canEdit(copy.sourcePlaylist)));
    // The same title by another artist can be another song, so having that one solves nothing
    const isSolved = ({ track }) => replacements[track.id]?.tier >= 1 && ownIds.has(replacements[track.id].track.id);
    return {
        lockedIds: new Set(locked.map(item => item.track.id).filter(Boolean)),
        solvedIds: new Set(locked.filter(isSolved).map(item => item.track.id))
    };
};
