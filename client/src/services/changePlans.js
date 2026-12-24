/**
 * What a confirmation dialog shows, and then runs. It is fixed when the dialog opens, so that a
 * view that changes behind the dialog cannot change what happens.
 */

/** Every copy of a song that is behind one row of the list. */
const copiesOf = (item) => item._instances || [item];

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
 * Pairs unavailable songs with their replacements: `[{ dead, match, playlists, isChecked }]`, where
 * `playlists` holds those the user can edit. In a bulk replace only exact matches start ticked.
 */
export const planReplacements = (items, { replacements, canEdit, isBulk }) =>
    items.filter(item => replacements[item.track.id]).map(item => {
        const match = replacements[item.track.id];
        const playlists = new Map(copiesOf(item).map(copy => [copy.sourcePlaylist.id, copy.sourcePlaylist]));
        return {
            dead: item.track,
            match,
            playlists: [...playlists.values()].filter(canEdit),
            isChecked: !isBulk || match.isExact
        };
    });
