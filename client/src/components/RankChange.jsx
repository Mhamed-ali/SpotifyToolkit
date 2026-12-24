import { ArrowDown, ArrowUp } from 'lucide-react';

/** How a place in a ranking moved. `change` is a number of places, 'new', or undefined when that is not known. */
function RankChange({ change }) {
    if (!change) return null;
    if (change === 'new') return <span className="rank-change up">New</span>;
    const isUp = change > 0;
    const Icon = isUp ? ArrowUp : ArrowDown;
    return (
        <span className={`rank-change ${isUp ? 'up' : ''}`}>
            <Icon size={14} aria-hidden="true" />
            <span className="sr-only">{isUp ? 'Up' : 'Down'} </span>
            {Math.abs(change)}
        </span>
    );
}

export default RankChange;
