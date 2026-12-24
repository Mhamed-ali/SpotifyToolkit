import { useMemo } from 'react';
import { Replace } from 'lucide-react';
import { calculatePlaylistStats, calculateTopArtists, countByDecade } from '../services/analysis.utils';
import {
    PERIODS, busiestMonth, countArtists, countBefore, countByPlaylist, countOverTime, describeLongTime, describePopularity,
    explainUnknown, findPeriod, middleYear
} from '../services/insights';
import { NO_FILTERS } from '../services/trackViews';
import BarList from './BarList';
import Button from './Button';
import ColumnChart from './ColumnChart';
import Fact from './Fact';
import MostPlayed from './MostPlayed';
import SegmentedControl from './SegmentedControl';

const MAX_BARS = 7;
const PERIOD_OPTIONS = PERIODS.map(({ id, label }) => ({ value: id, label }));
const COLUMN_TITLES = { year: 'Songs added each year', month: 'Songs added each month', days: 'Songs added over time' };

const plural = (count, word) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;

const compareWithBefore = (count, before) => {
    if (before === null) return 'Each counted once';
    if (count === before) return 'As many as in the period before';
    return `${Math.abs(count - before).toLocaleString()} ${count > before ? 'more' : 'fewer'} than in the period before`;
};

function Facts({ tracks, allTracks, added }) {
    const facts = useMemo(() => ({
        stats: calculatePlaylistStats(tracks),
        arabic: tracks.filter(item => item._isArabic).length,
        artists: countArtists(tracks, allTracks),
        before: countBefore(allTracks, added),
        year: middleYear(tracks),
        busiest: busiestMonth(tracks)
    }), [tracks, allTracks, added]);
    const { stats, arabic, artists, before, year, busiest } = facts;
    const { avgPopularity } = stats;
    const longTime = describeLongTime(stats.minutes);

    return (
        <dl className="facts">
            <Fact
                label={added === 'any' ? 'Songs' : 'Songs added'}
                value={tracks.length.toLocaleString()}
                note={compareWithBefore(tracks.length, before)}
                help="Different songs. One that is in several playlists counts once, on the day you first added it."
            />
            <Fact
                label="Playing time"
                value={stats.duration}
                note={longTime ? `That is ${longTime}` : 'From the first to the last song'}
                help="How long it takes to play all these songs once, day and night. A month counts as 30 days."
            />
            <Fact
                label="Artists"
                value={artists.total.toLocaleString()}
                note={added === 'any' ? 'Guests not counted' : `${artists.fresh.toLocaleString()} new to your library`}
                help="Main artists of these songs. New ones are those you had no other song by."
            />
            <Fact
                label="Popularity"
                value={avgPopularity === null ? 'Unknown' : `${avgPopularity} of 100`}
                note={describePopularity(avgPopularity)}
                help="How much people everywhere play these songs now. High means you like hits, low means you find lesser-known music."
            />
            <Fact
                label="Arabic"
                value={`${tracks.length > 0 ? Math.round((arabic / tracks.length) * 100) : 0}%`}
                note={plural(arabic, 'song')}
                help="Found by title, artist and genre. You can correct a song under Arabic songs."
            />
            <Fact
                label="Explicit"
                value={`${stats.explicitPercent}%`}
                note="Marked by Spotify"
                help="Songs with strong language, as their labels told Spotify."
            />
            <Fact
                label="Middle year"
                value={year ?? 'Unknown'}
                note="When the songs came out"
                help="Half of these songs are older than this and half are newer, so it shows if you like old or new music."
            />
            <Fact
                label="Busiest month"
                value={busiest?.name ?? 'Unknown'}
                note={busiest ? `${plural(busiest.count, 'song')} added` : 'Spotify gave no dates'}
                help="The month in which you added the most of these songs."
            />
        </dl>
    );
}

/** The songs that no longer play, of any period: which day they were added does not matter for fixing them. */
function UnavailableRow({ search, isFiltering, isBusy, isReplacing, onToggleFilter, onReplaceAll }) {
    const { toFix, lockedIds, readyCount, progress } = search;
    const count = toFix.length;
    const lockedCount = toFix.filter(({ track }) => lockedIds.has(track.id)).length;
    let text = 'Taken off Spotify, blocked in your country, or local files.';
    if (progress) text = `Searching ${progress.done} of ${progress.total}, ${readyCount} found so far.`;
    else if (readyCount > 0) text = `A version that plays was found for ${readyCount}.`;

    return (
        <section className="panel panel-foot" aria-label="Unavailable songs">
            <div className="grow">
                <strong>{count.toLocaleString()} unavailable {count === 1 ? 'song' : 'songs'}</strong>
                <p className="note">
                    {text}
                    {lockedCount > 0 && ` ${lockedCount === count ? 'All' : lockedCount.toLocaleString()} in read-only playlists of other people, where nothing can be deleted or replaced.`}
                </p>
            </div>
            <Button onClick={onToggleFilter}>{isFiltering ? 'Show all songs' : 'Show and find replacements'}</Button>
            {readyCount > 0 && (
                <Button kind="primary" icon={Replace} onClick={onReplaceAll} disabled={isBusy}>
                    {isReplacing ? 'Replacing...' : `Review ${readyCount} found`}
                </Button>
            )}
        </section>
    );
}

