import { memo, useRef } from 'react';
import { ExternalLink, Play, Square } from 'lucide-react';
import { formatDuration } from '../utils/formatters';
import { isTrackUnplayableOrLocal } from '../services/analysis.utils';
import Button from './Button';
import PlayableCover from './PlayableCover';
import RankChange from './RankChange';

function Tag({ kind = '', title, children }) {
    return <span className={`tag ${kind}`} title={title}>{children}</span>;
}

/** Spotify's own search, so that the user can look for another version. */
const searchLink = ({ name, artists = [] }) =>
    `https://open.spotify.com/search/${encodeURIComponent(`${name} ${artists[0]?.name ?? ''}`.trim())}/tracks`;

/** The playlists a song is in: the first by name, the others on hover, focus or tap. A second tap hides them. */
function PlaylistNames({ names }) {
    const wasOpenRef = useRef(false);
    if (names.length <= 1) return <span className="song-playlists"><span className="ellipsis" dir="auto">{names[0]}</span></span>;
    return (
        <span
            className="song-playlists has-more"
            tabIndex={0}
            onPointerDown={e => {
                wasOpenRef.current = document.activeElement === e.currentTarget;
            }}
            onClick={e => {
                // Looking at the names does not tick the song
                e.stopPropagation();
                if (wasOpenRef.current) e.currentTarget.blur();
            }}
        >
            <span className="ellipsis" dir="auto">{names[0]}</span>
            <span className="more">+{names.length - 1}</span>
            <span className="tooltip" role="tooltip">
                {names.map((name, i) => <span key={`${name}-${i}`} dir="auto">{name}</span>)}
            </span>
        </span>
    );
}

function Tags({ item, rank, reason, duplicate, replacement, isLocked, isSolved, searchState }) {
    return (
        <>
            {rank && <Tag>#{rank.place}</Tag>}
            {rank && <RankChange change={rank.change} />}
            {duplicate === 'KEEP' && <Tag kind="good">Keep</Tag>}
            {duplicate === 'REMOVE' && <Tag kind="bad">Extra copy</Tag>}
            {isTrackUnplayableOrLocal(item) && <Tag kind="bad">{item.track.is_local ? 'Local file' : 'Unavailable'}</Tag>}
            {replacement && (
                <Tag kind="good" title={`Playable version found: ${replacement.track.name}`}>{replacement.matchReason}</Tag>
            )}
            {isLocked && <Tag title="The playlist belongs to someone else, so the song can't be deleted or replaced there">Read-only playlist: can&apos;t delete or replace</Tag>}
            {isSolved && <Tag kind="good" title="It is in one of your own playlists or Liked Songs">You have a version that plays</Tag>}
            {searchState === 'searching' && <Tag>Searching Spotify...</Tag>}
            {searchState === 'no-match' && <Tag title="Spotify has no playable song with this title and artist">No match on Spotify</Tag>}
            {searchState === 'failed' && <Tag kind="bad" title="Spotify did not answer. Search again later.">Search failed</Tag>}
            {reason && <Tag>{reason}</Tag>}
        </>
    );
}

/**
 * One song. `rank` is its place in a ranking, as `{ place, change }`. `reason` says why it counts as
 * Arabic. `replacement` is a playable version of an
 * unavailable song. `isLocked` means that the song is only in playlists the user cannot edit, and
 * `isSolved` that the user has the replacement already. `searchState` is 'searching', 'no-match', 'failed' or null. Memoized, because a list
 * can show thousands of rows.
 */
const SongRow = memo(function SongRow({
    item, isTicked, rank, reason, duplicate, replacement, isLocked, isSolved, searchState, playingId, isBusy, hasLargeCover,
    hidesPlaylists, onToggle, onPreview, onReplace
}) {
    const { track } = item;
    const images = track.album?.images || [];
    const cover = images[images.length - 1]?.url;
    // The smallest picture is enough, except for a large cover on a sharp screen
    const sharpCover = hasLargeCover ? images[images.length - 2]?.url : undefined;
    const artists = track.artists?.map(a => a.name).join(', ') || 'Unknown artist';
    const playlists = item.sourcePlaylists || [item.sourcePlaylist?.name].filter(Boolean);
    const isPlayingReplacement = Boolean(replacement) && playingId === replacement.track.id;

    const previewReplacement = () =>
        onPreview(isPlayingReplacement ? null : { id: replacement.track.id, name: replacement.track.name });

    return (
        <li
            className={`song ${isTicked ? 'ticked' : ''}`}
            onClick={e => onToggle(item, !isTicked, { isRange: e.shiftKey })}
            // Shift and click ticks a range of songs, and does not select their text
            onMouseDown={e => e.shiftKey && e.preventDefault()}
        >
            <input
                type="checkbox"
                checked={isTicked}
                // A click also reaches the row, which changes the tick
                onChange={() => {}}
                aria-label={`Select ${track.name}`}
            />
            <PlayableCover track={track} image={cover} sharpImage={sharpCover} playingId={playingId} onPreview={onPreview} />
            <span className="song-main">
                <span className="song-title" dir="auto" data-testid="title">{track.name}</span>
                <span className="song-sub" dir="auto">
                    {artists}
                    {item._releaseYear > 0 && <span className="note">, {item._releaseYear}</span>}
                </span>
                <span className="song-tags">
                    <Tags item={item} rank={rank} reason={reason} duplicate={duplicate} replacement={replacement} isLocked={isLocked} isSolved={isSolved} searchState={searchState} />
                </span>
            </span>
            {hidesPlaylists ? <span className="song-playlists" /> : <PlaylistNames names={playlists} />}
            <span className="song-end">
                <span className="song-time">{formatDuration(track.duration_ms)}</span>
                {/* Spotify has no page for a local file */}
                {track.id && (
                    <a
                        className="song-link"
                        href={`https://open.spotify.com/track/${track.id}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${track.name} in Spotify`}
                        title="Open in Spotify"
                        onClick={e => e.stopPropagation()}
                    >
                        <ExternalLink size={16} aria-hidden="true" />
                    </a>
                )}
            </span>
            {searchState === 'no-match' && (
                <span className="song-actions" onClick={e => e.stopPropagation()}>
                    <a className="button" href={searchLink(track)} target="_blank" rel="noreferrer">
                        <ExternalLink size={18} aria-hidden="true" />
                        <span>Look on Spotify<span className="sr-only"> for {track.name}</span></span>
                    </a>
                </span>
            )}
            {replacement && (
                <span className="song-actions" onClick={e => e.stopPropagation()}>
                    <Button icon={isPlayingReplacement ? Square : Play} onClick={previewReplacement}>
                        {isPlayingReplacement ? 'Stop' : 'Hear new'}
                    </Button>
                    <Button kind="primary" disabled={isBusy} onClick={() => onReplace(item)}>{isLocked ? 'Add to Liked Songs' : 'Replace'}</Button>
                </span>
            )}
        </li>
    );
});

export default SongRow;
