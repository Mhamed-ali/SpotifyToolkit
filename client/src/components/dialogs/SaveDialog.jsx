import { useState } from 'react';
import Button from '../Button';
import Modal from '../Modal';
import SegmentedControl from '../SegmentedControl';

const plural = (count, word) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;

/**
 * Saves songs to a new playlist or to one the user has. Can also take them out of where they are
 * now (`sources`, from planRemoval), or keep the playlist up to date with a rule (`ruleText` says
 * which; null when this list cannot be a rule).
 */
function SaveDialog({ items, defaultName, playlists, sources, startsAsMove, ruleText, isBusy, progressText, onSave, onClose }) {
    const [isNew, setIsNew] = useState(!startsAsMove || playlists.length === 0);
    const [name, setName] = useState(defaultName);
    const [playlistId, setPlaylistId] = useState(
        () => (playlists.find(p => !sources.some(group => group.playlist.id === p.id)) ?? playlists[0])?.id ?? ''
    );
    const [isMove, setIsMove] = useState(startsAsMove);
    const [isSmart, setIsSmart] = useState(false);
    const [skippedIds, setSkippedIds] = useState(() => new Set());

    const count = items.filter(item => !item.track.is_local).length;
    const localCount = items.length - count;
    const possible = sources.filter(group => isNew || group.playlist.id !== playlistId);
    const chosen = possible.filter(group => !skippedIds.has(group.playlist.id));
    const isMoving = isMove && chosen.length > 0;

    const toggleSource = (id) => setSkippedIds(prev => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
    });

    const save = () => onSave({
        target: isNew ? name.trim() || defaultName : playlists.find(p => p.id === playlistId),
        from: isMoving ? chosen : [],
        isSmart: isSmart && !isMoving
    });

    let label = isNew ? 'Create playlist' : `Add ${plural(count, 'song')}`;
    if (isMoving) label = `Move ${plural(count, 'song')}`;
    if (isBusy) label = progressText || 'Saving...';

    return (
        <Modal
            title={`${isMoving ? 'Move' : 'Save'} ${plural(count, 'song')}`}
            onClose={onClose}
            actions={(
                <>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button kind="primary" onClick={save} disabled={isBusy || count === 0}>{label}</Button>
                </>
            )}
        >
            {playlists.length > 0 && (
                <SegmentedControl
                    label="Where to save"
                    options={[{ value: true, label: 'New playlist' }, { value: false, label: 'Existing playlist' }]}
                    value={isNew}
                    onChange={setIsNew}
                />
            )}
            {isNew ? (
                <label className="field" htmlFor="new-playlist-name">
                    Name
                    <input id="new-playlist-name" type="text" value={name} maxLength={100} onChange={e => setName(e.target.value)} />
                </label>
            ) : (
                <label className="field" htmlFor="target-playlist">
                    Playlist
                    <select id="target-playlist" value={playlistId} onChange={e => setPlaylistId(e.target.value)}>
                        {playlists.map(p => <option key={p.id} value={p.id}>{p.name} ({p.count.toLocaleString()})</option>)}
                    </select>
                    <span className="note">Songs that are already there are skipped.</span>
                </label>
            )}

            {ruleText && !isMoving && (
                <label className="check boxed">
                    <input type="checkbox" checked={isSmart} onChange={e => setIsSmart(e.target.checked)} />
                    <span>
                        <strong>Keep it up to date</strong>
                        <span className="note">Later, one tap adds new songs that fit: {ruleText}.</span>
                    </span>
                </label>
            )}
            {possible.length > 0 && !isSmart && (
                <div className="boxed">
                    <label className="check">
                        <input type="checkbox" checked={isMove} onChange={e => setIsMove(e.target.checked)} />
                        <span>
                            <strong>Move them</strong>
                            <span className="note">
                                Also takes them out of {possible.length === 1 ? `"${possible[0].playlist.name}"` : 'the playlists you choose'}. A backup is saved first.
                            </span>
                        </span>
                    </label>
                    {isMove && possible.length > 1 && (
                        <div className="sub-checks">
                            {possible.map(({ playlist, copies }) => (
                                <label key={playlist.id} className="check">
                                    <input
                                        type="checkbox"
                                        checked={!skippedIds.has(playlist.id)}
                                        onChange={() => toggleSource(playlist.id)}
                                    />
                                    <span dir="auto">{playlist.name} ({copies.length.toLocaleString()})</span>
                                </label>
                            ))}
                        </div>
                    )}
                </div>
            )}
            {localCount > 0 && (
                <p className="note">{plural(localCount, 'local file')} left out, because Spotify does not let apps add them.</p>
            )}
        </Modal>
    );
}

export default SaveDialog;
