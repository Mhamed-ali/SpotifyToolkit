import { ALL_FIELD_KEYS, EXPORT_FIELDS } from '../../services/ExcelExporter';
import Button from '../Button';
import Modal from '../Modal';

const MINIMAL_FIELDS = ['track_name', 'artist_names', 'album_name', 'available_in_playlists'];

function ExportDialog({ count, fields, onChangeFields, isExporting, onExport, onQuickExport, onClose }) {
    const toggle = (key) =>
        onChangeFields(fields.includes(key) ? fields.filter(k => k !== key) : [...fields, key]);

    return (
        <Modal
            title={`Export ${count.toLocaleString()} songs to Excel`}
            isWide
            onClose={onClose}
            actions={(
                <>
                    <Button className="push-left" onClick={onQuickExport} disabled={isExporting}>Short list with reasons</Button>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button kind="primary" onClick={onExport} disabled={isExporting || fields.length === 0}>
                        {isExporting ? 'Preparing...' : 'Download'}
                    </Button>
                </>
            )}
        >
            <div className="panel-head">
                <h3>Columns ({fields.length} of {EXPORT_FIELDS.length})</h3>
                <Button kind="quiet" onClick={() => onChangeFields(ALL_FIELD_KEYS)}>All</Button>
                <Button kind="quiet" onClick={() => onChangeFields(MINIMAL_FIELDS)}>Few</Button>
            </div>
            <div className="field-grid">
                {EXPORT_FIELDS.map(({ key, label }) => (
                    <label key={key} className="check">
                        <input type="checkbox" checked={fields.includes(key)} onChange={() => toggle(key)} />
                        {label}
                    </label>
                ))}
            </div>
        </Modal>
    );
}

export default ExportDialog;
