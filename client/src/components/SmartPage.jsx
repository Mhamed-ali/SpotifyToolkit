import { ExternalLink, RefreshCw, X } from 'lucide-react';
import { genreNameOf } from '../services/analysis.utils';
import { describeRule } from '../services/smartPlaylists';
import Button from './Button';

const plural = (count, word) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;

/**
 * `entries` is a list of `{ rule, playlist, isUnsure, newSongs }`. `playlist` is undefined if it is gone, and
 * `isUnsure` says that the new songs cannot be known, because a playlist did not load.
 */
function SmartPage({ entries, isLoading, isBusy, updatingId, onUpdate, onOpen, onForget }) {
    if (entries.length === 0) {
        return (
            <div className="empty left">
                <h2>No smart playlists yet</h2>
                <p>A smart playlist remembers what you were looking at, such as Arabic songs added this year. When you like new songs that fit, one tap adds them.</p>
                <ol>
                    <li>Open All songs, Arabic songs, Unsorted or Insights.</li>
                    <li>Choose the filters you want.</li>
                    <li>Choose Save to playlist, and tick Keep it up to date.</li>
                </ol>
            </div>
        );
    }
    return (
        <ul className="smart-list">
            {entries.map(({ rule, playlist, isUnsure, newSongs }) => {
                let status = `${plural(newSongs.length, 'new song')} to add`;
                if (!playlist) status = 'This playlist is no longer in your library.';
                else if (isLoading) status = 'Looking for new songs...';
                else if (isUnsure) status = 'Not checked, because a playlist did not load';
                else if (newSongs.length === 0) status = 'Up to date';
                return (
                    <li key={rule.id} className="panel" aria-label={rule.playlistName}>
                        <div className="grow">
                            <h2 dir="auto">{playlist?.name ?? rule.playlistName}</h2>
                            <p dir="auto">{describeRule(rule, genreNameOf(rule.filters.genreId))}</p>
                            <p className="note">
                                <strong>{status}</strong>, last updated {new Date(rule.updatedAt).toLocaleDateString([], { dateStyle: 'medium' })}
                            </p>
                        </div>
                        <Button
                            kind="primary"
                            icon={RefreshCw}
                            disabled={isBusy || isLoading || !playlist || newSongs.length === 0}
                            onClick={() => onUpdate(rule, playlist, newSongs)}
                        >
                            {updatingId === rule.id ? 'Updating...' : 'Update'}
                        </Button>
                        {playlist && <Button icon={ExternalLink} onClick={() => onOpen(playlist)}>Open</Button>}
                        <Button kind="quiet" icon={X} label="Stop updating this playlist" onClick={() => onForget(rule)} />
                    </li>
                );
            })}
        </ul>
    );
}

export default SmartPage;
