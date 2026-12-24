import { useState } from 'react';
import { formatDuration } from '../../utils/formatters';
import Button from '../Button';
import Modal from '../Modal';

const describeTrack = ({ name, artists, duration_ms: duration }) =>
    `${name}, ${artists?.map(a => a.name).join(', ')} (${formatDuration(duration)})`;

/** `plan` comes from planReplacements. */
function ReplaceDialog({ plan, isBusy, progressText, onReplace, onClose }) {
    const [rows, setRows] = useState(plan);
    const [alsoLike, setAlsoLike] = useState(false);
    const chosen = rows.filter(row => row.isChecked);
    const canLike = chosen.some(row => row.playlists.length === 0);
    const hasWork = chosen.some(row => row.playlists.length > 0 || alsoLike);

    const toggle = (id) => setRows(prev => prev.map(row =>
        row.dead.id === id ? { ...row, isChecked: !row.isChecked } : row));

    return (
        <Modal
            title="Replace unavailable songs?"
            isWide
            onClose={onClose}
            actions={(
                <>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button kind="primary" onClick={() => onReplace(chosen, { alsoLike })} disabled={isBusy || !hasWork}>
                        {isBusy ? progressText || 'Replacing...' : `Replace ${chosen.length} ticked`}
                    </Button>
                </>
            )}
        >
            <p>Compare each pair first. Songs marked &quot;Check this one&quot; may be a different version or a different song. A backup is saved first.</p>
            <div className="dialog-list">
                {rows.map(({ dead, match, playlists, isChecked }) => (
                    <label key={dead.id} className="check">
                        <input type="checkbox" checked={isChecked} disabled={isBusy} onChange={() => toggle(dead.id)} />
                        <span>
                            <span className="note" dir="auto">Old: {describeTrack(dead)}</span>
                            <strong dir="auto">New: {describeTrack(match.track)}</strong>
                            <span className={match.isExact ? 'note' : 'note warn'}>
                                {match.isExact ? 'Exact match' : 'Check this one'}, {playlists.length > 0
                                    ? `in ${playlists.map(p => p.name).join(', ')}`
                                    : "in a playlist you can't edit"}
                            </span>
                        </span>
                    </label>
                ))}
            </div>
            {canLike && (
                <label className="check boxed">
                    <input type="checkbox" checked={alsoLike} onChange={e => setAlsoLike(e.target.checked)} />
                    <span>Add replacements for playlists I can&apos;t edit to my Liked Songs</span>
                </label>
            )}
        </Modal>
    );
}

export default ReplaceDialog;
