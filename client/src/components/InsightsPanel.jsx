import { useMemo } from 'react';
import { Replace } from 'lucide-react';
import { calculatePlaylistStats, calculateTopArtists, countByDecade } from '../services/analysis.utils';
import BarList from './BarList';
import Button from './Button';

const MAX_BARS = 7;

function Fact({ label, value, note }) {
    return (
        <div>
            <dt>{label}</dt>
            <dd>{value}</dd>
            <dd className="note">{note}</dd>
        </div>
    );
}

function UnavailableRow({ search, isFiltering, isBusy, isReplacing, onToggleFilter, onReplaceAll }) {
    const { unavailable, readyCount, progress } = search;
    const count = unavailable.length;
    if (count === 0) return null;
    let text = 'Taken off Spotify, blocked in your country, or local files.';
    if (progress) text = `Searching ${progress.done} of ${progress.total}, ${readyCount} found so far.`;
    else if (readyCount > 0) text = `${readyCount} can be replaced with a playable version.`;

    return (
        <section className="panel panel-foot" aria-label="Unavailable songs">
            <div className="grow">
                <strong>{count.toLocaleString()} unavailable {count === 1 ? 'song' : 'songs'}</strong>
                <p className="note">{text}</p>
            </div>
            <Button onClick={onToggleFilter}>{isFiltering ? 'Show all songs' : 'Show and find replacements'}</Button>
            {readyCount > 0 && (
                <Button kind="primary" icon={Replace} onClick={onReplaceAll} disabled={isBusy}>
                    {isReplacing ? 'Replacing...' : `Replace ${readyCount}`}
                </Button>
            )}
        </section>
    );
}

function InsightsPanel({
    tracks, genreBuckets, filters, onChangeFilters, replacementSearch, isBusy, isReplacing, onReplaceAll
}) {
    const { includeCollabs } = filters;
    const stats = useMemo(() => calculatePlaylistStats(tracks), [tracks]);
    const artists = useMemo(
        () => calculateTopArtists(tracks, includeCollabs).slice(0, MAX_BARS)
            .map(({ name, count }) => ({ value: name, label: name, count })),
        [tracks, includeCollabs]
    );
    const decades = useMemo(
        () => countByDecade(tracks).slice(0, MAX_BARS)
            .map(({ decade, count }) => ({ value: decade, label: `${decade}s`, count })),
        [tracks]
    );
    const genres = genreBuckets.filter(({ count }) => count > 0).map(({ id, name, count }) => ({ value: id, label: name, count }));
    const arabicCount = tracks.filter(item => item._isArabic).length;

    const toggleUnavailable = () => {
        onChangeFilters({ onlyUnavailable: !filters.onlyUnavailable });
        if (!filters.onlyUnavailable && !replacementSearch.progress) replacementSearch.search();
    };

    return (
        <>
            <dl className="facts">
                <Fact label="Playing time" value={stats.duration} note={`${tracks.length.toLocaleString()} songs`} />
                <Fact
                    label="Arabic"
                    value={`${tracks.length > 0 ? Math.round((arabicCount / tracks.length) * 100) : 0}%`}
                    note={`${arabicCount.toLocaleString()} songs`}
                />
                <Fact label="Explicit" value={`${stats.explicitPercent}%`} note="Marked by Spotify" />
                <Fact
                    label="Popularity"
                    value={stats.avgPopularity === null ? 'Unknown' : `${stats.avgPopularity} of 100`}
                    note={stats.avgPopularity === null ? 'Spotify did not share it' : 'Average, by Spotify'}
                />
            </dl>
            <UnavailableRow
                search={replacementSearch}
                isFiltering={filters.onlyUnavailable}
                isBusy={isBusy}
                isReplacing={isReplacing}
                onToggleFilter={toggleUnavailable}
                onReplaceAll={onReplaceAll}
            />
            <p className="note">Choose a genre, artist or decade to see only those songs, then save them to a playlist.</p>
            <div className="charts">
                <BarList title="Genres" bars={genres} active={filters.genreId} onSelect={genreId => onChangeFilters({ genreId })} />
                <BarList
                    title="Artists"
                    extra={(
                        <label className="check">
                            <input
                                type="checkbox"
                                checked={includeCollabs}
                                onChange={e => onChangeFilters({ includeCollabs: e.target.checked })}
                            />
                            Count guests
                        </label>
                    )}
                    bars={artists}
                    active={filters.artist}
                    onSelect={artist => onChangeFilters({ artist })}
                />
                <BarList title="Decades" bars={decades} active={filters.decade} onSelect={decade => onChangeFilters({ decade })} />
            </div>
        </>
    );
}

export default InsightsPanel;
