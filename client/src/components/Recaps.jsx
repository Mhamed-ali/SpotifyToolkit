import { useMemo, useState } from 'react';
import { Music2 } from 'lucide-react';
import { monthlyRecaps } from '../services/insights';
import { plural } from '../utils/formatters';
import { pickImage } from '../utils/images';
import Button from './Button';
import Shelf from './Shelf';

const FIRST = 12;
const COVER_WIDTH = 100;
const COLLAGE = 4;

/** Four pictures, or one when there are not enough. */
function Collage({ covers }) {
    const isWhole = covers.length < COLLAGE;
    return (
        <span className={`cover ${isWhole ? '' : 'collage'}`}>
            {covers.length === 0 && <Music2 size={32} aria-hidden="true" />}
            {(isWhole ? covers.slice(0, 1) : covers).map((images, i) => (
                <img key={i} src={pickImage(images, isWhole ? COVER_WIDTH * 2 : COVER_WIDTH)} alt="" loading="lazy" />
            ))}
        </span>
    );
}

/** What was added in each month. `onSave(recap)` gets an entry of monthlyRecaps, and is null while songs still load. `onOpen` gets its id. */
function Recaps({ tracks, onOpen, onSave }) {
    const recaps = useMemo(() => monthlyRecaps(tracks), [tracks]);
    const [isAllShown, setIsAllShown] = useState(false);
    if (recaps.length === 0) return null;
    return (
        <section id="recaps" className="panel" aria-label="Monthly recaps">
            <div className="panel-head">
                <h2>Monthly recaps</h2>
                {recaps.length > FIRST && (
                    <Button kind="quiet" onClick={() => setIsAllShown(!isAllShown)}>
                        {isAllShown ? 'Show fewer' : `Show all ${recaps.length} months`}
                    </Button>
                )}
            </div>
            <Shelf title="Months" heading={<p className="note grow">The songs you added in each month, the last one first.</p>}>
                {(isAllShown ? recaps : recaps.slice(0, FIRST)).map(recap => (
                    <li key={recap.id} className="recap">
                        <Collage covers={recap.covers} />
                        <strong>{recap.name}</strong>
                        <span className="note">{plural(recap.tracks.length, 'song')}, {recap.duration}</span>
                        <span className="note recap-artists" dir="auto">{recap.artists.join(', ')}</span>
                        <span className="recap-actions">
                            <Button aria-label={`Save ${recap.name} as a playlist`} disabled={!onSave} onClick={() => onSave(recap)}>Save</Button>
                            <Button kind="quiet" aria-label={`Open ${recap.name}`} onClick={() => onOpen(recap.id)}>Open</Button>
                        </span>
                    </li>
                ))}
            </Shelf>
        </section>
    );
}

export default Recaps;
