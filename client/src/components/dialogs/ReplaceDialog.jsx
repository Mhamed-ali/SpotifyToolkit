import { useState } from 'react';
import { formatDuration } from '../../utils/formatters';
import Button from '../Button';
import Modal from '../Modal';

const describeTrack = ({ name, artists, duration_ms: duration }) =>
    `${name}, ${artists?.map(a => a.name).join(', ')} (${formatDuration(duration)})`;

const plural = (count) => `${count.toLocaleString()} ${count === 1 ? 'song' : 'songs'}`;
const nameAll = (playlists) => playlists.map(({ name }) => `"${name}"`).join(', ');

/** What happens to one pair when it is ticked. */
const describeResult = ({ playlists, lockedPlaylists }) => [
    lockedPlaylists.length > 0 &&
        `${nameAll(lockedPlaylists)} ${lockedPlaylists.length === 1 ? 'is a read-only playlist' : 'are read-only playlists'} of someone else, so the old song can't be deleted or replaced there.`,
    playlists.length > 0 ? `The new song takes its place in ${nameAll(playlists)}.` : 'The new song is added to your Liked Songs instead.'
].filter(Boolean).join(' ');

const describeAction = (replaced, liked) => {
    if (replaced > 0 && liked > 0) return `Replace ${replaced}, add ${liked} to Liked Songs`;
    if (liked > 0) return `Add ${plural(liked)} to Liked Songs`;
    return `Replace ${plural(replaced)}`;
};

/** `plan` comes from planReplacements. */
function ReplaceDialog({ plan, isBusy, progressText, onReplace, onClose }) {
    const [rows, setRows] = useState(plan);
    const chosen = rows.filter(row => row.isChecked);
    const replacedCount = chosen.filter(row => row.playlists.length > 0).length;

    const toggle = (id) => setRows(prev => prev.map(row =>
        row.dead.id === id ? { ...row, isChecked: !row.isChecked } : row));

    return (
        <Modal
            title="Use versions that play?"
            isWide
            onClose={onClose}
            actions={(
                <>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button kind="primary" onClick={() => onReplace(chosen)} disabled={isBusy || chosen.length === 0}>
                        {isBusy ? progressText || 'Replacing...' : describeAction(replacedCount, chosen.length - replacedCount)}
                    </Button>
                </>
            )}
        >
            <p>Spotify no longer plays the old songs, but it has the new ones. Only ticked songs change, and playlists are backed up first.</p>
            <div className="dialog-list">
                {rows.map(({ isChecked, ...row }) => (
                    <label key={row.dead.id} className="check">
                        <input type="checkbox" checked={isChecked} disabled={isBusy} onChange={() => toggle(row.dead.id)} />
                        <span>
                            <span className="note" dir="auto">Old, no longer plays: {describeTrack(row.dead)}</span>
                            <strong dir="auto">New: {describeTrack(row.match.track)}</strong>
                            <span className={row.match.isExact ? 'note' : 'note warn'}>
                                {row.match.isExact ? 'Same song.' : 'Check this one: it may be another version or another song.'}
                            </span>
                            <span className="note">{describeResult(row)}</span>
                        </span>
                    </label>
                ))}
            </div>
        </Modal>
    );
}

export default ReplaceDialog;
