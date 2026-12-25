import Button from '../Button';
import Modal from '../Modal';

/** Stands in for something that is not there yet. */
function SoonDialog({ title, children, onClose }) {
    return (
        <Modal title={title} onClose={onClose} actions={<Button kind="primary" onClick={onClose}>OK</Button>}>
            <p className="soon">Coming soon</p>
            <p>{children}</p>
        </Modal>
    );
}

export default SoonDialog;
