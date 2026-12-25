import Button from './Button';
import SegmentedControl from './SegmentedControl';

const OPERATIONS = [
    { value: 'diff', label: 'Missing from second' },
    { value: 'shared', label: 'In both' },
    { value: 'union', label: 'Combined' }
];

const RESULT_TEXT = {
    diff: count => `${count} from the first playlist, not in the second.`,
    shared: count => `${count} in both playlists.`,
    union: count => `${count} from both playlists, each of them once.`
};

function PlaylistSelect({ id, label, playlists, value, onChange }) {
    return (
        <label className="field" htmlFor={id}>
            {label}
            <select id={id} value={value} onChange={e => onChange(e.target.value)}>
                {playlists.map(p => <option key={p.id} value={p.id}>{p.name} ({p.count.toLocaleString()})</option>)}
            </select>
        </label>
    );
}

/** `targetName` is the name of the second playlist. `incomplete` names the chosen playlists that did not load fully. Their results would be wrong. */
function ComparePanel({ playlists, compare, targetName, resultCount, isLoading, incomplete, canSync, isBusy, isSyncing, onChange, onSync }) {
    const songCount = `${resultCount.toLocaleString()} ${resultCount === 1 ? 'song' : 'songs'}`;
    let status;
    if (isLoading) status = 'Loading both playlists...';
    else if (incomplete.length > 0) status = `${incomplete.join(' and ')} could not be loaded fully, so there is nothing to compare yet.`;
    else if (compare.a === compare.b) status = 'Choose two different playlists.';
    else status = RESULT_TEXT[compare.operation](songCount);

    return (
        <section className="panel" aria-label="What to compare">
            <div className="compare-pickers">
                <PlaylistSelect id="compare-a" label="First playlist" playlists={playlists} value={compare.a} onChange={a => onChange({ a })} />
                <PlaylistSelect id="compare-b" label="Second playlist" playlists={playlists} value={compare.b} onChange={b => onChange({ b })} />
            </div>
            <SegmentedControl
                label="Songs to show"
                options={OPERATIONS}
                value={compare.operation}
                onChange={operation => onChange({ operation })}
            />
            <div className="panel-foot">
                <span data-testid="compare-status">{status}</span>
                {compare.operation === 'diff' && resultCount > 0 && (
                    <Button
                        kind="primary"
                        className="long"
                        onClick={onSync}
                        disabled={isBusy || !canSync}
                        title={canSync ? undefined : `You can't edit "${targetName}"`}
                    >
                        {isSyncing ? 'Adding...' : <>Add {songCount} to <bdi>{targetName}</bdi></>}
                    </Button>
                )}
            </div>
        </section>
    );
}

export default ComparePanel;
