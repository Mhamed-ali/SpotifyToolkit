import { useState } from 'react';
import Button from './Button';
import SongList from './SongList';

const NOTHING = [];

/** The name of a playlist, which closes and opens its songs, after a box that ticks all its extra copies or none. */
function GroupHeading({ name, ticks, isOpen, onToggle, onToggleAll }) {
    const action = `${ticks.isAll ? 'Select none' : 'Select all extra copies'} in ${name}`;
    return (
        <div className="song-group-head">
            <label title={action}>
                <input
                    type="checkbox"
                    checked={ticks.isAll}
                    ref={box => {
                        if (box) box.indeterminate = ticks.count > 0 && !ticks.isAll;
                    }}
                    disabled={ticks.targets.length === 0 && ticks.count === 0}
                    onChange={onToggleAll}
                    aria-label={action}
                />
            </label>
            <h2>
                <button type="button" aria-expanded={isOpen} onClick={onToggle}>
                    <span className="grow" dir="auto">{name}</span>
                    <span className="note">{ticks.text}</span>
                </button>
            </h2>
        </div>
    );
}

/**
 * The songs of the open tool under the name of their playlist. Each playlist can be closed. The songs of a
 * closed one stay ticked, so its heading says how many are. `groups` comes from groupByPlaylist, and
 * `listProps` are those of SongList. `summarizeTicks(tracks)` and `onToggleAll(tracks)` come from useTicks.
 */
function PlaylistGroups({ groups, summarizeTicks, onToggleAll, ...listProps }) {
    const [closedIds, setClosedIds] = useState(() => new Set());

    if (groups.length === 0) return <SongList tracks={NOTHING} {...listProps} />;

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
                            ticks={summarizeTicks(tracks)}
                            isOpen={isOpen}
                            onToggle={() => toggle(playlist.id)}
                            onToggleAll={() => onToggleAll(tracks)}
                        />
                        {isOpen && <SongList tracks={tracks} hidesPlaylists {...listProps} />}
                    </section>
                );
            })}
        </div>
    );
}

export default PlaylistGroups;
