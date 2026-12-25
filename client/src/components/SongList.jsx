import { useState } from 'react';
import Button from './Button';
import SongRow from './SongRow';

const FIRST_ROWS = 120;
const MORE_ROWS = 250;

/**
 * The songs of the open tool. Shows the first rows only, until the user asks for more; give it a
 * new `key` to start again. `duplicateStatus` maps selection keys to 'KEEP' or 'REMOVE', and `ranks`
 * maps them to places in a ranking. Both can be null. `hidesPlaylists` leaves out the names of the
 * playlists, for a list that is under one already.
 */
function SongList({
    tracks, isLoading, emptyText, showReasons, isTicked, duplicateStatus, ranks, replacementSearch, playingId, isBusy,
    hasLargeCovers = false, hidesPlaylists = false, onToggle, onPreview, onReplace
}) {
    const [limit, setLimit] = useState(FIRST_ROWS);

    if (tracks.length === 0) {
        return <p className="empty" role="status">{isLoading ? 'Loading your songs...' : emptyText}</p>;
    }

    const { replacements, noMatchIds, failedIds, lockedIds, solvedIds, progress } = replacementSearch;
    const searchStateOf = ({ track }) => {
        if (track.is_playable !== false || track.is_local || replacements[track.id]) return null;
        if (failedIds.has(track.id)) return 'failed';
        if (noMatchIds.has(track.id)) return 'no-match';
        return progress ? 'searching' : null;
    };

    return (
        <>
            <ul className="songs">
                {tracks.slice(0, limit).map(item => (
                    <SongRow
                        key={item._selectionKey}
                        item={item}
                        isTicked={isTicked(item)}
                        rank={ranks?.get(item._selectionKey)}
                        reason={showReasons ? item._arabicReason : null}
                        duplicate={duplicateStatus?.[item._selectionKey]}
                        replacement={item.track.is_playable === false && !solvedIds.has(item.track.id)
                            ? replacements[item.track.id]
                            : undefined}
                        isLocked={lockedIds.has(item.track.id)}
                        isSolved={solvedIds.has(item.track.id)}
                        searchState={searchStateOf(item)}
                        playingId={playingId}
                        isBusy={isBusy}
                        hasLargeCover={hasLargeCovers}
                        hidesPlaylists={hidesPlaylists}
                        onToggle={onToggle}
                        onPreview={onPreview}
                        onReplace={onReplace}
                    />
                ))}
            </ul>
            {tracks.length > limit && (
                <div className="show-more">
                    <span>{limit.toLocaleString()} of {tracks.length.toLocaleString()} songs shown</span>
                    <Button onClick={() => setLimit(limit + MORE_ROWS)}>Show {MORE_ROWS} more</Button>
                    <Button onClick={() => setLimit(tracks.length)}>Show all</Button>
                </div>
            )}
        </>
    );
}

export default SongList;
