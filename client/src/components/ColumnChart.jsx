import { plural } from '../utils/formatters';

/**
 * Upright columns, for numbers over time. `columns` is a list of `{ id, label, name, count }`, where
 * `name` is the whole period in words, and `label` is null when there is no room for it. With `onSelect`,
 * a column opens its songs, and with `active` the chosen one stands out and passes null.
 */
export function Columns({ columns, active, onSelect }) {
    const max = Math.max(1, ...columns.map(column => column.count));
    const Column = onSelect ? 'button' : 'div';
    return (
        <div className="columns">
            {columns.map(({ id, label, name, count }) => {
                const text = `${plural(count, 'song')} ${name}`;
                return (
                    <Column
                        key={id}
                        title={onSelect ? `${text}. Show them.` : text}
                        {...(onSelect && { type: 'button', disabled: count === 0, onClick: () => onSelect(id === active ? null : id) })}
                        {...(active !== undefined && { 'aria-pressed': id === active })}
                    >
                        <span className="sr-only">{text}</span>
                        <span className="column-count" aria-hidden="true">{count > 0 && count.toLocaleString()}</span>
                        <span className="column" style={{ '--ratio': count / max }} />
                        <span className="note" aria-hidden="true">{label ?? '\u00a0'}</span>
                    </Column>
                );
            })}
        </div>
    );
}

/** A block with columns. */
function ColumnChart({ title, columns, onSelect, children }) {
    return (
        <section className="panel" aria-label={title}>
            <div className="panel-head"><h2>{title}</h2></div>
            <Columns columns={columns} onSelect={onSelect} />
            {children}
        </section>
    );
}

export default ColumnChart;
