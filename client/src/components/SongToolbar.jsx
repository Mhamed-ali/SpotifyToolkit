import { forwardRef, useState } from 'react';
import { Replace, Save, Search, Shuffle, SlidersHorizontal, X } from 'lucide-react';
import { useIsStuck } from '../hooks/useIsStuck';
import { countryName } from '../services/countries';
import { createShuffle, isShuffle } from '../services/playlistOrder';
import { ADDED_OPTIONS, NO_FILTERS, describeBand } from '../services/trackViews';
import { describeDate } from '../utils/formatters';
import Button from './Button';
import SegmentedControl from './SegmentedControl';

const SORT_OPTIONS = [
    ['default', 'Playlist order'],
    ['title', 'Title'],
    ['artist', 'Artist'],
    ['album', 'Album'],
    ['added-desc', 'Newest added'],
    ['added-asc', 'Oldest added'],
    ['year-desc', 'Newest release'],
    ['year-asc', 'Oldest release'],
    ['length-asc', 'Shortest'],
    ['length-desc', 'Longest'],
    ['pop-desc', 'Most popular'],
    ['shuffle', 'Shuffled']
];

function FilterChip({ children, onClear }) {
    return (
        <button type="button" onClick={onClear} title="Clear this filter" className="chip">
            <span dir="auto">{children}</span>
            <X size={14} aria-hidden="true" />
        </button>
    );
}

function ReplacementButtons({ search, isBusy, isReplacing, onReplaceAll }) {
    const { progress, readyCount } = search;
    return (
        <>
            <Button icon={Search} onClick={search.search} disabled={Boolean(progress)}>
                {progress ? `Searching ${progress.done} of ${progress.total}...` : 'Find replacements on Spotify'}
            </Button>
            {readyCount > 0 && (
                <Button kind="primary" icon={Replace} onClick={onReplaceAll} disabled={isBusy}>
                    {isReplacing ? 'Replacing...' : `Review ${readyCount} found`}
                </Button>
            )}
        </>
    );
}

