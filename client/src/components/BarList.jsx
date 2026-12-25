import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import Button from './Button';

/**
 * Horizontal bars to choose from. `bars` is a list of `{ value, label, count }`. The active bar passes null.
 * Bars after `limit` appear on request. With `total`, each bar also shows its part of that number.
 */
export function Bars({ bars, active, onSelect, limit = Infinity, total }) {
    const [isAllShown, setIsAllShown] = useState(false);
    const max = Math.max(1, ...bars.map(bar => bar.count));
    const shown = isAllShown ? bars : bars.filter(({ value }, i) => i < limit || value === active);
    if (bars.length === 0) return <p className="note">Nothing to show yet.</p>;
    return (
        <>
            <div className="bars">
                {shown.map(({ value, label, count }) => (
                    <button
                        type="button"
                        key={value}
                        onClick={() => onSelect(value === active ? null : value)}
                        aria-pressed={value === active}
                    >
                        <span className="grow ellipsis" dir="auto">{label}</span>
                        <span className="note">
                            {count.toLocaleString()}
                            {total > 0 && ` (${describeShare(count / total)})`}
                        </span>
                        <ChevronRight size={15} className="bar-arrow" aria-hidden="true" />
                        <span className="bar" style={{ '--share': `${(count / max) * 100}%` }} />
                    </button>
                ))}
            </div>
            {bars.length > limit && (
                <div className="panel-foot">
                    <Button onClick={() => setIsAllShown(!isAllShown)}>{isAllShown ? 'Show fewer' : `Show all ${bars.length}`}</Button>
                </div>
            )}
        </>
    );
}

const describeShare = (share) => (share < 0.01 ? 'under 1%' : `${Math.round(share * 100)}%`);

/** A block with bars. `children` go below. */
function BarList({ title, extra, bars, active, onSelect, children }) {
    return (
        <section className="panel" aria-label={title}>
            <div className="panel-head">
                <h2>{title}</h2>
                {extra}
            </div>
            <Bars bars={bars} active={active} onSelect={onSelect} />
            {children}
        </section>
    );
}

export default BarList;
