import { useState } from 'react';
import Button from './Button';
import SongList from './SongList';

const NOTHING = [];

/**
 * The songs of the open tool under the name of their playlist. Each playlist can be closed. The songs of a
 * closed one stay ticked, so its heading says how many are. `groups` comes from groupByPlaylist, and
 * `listProps` are those of SongList.
 */
function PlaylistGroups({ groups, isTicked, ...listProps }) {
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
                <div className="song-groups-head">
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
                        <h2>
                            <button type="button" aria-expanded={isOpen} onClick={() => toggle(playlist.id)}>
                                <span className="grow" dir="auto">{playlist.name || 'Untitled playlist'}</span>
                                <span className="note">
                                    {tracks.filter(isTicked).length.toLocaleString()} of {tracks.length.toLocaleString()} selected
                                </span>
                            </button>
                        </h2>
                        {isOpen && <SongList tracks={tracks} isTicked={isTicked} hidesPlaylists {...listProps} />}
                    </section>
                );
            })}
        </div>
    );
}

export default PlaylistGroups;