/** The songs by when they were added, and their order. `defaultSort` names the order they come in. */
function DateAndSort({ added, onChangeAdded, hasDates, sortBy, onChangeSort, hasPopularity, defaultSort }) {
    // A chart can choose a year or a month that is not in the list
    const addedOptions = ADDED_OPTIONS.some(({ value }) => value === added)
        ? ADDED_OPTIONS
        : [...ADDED_OPTIONS, { value: added, label: `Added in ${describeDate(added)}` }];
    const sortOptions = SORT_OPTIONS
        .filter(([value]) => (value !== 'pop-desc' || hasPopularity) && (hasDates || !value.startsWith('added')));
    return (
        <>
            {hasDates && (
                <select value={added} onChange={e => onChangeAdded(e.target.value)} aria-label="When songs were added">
                    {addedOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
            )}
            <select
                value={isShuffle(sortBy) ? 'shuffle' : sortBy}
                onChange={e => onChangeSort(e.target.value === 'shuffle' ? createShuffle() : e.target.value)}
                aria-label="Sort songs"
            >
                {sortOptions.map(([value, label]) => (
                    <option key={value} value={value}>Sort: {value === 'default' ? defaultSort : label}</option>
                ))}
            </select>
        </>
    );
}

/**
 * What stands above the songs, and stays in view on a computer. `hasDates` is false for songs that nobody added,
 * such as Top songs. `order` is how to save the order of the open playlist, as `{ label, onSave }`, or null when
 * the list on screen is not one playlist that the user can change. `ticks` comes from summarizeTicks.
 *
 * On phones the date, the sorting and `more`, the other buttons and options of the tool, wait behind one button,
 * so that the songs are higher on the page. `saveButton` is only given there.
 */
const SongToolbar = forwardRef(function SongToolbar({
    isPhone, filters, onChangeFilters, genreName, arabicCounts, sortBy, onChangeSort, defaultSort, hasDates, hasPopularity,
    canShuffle, order, replacementSearch, isBusy, isReplacing, onReplaceAll, ticks, onToggleAll, saveButton, more
}, ref) {
    const [isOpen, setIsOpen] = useState(false);
    const isStuck = useIsStuck(ref);
    const isShuffled = isShuffle(sortBy);
    const { artist, decade, country, popularity, day } = filters;
    const chips = [
        genreName && ['genreId', genreName],
        artist && ['artist', artist],
        decade !== null && ['decade', `${decade}s`],
        country !== null && ['country', countryName(country)],
        popularity !== null && ['popularity', `Popularity ${describeBand(popularity)}`],
        day !== null && ['day', describeDate(day)]
    ].filter(Boolean);
    // What is behind the button is easy to forget
    const hiddenCount = [filters.added !== NO_FILTERS.added, sortBy !== 'default'].filter(Boolean).length;

    const dateAndSort = (
        <DateAndSort
            added={filters.added}
            onChangeAdded={added => onChangeFilters({ added })}
            hasDates={hasDates}
            sortBy={sortBy}
            onChangeSort={onChangeSort}
            hasPopularity={hasPopularity}
            defaultSort={defaultSort}
        />
    );
    const shuffleButton = (canShuffle || isShuffled) && (
        <Button icon={Shuffle} onClick={() => onChangeSort(createShuffle())} disabled={isBusy}>
            {isShuffled ? 'Shuffle again' : 'Shuffle'}
        </Button>
    );

    return (
        <div ref={ref} className={`toolbar ${isStuck ? 'is-stuck' : ''}`} tabIndex={-1}>
            {arabicCounts && (
                <SegmentedControl
                    label="Which songs to show"
                    options={[
                        { value: 'arabic', label: `Arabic (${arabicCounts.arabic.toLocaleString()})` },
                        { value: 'other', label: `Not Arabic (${arabicCounts.other.toLocaleString()})` }
                    ]}
                    value={filters.arabicView}
                    onChange={arabicView => onChangeFilters({ arabicView })}
                />
            )}
            <input
                type="search"
                value={filters.search}
                onChange={e => onChangeFilters({ search: e.target.value })}
                placeholder={isPhone ? 'Search songs' : 'Search title, artist, album or playlist'}
                aria-label="Search songs"
                className="grow"
            />
            {isPhone
                ? (
                    <Button icon={SlidersHorizontal} aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
                        {hiddenCount > 0 ? `Filter (${hiddenCount})` : 'Filter'}
                    </Button>
                )
                : dateAndSort}
            {isPhone && isOpen && (
                <div className="toolbar-more" role="group" aria-label="Filter">
                    {dateAndSort}
                    {shuffleButton}
                    {more}
                </div>
            )}

            {(chips.length > 0 || filters.onlyUnavailable) && (
                <div className="toolbar-row">
                    {chips.map(([key, text]) => <FilterChip key={key} onClear={() => onChangeFilters({ [key]: null })}>{text}</FilterChip>)}
                    {filters.onlyUnavailable && (
                        <>
                            <FilterChip onClear={() => onChangeFilters({ onlyUnavailable: false })}>Unavailable only</FilterChip>
                            <ReplacementButtons
                                search={replacementSearch}
                                isBusy={isBusy}
                                isReplacing={isReplacing}
                                onReplaceAll={onReplaceAll}
                            />
                        </>
                    )}
                </div>
            )}

            <div className="toolbar-row">
                <Button kind="quiet" onClick={onToggleAll} disabled={ticks.targets.length === 0 && ticks.count === 0}>
                    {ticks.isAll ? 'Select none' : 'Select all'}
                </Button>
                <span className="note" data-testid="selected">{ticks.text}</span>
                {!isPhone && ticks.count === 1 && ticks.targets.length > 1 && (
                    <span className="note">Hold Shift and click another song to select all between them.</span>
                )}
                <span className="toolbar-end">
                    {!isPhone && shuffleButton}
                    {order && sortBy !== 'default' && (
                        <Button
                            kind="primary"
                            icon={Save}
                            onClick={order.onSave}
                            disabled={isBusy}
                            title="Puts the whole playlist in this order on Spotify, including songs that a filter hides here"
                        >
                            {order.label}
                        </Button>
                    )}
                    {saveButton}
                </span>
            </div>
        </div>
    );
});

export default SongToolbar;
