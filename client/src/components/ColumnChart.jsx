/**
 * Upright columns, for numbers over time. `columns` is a list of `{ id, label, name, count }`, where
 * `name` is the whole period in words. With `onSelect`, a column opens its songs.
 */
function ColumnChart({ title, columns, onSelect, children }) {
    const max = Math.max(1, ...columns.map(column => column.count));
    const Column = onSelect ? 'button' : 'div';
    return (
        <section className="panel" aria-label={title}>
            <div className="panel-head"><h2>{title}</h2></div>
            <div className="columns">
                {columns.map(({ id, label, name, count }) => {
                    const text = `${count.toLocaleString()} ${count === 1 ? 'song' : 'songs'} ${name}`;
                    return (
                        <Column
                            key={id}
                            title={onSelect ? `${text}. Show them.` : text}
                            {...(onSelect && { type: 'button', disabled: count === 0, onClick: () => onSelect(id) })}
                        >
                            <span className="sr-only">{text}</span>
                            <span className="column-count" aria-hidden="true">{count > 0 && count.toLocaleString()}</span>
                            <span className="column" style={{ '--ratio': count / max }} />
                            <span className="note" aria-hidden="true">{label}</span>
                        </Column>
                    );
                })}
            </div>
            {children}
        </section>
    );
}

export default ColumnChart;
