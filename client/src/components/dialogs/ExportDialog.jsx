import { useMemo, useState } from 'react';
import { ALL_FIELD_KEYS, MAIN_FIELD_KEYS, findFilledFields, groupCopies } from '../../services/ExcelExporter';
import { plural } from '../../utils/formatters';
import Button from '../Button';
import Modal from '../Modal';

const FEW = 3;

const listNames = (names) => {
    const more = names.length - FEW;
    return `${names.slice(0, FEW).map(name => `"${name}"`).join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
};

/**
 * Chooses what goes into the Excel file. `options` is what exportSongs needs to know about the songs, and
 * `incomplete` names the playlists that did not load fully.
 */
function ExportDialog({ items, options, incomplete, startsWithSheets, fields, onChangeFields, isExporting, onExport, onClose }) {
    const [hasSheets, setHasSheets] = useState(startsWithSheets);
    // A column without anything in it is not worth a choice
    const available = useMemo(() => findFilledFields(items, options), [items, options]);
    const playlistCount = useMemo(() => groupCopies(items, options.playlists).length, [items, options]);
    const count = available.filter(({ key }) => fields.includes(key)).length;

    const toggle = (key) =>
        onChangeFields(fields.includes(key) ? fields.filter(k => k !== key) : [...fields, key]);

    return (
        <Modal
            title={`Export ${plural(items.length, 'song')} to Excel`}
            isWide
            onClose={onClose}
            actions={(
                <>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button
                        kind="primary"
                        onClick={() => onExport({ ...options, fieldKeys: fields, hasPlaylistSheets: hasSheets && playlistCount > 1 })}
                        disabled={isExporting || count === 0}
                    >
                        {isExporting ? 'Preparing...' : 'Download'}
                    </Button>
                </>
            )}
        >
            {playlistCount > 1 && (
                <label className="check boxed">
                    <input type="checkbox" checked={hasSheets} onChange={e => setHasSheets(e.target.checked)} />
                    <span>
                        <strong>A sheet for each playlist</strong>
                        <span className="note">Next to the sheet with all songs, adds an overview of your playlists and the songs of each.</span>
                    </span>
                </label>
            )}
            <div className="panel-head">
                <h3>Columns ({count} of {available.length})</h3>
                <Button kind="quiet" onClick={() => onChangeFields(MAIN_FIELD_KEYS)}>Main</Button>
                <Button kind="quiet" onClick={() => onChangeFields(ALL_FIELD_KEYS)}>All</Button>
            </div>
            <div className="field-grid">
                {available.map(({ key, label, name = label }) => (
                    <label key={key} className="check">
                        <input type="checkbox" checked={fields.includes(key)} onChange={() => toggle(key)} />
                        {name}
                    </label>
                ))}
            </div>
            {incomplete.length > 0 && (
                <p className="note">Songs are missing from {listNames(incomplete)}, because Spotify did not send them.</p>
            )}
        </Modal>
    );
}

export default ExportDialog;
