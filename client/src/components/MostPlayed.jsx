import { UserRound } from 'lucide-react';
import { goToSpotifyLogin } from '../config/workflows';
import { TOP_RANGES } from '../hooks/useTopTracks';
import { pickImage } from '../utils/images';
import Button from './Button';
import PlayableCover from './PlayableCover';
import Shelf from './Shelf';

const FIRST = 10;
const COVER_WIDTH = 300;

function ShelfItem({ place, name, note, children }) {
    return (
        <li>
            {children}
            <span className="shelf-text">
                <span className="rank">{place}</span>
                <span className="grow">
                    <strong dir="auto">{name}</strong>
                    {note && <span className="note" dir="auto">{note}</span>}
                </span>
            </span>
        </li>
    );
}

/** What the user played, which Spotify knows, next to what they added, which the rest of Insights shows. */
function MostPlayed({ top, period, playingId, onPreview, onOpenAll }) {
    const range = TOP_RANGES.find(({ id }) => id === period.topRange).label.toLowerCase();
    const isOtherRange = !['365d', '180d', '30d'].includes(period.id);
    const songs = top.items.slice(0, FIRST);
    const artists = top.artists.slice(0, FIRST);

    let message = null;
    if (top.isLoading) message = 'Loading...';
    else if (top.error) message = `This could not be loaded: ${top.error}.`;
    else if (!top.needsLogin && songs.length === 0) message = 'Spotify has no list for this period yet.';

    return (
        <section id="most-played" className="panel" aria-label="What you play most">
            <div className="panel-head">
                <h2>What you play most, {range}</h2>
                {songs.length > 0 && <Button kind="quiet" onClick={onOpenAll}>See all {top.items.length}</Button>}
            </div>
            <p className="note">
                {isOtherRange && `Spotify has no list for this period, so this is the ${range}. `}
                Counted by Spotify from what you played, also songs you did not save. It shares the order, not the number of plays.
            </p>
            {top.needsLogin && (
                <div className="panel-foot">
                    <span>Spotify needs your approval to share what you play.</span>
                    <Button onClick={() => goToSpotifyLogin({ workflow: 'insights' })}>Connect again</Button>
                </div>
            )}
            {message && <p role="status">{message}</p>}
            {songs.length > 0 && (
                <Shelf title="Your top songs">
                    {songs.map(({ track, _selectionKey }, i) => (
                        <ShelfItem key={_selectionKey} place={i + 1} name={track.name} note={track.artists?.map(a => a.name).join(', ')}>
                            <PlayableCover track={track} image={pickImage(track.album?.images, COVER_WIDTH)} playingId={playingId} onPreview={onPreview} />
                        </ShelfItem>
                    ))}
                </Shelf>
            )}
            {songs.length > 0 && artists.length > 0 && (
                <Shelf title="Your top artists">
                    {artists.map(({ id, name, images }, i) => {
                        const image = pickImage(images, COVER_WIDTH);
                        return (
                            <ShelfItem key={id} place={i + 1} name={name}>
                                <span className="cover round">
                                    {image ? <img src={image} alt="" loading="lazy" /> : <UserRound size={32} aria-hidden="true" />}
                                </span>
                            </ShelfItem>
                        );
                    })}
                </Shelf>
            )}
        </section>
    );
}

export default MostPlayed;
