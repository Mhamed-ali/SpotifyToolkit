import { describeAgo } from '../utils/formatters';
import { pickImage } from '../utils/images';
import Button from './Button';
import PlayableCover from './PlayableCover';

const FIRST = 6;
const COVER_WIDTH = 64;

/** The songs the user played last, and when. `items` comes from useTopTracks. */
function LastPlayed({ items, playingId, onPreview, onOpenAll }) {
    return (
        <section className="panel" aria-label="Last played">
            <div className="panel-head">
                <h2>Last played</h2>
                <Button kind="quiet" onClick={onOpenAll}>See all</Button>
            </div>
            <ol className="last-played">
                {items.slice(0, FIRST).map(({ track, _selectionKey, _addedAtMs: playedAt }) => (
                    <li key={_selectionKey}>
                        <PlayableCover track={track} image={pickImage(track.album?.images, COVER_WIDTH)} playingId={playingId} onPreview={onPreview} />
                        <span className="grow">
                            <strong className="ellipsis" dir="auto">{track.name}</strong>
                            <span className="note ellipsis" dir="auto">{track.artists?.map(a => a.name).join(', ')}</span>
                        </span>
                        {playedAt > 0 && (
                            <time className="note" dateTime={new Date(playedAt).toISOString()} title={new Date(playedAt).toLocaleString()}>
                                {describeAgo(playedAt)}
                            </time>
                        )}
                    </li>
                ))}
            </ol>
        </section>
    );
}

export default LastPlayed;
