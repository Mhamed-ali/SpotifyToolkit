import { Music2, UserRound } from 'lucide-react';
import { goToSpotifyLogin } from '../config/workflows';
import { TOP_RANGES } from '../hooks/useTopTracks';
import Button from './Button';

const FIRST = 5;

const smallest = (images = []) => images[images.length - 1]?.url;

function ShortList({ title, rows, icon: Icon, isRound }) {
    return (
        <div>
            <h3>{title}</h3>
            <ol className="ranking" aria-label={title}>
                {rows.map(({ id, name, note, image }, i) => (
                    <li key={id}>
                        <span className="rank">{i + 1}</span>
                        <span className={`cover ${isRound ? 'round' : ''}`}>
                            {image ? <img src={image} alt="" loading="lazy" /> : <Icon size={18} aria-hidden="true" />}
                        </span>
                        <span className="grow">
                            <strong dir="auto">{name}</strong>
                            {note && <span className="note" dir="auto">{note}</span>}
                        </span>
                    </li>
                ))}
            </ol>
        </div>
    );
}

/** What the user played, which Spotify knows, next to what they added, which the rest of Insights shows. */
function MostPlayed({ top, period, onOpenAll }) {
    const range = TOP_RANGES.find(({ id }) => id === period.topRange).label.toLowerCase();
    const isOtherRange = !['365d', '180d', '30d'].includes(period.id);
    const songs = top.items.slice(0, FIRST).map(({ track, _selectionKey }) => ({
        id: _selectionKey,
        name: track.name,
        note: track.artists?.map(a => a.name).join(', '),
        image: smallest(track.album?.images)
    }));
    const artists = top.artists.slice(0, FIRST).map(({ id, name, images }) => ({ id, name, image: smallest(images) }));

    let message = null;
    if (top.isLoading) message = 'Loading...';
    else if (top.error) message = `This could not be loaded: ${top.error}.`;
    else if (!top.needsLogin && songs.length === 0) message = 'Spotify has no list for this period yet.';

    return (
        <section className="panel" aria-label="What you play most">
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
                <div className="charts two">
                    <ShortList title="Your top songs" rows={songs} icon={Music2} />
                    {artists.length > 0 && <ShortList title="Your top artists" rows={artists} icon={UserRound} isRound />}
                </div>
            )}
        </section>
    );
}

export default MostPlayed;
