import { Undo2 } from 'lucide-react';

/** A short message at the bottom, with Undo when it is about a change that can be undone. */
function Toast({ toast, isBusy, onUndo }) {
    return (
        <div className="toast" role="status">
            <span>{toast.text}</span>
            {toast.undo && (
                <button type="button" disabled={isBusy} onClick={() => onUndo(toast.undo)}>
                    <Undo2 size={16} aria-hidden="true" />
                    Undo
                </button>
            )}
        </div>
    );
}

export default Toast;
