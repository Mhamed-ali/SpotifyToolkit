import { useId, useState } from 'react';
import { Info } from 'lucide-react';

/** A number with a name. `help` says what it means, on hover, and with the button on phones. */
function Fact({ label, value, note, help }) {
    const [isOpen, setIsOpen] = useState(false);
    const id = useId();
    return (
        <div className={`fact ${isOpen ? 'is-open' : ''}`}>
            <dt>
                {label}
                <button
                    type="button"
                    aria-label={`What does ${label} mean?`}
                    aria-describedby={id}
                    onClick={() => setIsOpen(!isOpen)}
                    onBlur={() => setIsOpen(false)}
                    onKeyDown={e => e.key === 'Escape' && setIsOpen(false)}
                >
                    <Info size={15} aria-hidden="true" />
                </button>
            </dt>
            <dd>{value}</dd>
            <dd className="note">{note}</dd>
            <dd className="fact-help" id={id} role="tooltip">{help}</dd>
        </div>
    );
}

export default Fact;
