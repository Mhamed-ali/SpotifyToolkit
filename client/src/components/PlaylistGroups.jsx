import { useState } from 'react';
import Button from './Button';
import SongList from './SongList';

const NOTHING = [];

/** The name of a playlist, which closes and opens its songs, after a box that ticks all of them or none. */
function GroupHeading({ name, count, selectedCount, isOpen, onToggle, onTickAll }) {
    const isAllSelected = selectedCount === count;
    const action = `${isAllSelected ? 'Select none' : 'Select all'} in ${name}`;
    return (
        <div className="song-group-head">
            <label title={action}>
                <input
                    type="checkbox"
                    checked={isAllSelected}
                    ref={box => {
                        if (box) box.indeterminate = selectedCount > 0 && !isAllSelected;
                    }}
                    onChange={() => onTickAll(!isAllSelected)}
                    aria-label={action}
                />
            </label>
            <h2>
                <button type="button" aria-expanded={isOpen} onClick={onToggle}>
                    <span className="grow" dir="auto">{name}</span>
                    <span className="note">{selectedCount.toLocaleString()} of {count.toLocaleString()} selected</span>
                </button>
            </h2>
        </div>
    );
}

/**
 * The songs of the open tool under the name of their playlist. Each playlist can be closed. The songs of a
 * closed one stay ticked, so its heading says how many are. `groups` comes from groupByPlaylist, and
 * `listProps` are those of SongList. `onTickAll(tracks, isOn)` ticks the songs of one playlist.
 */
function PlaylistGroups({ groups, isTicked, onTickAll, ...listProps }) {
    const [closedIds, setClosedIds] = useState(() => new Set());

    if (groups.length === 0) return <SongList tracks={NOTHING} isTicked={isTicked} {...listProps} />;

    const isAllClosed = groups.every(({ playlist }) => closedIds.has(playlist.id));
    const toggle = (id) => setClosedIds(prev => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
    });

    return (
        <div className="song-groups">
            {groups.length > 1 && (
                <div className="song-groups-bar">
                    <span className="note">In {groups.length.toLocaleString()} playlists</span>
                    <Button
                        kind="quiet"
                        onClick={() => setClosedIds(new Set(isAllClosed ? NOTHING : groups.map(({ playlist }) => playlist.id)))}
                    >
                        {isAllClosed ? 'Expand all' : 'Collapse all'}
                    </Button>
                </div>
            )}
            {groups.map(({ playlist, tracks }) => {
                const isOpen = !closedIds.has(playlist.id);
                return (
                    <section key={playlist.id} className="song-group">
                        <GroupHeading
                            name={playlist.name || 'Untitled playlist'}
                            count={tracks.length}
                            selectedCount={tracks.filter(isTicked).length}
                            isOpen={isOpen}
                            onToggle={() => toggle(playlist.id)}
                            onTickAll={isOn => onTickAll(tracks, isOn)}
                        />
                        {isOpen && <SongList tracks={tracks} isTicked={isTicked} hidesPlaylists {...listProps} />}
                    </section>
                );
            })}
        </div>
    );
}

export default PlaylistGroups;
