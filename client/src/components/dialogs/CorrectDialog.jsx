import { useState } from 'react';
import Button from '../Button';
import Modal from '../Modal';

const MAX_NAMES = 5;

/** Marks the songs as Arabic or not, alone or together with everything by their main artists. */
function CorrectDialog({ items, isArabic, onCorrect, onClose }) {
    const [wholeArtists, setWholeArtists] = useState(false);
    const artists = [...new Set(items.map(item => item.track.artists?.[0]?.name).filter(Boolean))];
    const hiddenCount = artists.length - MAX_NAMES;

    return (
        <Modal
            title={isArabic ? 'Mark as Arabic' : 'Mark as not Arabic'}
            onClose={onClose}
            actions={(
                <>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button kind="primary" onClick={() => onCorrect({ wholeArtists })}>Remember</Button>
                </>
            )}
        >
            <p>This only changes how the app sorts songs. Nothing changes on Spotify, and this browser remembers it.</p>
            <label className="check boxed">
                <input type="radio" name="correct" checked={!wholeArtists} onChange={() => setWholeArtists(false)} />
                <strong>Only {items.length === 1 ? 'this song' : `these ${items.length} songs`}</strong>
            </label>
            {artists.length > 0 && (
                <label className="check boxed">
                    <input type="radio" name="correct" checked={wholeArtists} onChange={() => setWholeArtists(true)} />
                    <span>
                        <strong>Every song by {artists.length === 1 ? 'this artist' : 'these artists'}</strong>
                        <span className="note" dir="auto">
                            {artists.slice(0, MAX_NAMES).join(', ')}{hiddenCount > 0 && ` and ${hiddenCount} more`}
                        </span>
                    </span>
                </label>
            )}
        </Modal>
    );
}

export default CorrectDialog;
