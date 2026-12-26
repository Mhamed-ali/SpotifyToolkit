import { useMemo } from 'react';
import { countByDecade } from '../services/analysis.utils';
import { UNKNOWN_COUNTRY, countByCountry } from '../services/countries';
import { countByPopularity, countOverTime, explainUnknown } from '../services/insights';
import { plural } from '../utils/formatters';
import { Bars } from './BarList';
import Button from './Button';
import Calendar from './Calendar';
import { Columns } from './ColumnChart';
import SegmentedControl from './SegmentedControl';

const MAX_BARS = 10;
const VIEWS = [
    { value: 'genre', label: 'Genre' },
    { value: 'decade', label: 'Decade' },
    { value: 'country', label: 'Country' },
    { value: 'popularity', label: 'Popularity' },
    { value: 'time', label: 'Over time' },
    { value: 'calendar', label: 'Calendar' }
];
const TIME_TITLES = {
    year: 'Songs added each year',
    month: 'Songs added each month',
    days: 'Songs added over time',
    day: 'Songs added each day'
};

function View({ title, extra, children }) {
    return (
        <section className="view" aria-label={title}>
            <div className="panel-head">
                <h3>{title}</h3>
                {extra}
            </div>
            {children}
        </section>
    );
}

/** `genres` is `{ buckets, failedIds, isLoading, onRetry }`. The notes say why songs have no genre. */
function GenreView({ tracks, genres, filters, onChangeFilters }) {
    const { buckets, failedIds, isLoading, onRetry } = genres;
    const bars = buckets.filter(({ count }) => count > 0).map(({ id, name, count }) => ({ value: id, label: name, count }));
    const unknown = buckets.find(({ id }) => id === 'gen-unknown')?.tracks ?? [];
    const guessed = buckets.reduce((sum, bucket) => sum + bucket.guessed, 0);
    const { failed, unlisted } = explainUnknown(unknown, failedIds);
    return (
        <View title="Genres">
            <Bars bars={bars} total={tracks.length} active={filters.genreId} onSelect={genreId => onChangeFilters({ genreId })} />
            {!isLoading && unlisted > 0 && (
                <p className="note">
                    Unknown: Spotify gives genres to artists, not to songs, and lists none for the artists of {plural(unlisted, 'song')}.
                </p>
            )}
            {!isLoading && guessed > 0 && (
                <p className="note">{plural(guessed, 'song')} got the genre of other songs by the same artist, so a few may be wrong.</p>
            )}
            {!isLoading && failed > 0 && (
                <div className="panel-foot">
                    <span className="note">The genres of {plural(failed, 'song')} could not be loaded.</span>
                    <Button onClick={onRetry}>Load genres again</Button>
                </div>
            )}
        </View>
    );
}

function DecadeView({ tracks, filters, onChangeFilters }) {
    const bars = useMemo(
        () => countByDecade(tracks).map(({ decade, count }) => ({ value: decade, label: `${decade}s`, count })),
        [tracks]
    );
    return (
        <View title="Decades">
            <Bars bars={bars} limit={MAX_BARS} total={tracks.length} active={filters.decade} onSelect={decade => onChangeFilters({ decade })} />
        </View>
    );
}

/** `countries` is `{ map, progress, failedIds, isLoading, onRetry }`. */
function CountryView({ tracks, countries, filters, onChangeFilters }) {
    const { map, progress, failedIds, isLoading, onRetry } = countries;
    const bars = useMemo(
        () => countByCountry(tracks, map).map(({ code, name, count }) => ({ value: code, label: name, count })),
        [tracks, map]
    );
    const unknown = bars.find(({ value }) => value === UNKNOWN_COUNTRY)?.count ?? 0;
    return (
        <View title="Countries">
            {isLoading ? (
                <p role="status">
                    Looking up where the artists come from{progress && `, ${progress.done.toLocaleString()} of ${progress.total.toLocaleString()}`}...
                </p>
            ) : (
                <Bars bars={bars} limit={MAX_BARS} total={tracks.length} active={filters.country} onSelect={country => onChangeFilters({ country })} />
            )}
            <p className="note">
                Where the main artist of each song comes from, says Wikidata, the open database behind Wikipedia.
                The app sends it only the Spotify ids of the artists, not your name or account.
            </p>
            {!isLoading && failedIds.size > 0 && (
                <div className="panel-foot">
                    <span className="note">The countries of {plural(failedIds.size, 'artist')} could not be loaded.</span>
                    <Button onClick={onRetry}>Load countries again</Button>
                </div>
            )}
            {!isLoading && failedIds.size === 0 && unknown > 0 && (
                <p className="note">Unknown: Wikidata does not know the artists of {plural(unknown, 'song')}.</p>
            )}
        </View>
    );
}

