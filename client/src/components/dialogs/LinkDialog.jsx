import { useState } from 'react';
import Button from '../Button';
import Modal from '../Modal';

/** `onOpen(text)` returns why the playlist could not be opened, or null when it is open. */
function LinkDialog({ onOpen, onClose }) {
    const [link, setLink] = useState('');
    const [error, setError] = useState(null);
    const [isLoading, setIsLoading] = useState(false);

    const open = async () => {
        if (!link.trim() || isLoading) return;
        setIsLoading(true);
        setError(await onOpen(link));
        setIsLoading(false);
    };

    return (
        <Modal
            title="Open a playlist link"
            onClose={onClose}
            actions={(
                <>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button kind="primary" onClick={open} disabled={isLoading}>{isLoading ? 'Opening...' : 'Open playlist'}</Button>
                </>
            )}
        >
            <label className="field" htmlFor="playlist-link">
                In Spotify, choose Share on a playlist, then Copy link
                <input
                    id="playlist-link"
                    type="text"
                    value={link}
                    onChange={e => setLink(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && open()}
                    placeholder="https://open.spotify.com/playlist/..."
                />
            </label>
            {error && <p className="error" role="alert">{error}</p>}
        </Modal>
    );
}

export default LinkDialog;
