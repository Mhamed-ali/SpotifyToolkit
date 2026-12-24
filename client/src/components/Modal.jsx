import { useId } from 'react';
import { X } from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import Button from './Button';

function Modal({ title, isWide = false, onClose, actions, children }) {
    const titleId = useId();
    const ref = useDialogFocus(onClose);
    return (
        <div className="backdrop" onClick={onClose}>
            <div
                ref={ref}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                className={`dialog ${isWide ? 'wide' : ''}`}
                onClick={e => e.stopPropagation()}
            >
                <div className="dialog-head">
                    <h2 id={titleId}>{title}</h2>
                    <Button kind="quiet" icon={X} label="Close" onClick={onClose} />
                </div>
                <div className="dialog-body">{children}</div>
                <div className="dialog-actions">{actions}</div>
            </div>
        </div>
    );
}

export default Modal;
