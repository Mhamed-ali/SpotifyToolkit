import { forwardRef } from 'react';
import { Replace, Save, Search, Shuffle, X } from 'lucide-react';
import { countryName } from '../services/countries';
import { createShuffle, isShuffle } from '../services/playlistOrder';
import { ADDED_OPTIONS, describeBand } from '../services/trackViews';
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

/**
 * `order` is how to save the order of the open playlist, as `{ label, onSave }`, or null when the
 * list on screen is not one playlist that the user can change.
 */
const SongToolbar = forwardRef(function SongToolbar({
    filters, onChangeFilters, genreName, arabicCounts, sortBy, onChangeSort, hasPopularity, canShuffle, order,
    replacementSearch, isBusy, isReplacing, onReplaceAll, selectedCount, shownCount, isAllSelected, onToggleAll
}, ref) {
    // A chart can choose a year or a month that is not in the list
    const addedOptions = ADDED_OPTIONS.some(({ value }) => value === filters.added)
        ? ADDED_OPTIONS
        : [...ADDED_OPTIONS, { value: filters.added, label: `Added in ${describeDate(filters.added)}` }];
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

    return (
        <div ref={ref} className="toolbar">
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
                placeholder="Search title, artist, album or playlist"
                aria-label="Search songs"
                className="grow"
            />
            <select value={filters.added} onChange={e => onChangeFilters({ added: e.target.value })} aria-label="When songs were added">
                {addedOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select
                value={isShuffled ? 'shuffle' : sortBy}
                onChange={e => onChangeSort(e.target.value === 'shuffle' ? createShuffle() : e.target.value)}
                aria-label="Sort songs"
            >
                {SORT_OPTIONS.filter(([value]) => value !== 'pop-desc' || hasPopularity).map(([value, label]) => (
                    <option key={value} value={value}>Sort: {label}</option>
                ))}
            </select>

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
                <Button kind="quiet" onClick={onToggleAll} disabled={shownCount === 0}>
                    {isAllSelected ? 'Select none' : 'Select all'}
                </Button>
                <span className="note" data-testid="selected">
                    {selectedCount.toLocaleString()} of {shownCount.toLocaleString()} selected
                </span>
                <span className="toolbar-end">
                    {(canShuffle || isShuffled) && (
                        <Button icon={Shuffle} onClick={() => onChangeSort(createShuffle())} disabled={isBusy}>
                            {isShuffled ? 'Shuffle again' : 'Shuffle'}
                        </Button>
                    )}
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
                </span>
            </div>
        </div>
    );
});

export default SongToolbar;
