/** Horizontal bars to choose from. `bars` is a list of `{ value, label, count }`. The active bar passes null. `children` go below. */
function BarList({ title, extra, bars, active, onSelect, children }) {
    const max = Math.max(1, ...bars.map(bar => bar.count));
    return (
        <section className="panel" aria-label={title}>
            <div className="panel-head">
                <h2>{title}</h2>
                {extra}
            </div>
            {bars.length === 0 && <p className="note">Nothing to show yet.</p>}
            <div className="bars">
                {bars.map(({ value, label, count }) => (
                    <button
                        type="button"
                        key={value}
                        onClick={() => onSelect(value === active ? null : value)}
                        aria-pressed={value === active}
                    >
                        <span className="grow ellipsis" dir="auto">{label}</span>
                        <span className="note">{count.toLocaleString()}</span>
                        <span className="bar" style={{ '--share': `${(count / max) * 100}%` }} />
                    </button>
                ))}
            </div>
            {children}
        </section>
    );
}

export default BarList;