function PopularityView({ tracks, filters, onChangeFilters }) {
    const columns = useMemo(() => countByPopularity(tracks), [tracks]);
    return (
        <View title="Popularity">
            {columns.length === 0
                ? <p className="note">Spotify did not share how popular these songs are.</p>
                : <Columns columns={columns} active={filters.popularity} onSelect={popularity => onChangeFilters({ popularity })} />}
            <p className="note">From 0 for songs that hardly anyone plays now, to 100 for the biggest hits. This is about people everywhere, not about you.</p>
        </View>
    );
}

/** A way back from a month to its year, and from a year to all of them. */
function WiderPeriod({ added, onChangeFilters }) {
    const [, year, month] = added.match(/^(\d{4})(-\d\d)?$/) ?? [];
    if (!year) return null;
    return (
        <Button kind="quiet" onClick={() => onChangeFilters({ added: month ? year : 'any' })}>
            {month ? `All of ${year}` : 'All years'}
        </Button>
    );
}

function TimeView({ tracks, filters, onChangeFilters }) {
    const { added, day } = filters;
    const { unit, columns } = useMemo(() => countOverTime(tracks, added), [tracks, added]);
    const choices = {
        year: { onSelect: year => onChangeFilters({ added: year }) },
        month: { onSelect: month => onChangeFilters({ added: month }) },
        day: { active: day, onSelect: id => onChangeFilters({ day: id }) }
    };
    return (
        <View title={TIME_TITLES[unit]} extra={<WiderPeriod added={added} onChangeFilters={onChangeFilters} />}>
            <Columns columns={columns} {...choices[unit]} />
            {(unit === 'year' || unit === 'month') && <p className="note">Choose a {unit} to look at it alone. The whole page changes with it, also the list of songs.</p>}
        </View>
    );
}

function CalendarView({ tracks, filters, onChangeFilters }) {
    const { added, day } = filters;
    return (
        <View title="Calendar" extra={<WiderPeriod added={added} onChangeFilters={onChangeFilters} />}>
            <Calendar tracks={tracks} added={added} active={day} onSelect={id => onChangeFilters({ day: id })} />
            <p className="note">
                The days on which you added songs{added === 'any' && ', in the last 12 months. For another year, choose it under Over time'}.
            </p>
        </View>
    );
}

const VIEW_COMPONENTS = {
    genre: GenreView, decade: DecadeView, country: CountryView, popularity: PopularityView, time: TimeView, calendar: CalendarView
};

/**
 * One chart of the songs, which `view` divides in different ways. Choosing a part filters the list below.
 * `results` is `{ count, onShow, onSave, onClear }` when the list has a filter, and null without one.
 * `onSave` is null while songs still load.
 */
function Explorer({ view, onChangeView, results, ...props }) {
    const ChosenView = VIEW_COMPONENTS[view];
    return (
        <section id="charts" className="panel explorer" aria-label="Explore your songs">
            <div className="panel-head">
                <h2>Explore your songs</h2>
                <SegmentedControl label="Show by" options={VIEWS} value={view} onChange={onChangeView} />
            </div>
            <ChosenView {...props} />
            {results ? (
                <div className="panel-foot explorer-results">
                    <strong role="status">{plural(results.count, 'song')} chosen</strong>
                    <span className="explorer-actions">
                        <Button kind="primary" disabled={!results.onSave || results.count === 0} onClick={results.onSave}>Save as playlist</Button>
                        <Button onClick={results.onShow}>Show songs</Button>
                        <Button kind="quiet" aria-label="Clear filters" onClick={results.onClear}>Clear</Button>
                    </span>
                </div>
            ) : view !== 'time' && (
                <p className="note">Choose a part of the chart to see only those songs, then save them as a playlist.</p>
            )}
        </section>
    );
}

export default Explorer;
