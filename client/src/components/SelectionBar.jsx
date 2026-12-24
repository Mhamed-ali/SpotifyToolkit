import { Download, FolderInput, MoonStar, Plus, Trash2, X } from 'lucide-react';

/** What to do with the ticked songs. Always in reach at the bottom, also far down a long list. */
function SelectionBar({ count, isBusy, onSave, onMove, onCorrect, correctLabel, onExport, onRemove, onClear }) {
    const action = (Icon, label, onClick, { kind = '', isDisabled = isBusy } = {}) => onClick && (
        <button type="button" onClick={onClick} disabled={isDisabled} className={kind}>
            <Icon size={18} aria-hidden="true" />
            {label}
        </button>
    );
    return (
        <div className="selection-bar" role="toolbar" aria-label="Selected songs">
            <button type="button" onClick={onClear} title="Clear the selection" className="selection-count">
                <strong>{count.toLocaleString()}</strong>
                <span className="sr-only">selected, clear</span>
                <X size={16} aria-hidden="true" />
            </button>
            {action(Plus, 'Save', onSave)}
            {action(FolderInput, 'Move', onMove)}
            {action(MoonStar, correctLabel, onCorrect, { isDisabled: false })}
            {action(Download, 'Excel', onExport, { isDisabled: false })}
            {action(Trash2, 'Remove', onRemove, { kind: 'danger' })}
        </div>
    );
}

export default SelectionBar;
