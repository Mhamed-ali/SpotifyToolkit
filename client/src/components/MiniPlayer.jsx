import { X } from 'lucide-react';
import Button from './Button';

function MiniPlayer({ track, onClose }) {
    return (
        <div className="player">
            <iframe
                title={`Spotify preview: ${track.name}`}
                src={`https://open.spotify.com/embed/track/${track.id}?utm_source=generator&theme=0`}
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
            />
            <Button kind="quiet" icon={X} label="Close the player" onClick={onClose} />
        </div>
    );
}

export default MiniPlayer;
