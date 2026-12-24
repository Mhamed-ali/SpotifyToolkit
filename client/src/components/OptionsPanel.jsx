import Button from './Button';
import SegmentedControl from './SegmentedControl';

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

function Option({ title, text, children }) {
    return (
        <div className="option">
            <h2>{title}</h2>
            {children}
            <p className="note">{text}</p>
        </div>
    );
}

const KEEP = {
    oldest: { label: 'First added', summary: 'first one you added', text: 'Keeps the copy you added first.' },
    newest: { label: 'Last added', summary: 'last one you added', text: 'Keeps the copy you added last.' },
    popular: { label: 'Most popular', summary: 'most popular', text: 'Keeps the copy that more people play, if Spotify shares that.' },
    original: { label: 'Original release', summary: 'original release', text: 'Keeps the version that came out first, not a remaster.' }
};

export function DuplicateOptions({ options, onChange }) {
    const isFuzzy = options.matchCriteria === 'fuzzy';
    const keep = KEEP[options.keepStrategy];
    return (
        <details className="options">
            <summary>
                <strong>How duplicates are found</strong>
                <span className="note">
                    {isFuzzy ? 'Same title, artist and length' : 'Same Spotify track'}, {options.scope === 'cross' ? 'across playlists' : 'within each playlist'}, keeps the {keep.summary}
                </span>
            </summary>
            <div className="options-grid">
                <Option title="Match" text={isFuzzy ? 'Same title, artist and length, also from another album.' : 'Only the exact same Spotify track.'}>
                    <SegmentedControl
                        label="Match"
                        options={[{ value: 'fuzzy', label: 'Same song' }, { value: 'strict', label: 'Same track' }]}
                        value={options.matchCriteria}
                        onChange={matchCriteria => onChange({ matchCriteria })}
                    />
                </Option>
                <Option title={`Length may differ by ${options.durationTolerance}s`} text="How much the length of two copies may differ.">
                    <input
                        type="range"
                        min="0"
                        max="5"
                        step="1"
                        disabled={!isFuzzy}
                        value={options.durationTolerance}
                        onChange={e => onChange({ durationTolerance: Number(e.target.value) })}
                        aria-label="Seconds that the length may differ"
                    />
                </Option>
                <Option title="Remasters" text={options.remastersMatch ? 'A remaster is a copy of the original.' : 'An original and its remaster are not copies.'}>
                    <SegmentedControl
                        label="Remasters"
                        options={[{ value: true, label: 'Count as copies' }, { value: false, label: 'Keep both' }]}
                        value={options.remastersMatch}
                        onChange={remastersMatch => onChange({ remastersMatch })}
                        isDisabled={!isFuzzy}
                    />
                </Option>
                <Option title="Where" text={options.scope === 'cross' ? 'Finds copies in all chosen playlists together.' : 'Finds copies within the same playlist.'}>
                    <SegmentedControl
                        label="Where"
                        options={[{ value: 'per', label: 'Each playlist' }, { value: 'cross', label: 'Across playlists' }]}
                        value={options.scope}
                        onChange={scope => onChange({ scope })}
                    />
                </Option>
                <Option title="Keep" text={`${keep.text} A copy that plays always goes before one that does not.`}>
                    <select value={options.keepStrategy} onChange={e => onChange({ keepStrategy: e.target.value })} aria-label="Which copy to keep">
                        {Object.entries(KEEP).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                </Option>
            </div>
        </details>
    );
}

export function ArabicOptions({ options, corrections, onChange, onForgetCorrections }) {
    const hasCorrections = corrections.songs + corrections.artists > 0;
    return (
        <details className="options">
            <summary>
                <strong>How Arabic songs are found</strong>
                <span className="note">{options.strictArabic ? 'Strict: titles and known artists' : 'Titles, artists and genres'}</span>
            </summary>
            <div className="options-grid">
                <Option title="Detection" text={options.strictArabic
                    ? 'Leaves out English songs by Arabic artists. Looks only at titles and known artists.'
                    : 'Looks at Arabic script, Franco-Arab words, known artists and Spotify genres.'}
                >
                    <SegmentedControl
                        label="Detection"
                        options={[{ value: false, label: 'Normal' }, { value: true, label: 'Strict' }]}
                        value={options.strictArabic}
                        onChange={strictArabic => onChange({ strictArabic })}
                    />
                </Option>
                <Option title="Your corrections" text={hasCorrections
                    ? `You corrected ${plural(corrections.songs, 'song')} and ${plural(corrections.artists, 'artist')}. This browser remembers them.`
                    : 'Is a song in the wrong list? Tick it and choose Not Arabic or Arabic. This browser remembers it.'}
                >
                    {hasCorrections && <Button onClick={onForgetCorrections}>Forget all</Button>}
                </Option>
            </div>
        </details>
    );
}
