import { useState } from 'react';
import { plural } from '../../utils/formatters';
import Button from '../Button';
import Modal from '../Modal';

/** `plan` comes from planRemoval, and `lastCopies` from findLastCopies. They stay, unless the user says otherwise. */
function RemoveDialog({ plan, lastCopies, needsChoice, isBusy, progressText, onRemove, onClose }) {
    const [allGroups, setGroups] = useState(plan);
    const [keepsOne, setKeepsOne] = useState(true);
    const groups = allGroups
        .map(group => (keepsOne ? { ...group, copies: group.copies.filter(copy => !lastCopies.has(copy._selectionKey)) } : group))
        .filter(group => group.copies.length > 0);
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
            {lastCopies.size > 0 && (
                <label className="check boxed">
                    <input type="checkbox" checked={keepsOne} disabled={isBusy} onChange={() => setKeepsOne(!keepsOne)} />
                    <span>
                        <strong>Keep one copy of each song</strong>
                        <span className="note">
                            You selected every copy of {plural(lastCopies.size, 'song')}. With this ticked, only the extra copies are removed.
                        </span>
                    </span>
                </label>
            )}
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