/** Says why songs have no genre, because the longest bar is often the unknown one. */
function GenreNotes({ buckets, failedIds, isLoading, onRetry }) {
    const unknown = buckets.find(({ id }) => id === 'gen-unknown')?.tracks ?? [];
    const guessed = buckets.reduce((sum, bucket) => sum + bucket.guessed, 0);
    const { failed, unlisted } = explainUnknown(unknown, failedIds);
    if (isLoading) return null;
    return (
        <>
            {unlisted > 0 && (
                <p className="note">
                    Unknown: Spotify gives genres to artists, not to songs, and lists none for the artists of {plural(unlisted, 'song')}.
                </p>
            )}
            {guessed > 0 && (
                <p className="note">{plural(guessed, 'song')} got the genre of other songs by the same artist, so a few may be wrong.</p>
            )}
            {failed > 0 && (
                <div className="panel-foot">
                    <span className="note">The genres of {plural(failed, 'song')} could not be loaded.</span>
                    <Button onClick={onRetry}>Load genres again</Button>
                </div>
            )}
        </>
    );
}

/**
 * The dashboard. `isMine(copy)` says which copies of songs the user added, and `isOnlyOfOthers` that the
 * chosen playlists all belong to other people. `tracks` are the songs of the chosen period and `allTracks` those of any time. `top` is
 * what the user played most, from useTopTracks, and `genres` is `{ buckets, failedIds, isLoading, onRetry }`.
 */
function InsightsPanel({
    tracks, allTracks, genres, filters, onChangeFilters, top, onOpenTop, showsPlaylists, isMine, isOnlyOfOthers, onOpenPlaylist,
    replacementSearch, isBusy, isReplacing, onReplaceAll
}) {
    const { includeCollabs, added } = filters;
    const period = findPeriod(added);
    const { unit, columns } = useMemo(() => countOverTime(tracks, added), [tracks, added]);
    const playlists = useMemo(
        () => (showsPlaylists ? countByPlaylist(allTracks, added, isMine) : []).slice(0, MAX_BARS)
            .map(({ id, name, count }) => ({ value: id, label: name, count })),
        [showsPlaylists, allTracks, added, isMine]
    );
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
    const genreBars = genres.buckets.filter(({ count }) => count > 0).map(({ id, name, count }) => ({ value: id, label: name, count }));

    const toggleUnavailable = () => {
        onChangeFilters(filters.onlyUnavailable ? { onlyUnavailable: false } : { ...NO_FILTERS, onlyUnavailable: true });
        if (!filters.onlyUnavailable && !replacementSearch.progress) replacementSearch.search();
    };

    return (
        <>
            <div className="period">
                <SegmentedControl label="Period" options={PERIOD_OPTIONS} value={added} onChange={value => onChangeFilters({ added: value })} />
                <p className="note">{isOnlyOfOthers ? period.text.replace('you added', 'that were added') : period.text}</p>
            </div>
            <Facts tracks={tracks} allTracks={allTracks} added={added} />
            {replacementSearch.toFix.length > 0 && (
                <UnavailableRow
                    search={replacementSearch}
                    isFiltering={filters.onlyUnavailable}
                    isBusy={isBusy}
                    isReplacing={isReplacing}
                    onToggleFilter={toggleUnavailable}
                    onReplaceAll={onReplaceAll}
                />
            )}
            <div className="charts two">
                <ColumnChart
                    title={COLUMN_TITLES[unit]}
                    columns={columns}
                    onSelect={unit === 'year' ? year => onChangeFilters({ added: year }) : undefined}
                />
                {playlists.length > 0 && <BarList title="Playlists you added to" bars={playlists} active={null} onSelect={onOpenPlaylist} />}
            </div>
            <MostPlayed top={top} period={period} onOpenAll={() => onOpenTop(period.topRange)} />
            <p className="note">Choose a genre, artist or decade to see only those songs, then save them to a playlist.</p>
            <div className="charts">
                <BarList title="Genres" bars={genreBars} active={filters.genreId} onSelect={genreId => onChangeFilters({ genreId })}>
                    <GenreNotes {...genres} />
                </BarList>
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
