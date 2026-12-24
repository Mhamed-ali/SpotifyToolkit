import { useState } from 'react';
import Button from '../Button';
import Modal from '../Modal';

/** `plan` comes from planRemoval. */
function RemoveDialog({ plan, needsChoice, isBusy, progressText, onRemove, onClose }) {
    const [groups, setGroups] = useState(plan);
    const chosen = groups.filter(group => group.isChecked);
    const count = chosen.reduce((sum, group) => sum + group.copies.length, 0);
    const label = `Remove ${count.toLocaleString()} from ${chosen.length} playlist${chosen.length === 1 ? '' : 's'}`;

    const toggle = (playlistId) => setGroups(prev => prev.map(group =>
        group.playlist.id === playlistId ? { ...group, isChecked: !group.isChecked } : group));

    return (
        <Modal
            title="Remove these songs?"
            onClose={onClose}
            actions={(
                <>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button kind="danger" onClick={() => onRemove(chosen)} disabled={isBusy || count === 0}>
                        {isBusy ? progressText || 'Removing...' : label}
                    </Button>
                </>
            )}
        >
            <p>
                {needsChoice
                    ? 'These songs are in more than one playlist. Choose where to remove them.'
                    : 'They will be removed from the playlists ticked below.'}
                {' '}A backup is saved first.
            </p>
            <div className="dialog-list">
                {groups.map(({ playlist, isEditable, isChecked, copies }) => (
                    <div key={playlist.id}>
                        <label className="check">
                            <input
                                type="checkbox"
                                checked={isChecked}
                                disabled={!isEditable || isBusy}
                                onChange={() => toggle(playlist.id)}
                            />
                            <span>
                                <strong dir="auto">{playlist.name} ({copies.length})</strong>
                                {!isEditable && <span className="note">You can&apos;t edit this playlist</span>}
                            </span>
                        </label>
                        <ul className="note">
                            {copies.map(copy => (
                                <li key={copy._selectionKey} dir="auto">
                                    {copy.track.name}, {copy.track.artists?.[0]?.name || 'Unknown artist'}
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
        </Modal>
    );
}

export default RemoveDialog;
