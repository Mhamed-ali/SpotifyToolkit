import { useMemo } from 'react';
import { Replace } from 'lucide-react';
import { calculateTopArtists } from '../services/analysis.utils';
import { PERIODS, countByPlaylist, findPeriod } from '../services/insights';
import { NO_FILTERS } from '../services/trackViews';
import BarList from './BarList';
import Button from './Button';
import Explorer from './Explorer';
import { MainNumbers, MoreNumbers } from './InsightsNumbers';
import LastPlayed from './LastPlayed';
import MostPlayed from './MostPlayed';
import Recaps from './Recaps';
import SegmentedControl from './SegmentedControl';

const MAX_BARS = 7;
const PERIOD_OPTIONS = PERIODS.map(({ id, label }) => ({ value: id, label }));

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

/** On phones the songs are some screens down, so the top has a button for each part of the page. */
function PageParts({ hasRecaps, onShowSongs }) {
    const showPart = (id) => () => document.getElementById(id).scrollIntoView({ behavior: 'smooth' });
    return (
        <nav className="page-parts phone-only" aria-label="On this page">
            <Button onClick={showPart('charts')}>Charts</Button>
            <Button onClick={showPart('most-played')}>Most played</Button>
            {hasRecaps && <Button onClick={showPart('recaps')}>Recaps</Button>}
            <Button onClick={onShowSongs}>Songs</Button>
        </nav>
    );
}

/**
 * The dashboard. `isMine(copy)` says which copies of songs the user added, and `isOnlyOfOthers` that the
 * chosen playlists all belong to other people. `tracks` are the songs of the chosen period and `allTracks`
 * those of any time. `top` is what the user played most and `last` what they played last, both from
 * useTopTracks. `explorer` holds the props of Explorer that do not depend on the songs, and `player` is
 * `{ playingId, onPreview }`.
 */
function InsightsPanel({
    tracks, allTracks, genres, countries, explorer, filters, onChangeFilters, onShowSongs, top, last, player, onOpenTop, onOpenMonth, onSaveMonth,
    showsPlaylists, isMine, isOnlyOfOthers, onOpenPlaylist, replacementSearch, isBusy, isReplacing, onReplaceAll
}) {
    const { includeCollabs, added } = filters;
    const period = findPeriod(added);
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
            <PageParts hasRecaps={allTracks.some(item => item._addedAtMs > 0)} onShowSongs={onShowSongs} />
            <MainNumbers
                tracks={tracks}
                allTracks={allTracks}
                added={added}
                topGenre={genres.buckets.find(({ id, count }) => id !== 'gen-unknown' && count > 0)}
                isLoadingGenres={genres.isLoading}
            />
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
            <Explorer
                {...explorer}
                tracks={tracks}
                genres={genres}
                countries={countries}
                filters={filters}
                onChangeFilters={onChangeFilters}
            />
            <MostPlayed top={top} period={period} {...player} onOpenAll={() => onOpenTop(period.topRange)} />
            <div className="charts">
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
                {playlists.length > 0 && <BarList title="Playlists you added to" bars={playlists} active={null} onSelect={onOpenPlaylist} />}
                {last.items.length > 0 && <LastPlayed items={last.items} {...player} onOpenAll={() => onOpenTop('recent')} />}
            </div>
            <Recaps tracks={allTracks} onOpen={onOpenMonth} onSave={onSaveMonth} />
            <MoreNumbers tracks={tracks} />
        </>
    );
}

export default InsightsPanel;
