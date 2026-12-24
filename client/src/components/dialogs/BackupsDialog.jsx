import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { exportBackups, importBackups, listChanges } from '../../services/playlistBackups';
import { downloadTextFile } from '../../utils/download';
import Button from '../Button';
import ChangeText from '../ChangeText';
import Modal from '../Modal';

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const describeImport = ({ added, dropped }) => {
    if (added + dropped === 0) return 'All backups in this file are already here.';
    const summary = `Loaded ${plural(added, 'backup')} from the file.`;
    return dropped > 0 ? `${summary} ${plural(dropped, 'older one')} did not fit.` : summary;
};

/** `running` is the name of the change in progress, if any. */
function BackupsDialog({ userId, running, progressText, onUndo, onClose }) {
    const [changes, setChanges] = useState(() => listChanges(userId));
    const [message, setMessage] = useState(null);
    const fileInputRef = useRef(null);

    const saveFile = () => {
        const day = new Date().toISOString().slice(0, 10);
        downloadTextFile(`spotify-toolkit-backups-${day}.json`, exportBackups(userId), 'application/json');
    };

    const loadFile = async (event) => {
        const [file] = event.target.files;
        event.target.value = '';
        if (!file) return;
        try {
            setMessage(describeImport(importBackups(userId, await file.text())));
            setChanges(listChanges(userId));
        } catch (err) {
            setMessage(`Not loaded: ${err.message}.`);
        }
    };

    return (
        <Modal
            title="Backups"
            onClose={onClose}
            actions={(
                <>
                    <Button icon={Download} onClick={saveFile} disabled={changes.length === 0}>Save to a file</Button>
                    <Button icon={Upload} onClick={() => fileInputRef.current.click()} disabled={!userId}>Load a file</Button>
                    <input ref={fileInputRef} type="file" accept="application/json,.json" onChange={loadFile} hidden />
                </>
            )}
        >
            <p>
                Saved in this browser before each change. Undo puts the songs and their order back as they were. Songs you added yourself since then stay, at the end.
            </p>
            <ul className="rows dialog-list">
                {changes.map(change => (
                    <li key={change.id}>
                        <ChangeText change={change} />
                        <Button onClick={() => onUndo(change)} disabled={running !== null}>
                            {running === `undo ${change.id}` ? progressText || 'Undoing...' : 'Undo'}
                        </Button>
                    </li>
                ))}
                {changes.length === 0 && <li>No backups yet.</li>}
            </ul>
            <p className="note" role="status">
                {message || 'Clearing your browser data deletes these. Save them to a file to keep a copy, or to use them on another device.'}
            </p>
        </Modal>
    );
}

export default BackupsDialog;
