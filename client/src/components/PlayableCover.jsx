import { Music2, Play, Square } from 'lucide-react';

/** The cover of a song, with a button that plays it. `image` is the address of the picture. */
function PlayableCover({ track, image, sharpImage, playingId, onPreview }) {
    const isPlaying = track.id !== null && playingId === track.id;
    const Icon = isPlaying ? Square : Play;
    return (
        <span className="cover">
            {image ? <img src={image} srcSet={sharpImage && `${image}, ${sharpImage} 2x`} alt="" loading="lazy" /> : <Music2 size={18} aria-hidden="true" />}
            {track.id && (
                <button
                    type="button"
                    onClick={(event) => {
                        // A click on the row around it ticks the song
                        event.stopPropagation();
                        onPreview(isPlaying ? null : { id: track.id, name: track.name });
                    }}
                    aria-label={`${isPlaying ? 'Stop' : 'Play'} ${track.name}`}
                    className={isPlaying ? 'playing' : ''}
                >
                    <Icon size={16} fill="currentColor" aria-hidden="true" />
                </button>
            )}
        </span>
    );
}

export default PlayableCover;
