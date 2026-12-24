import { goToSpotifyLogin } from '../config/workflows';
import { TOP_RANGES } from '../hooks/useTopTracks';
import Button from './Button';
import SegmentedControl from './SegmentedControl';

const RANGE_OPTIONS = TOP_RANGES.map(({ id, label }) => ({ value: id, label }));
const VIEW_OPTIONS = [
    { value: 'songs', label: 'Songs' },
    { value: 'artists', label: 'Artists' },
    { value: 'genres', label: 'Genres' }
];

const describeDay = (day) => new Date(`${day}T12:00:00`).toLocaleDateString([], { dateStyle: 'medium' });

/** What to rank, and over which period. `view` is null when there are only songs. */
function TopTracksPanel({ range, view, top, onChangeRange, onChangeView }) {
    return (
        <section className="panel" aria-label="Period">
            <div className="panel-choices">
                {view && <SegmentedControl label="What to show" options={VIEW_OPTIONS} value={view} onChange={onChangeView} />}
                <SegmentedControl label="Period" options={RANGE_OPTIONS} value={range} onChange={onChangeRange} />
            </div>
            {top.needsLogin && (
                <div className="panel-foot">
                    <span>Spotify needs your approval to share your top songs and history.</span>
                    <Button kind="primary" onClick={() => goToSpotifyLogin({ workflow: 'top50' })}>Connect again</Button>
                </div>
            )}
            {top.error && <p className="note">These songs could not be loaded: {top.error}. Choose another period or try again later.</p>}
            {view && top.items.length > 0 && (
                <p className="note">
                    {top.comparedWith
                        ? `The arrows show what moved since your visit on ${describeDay(top.comparedWith)}.`
                        : 'Come back another day to see what moved up or down. Spotify updates these lists about once a day.'}
                    {view === 'genres' && ' Genres are counted from your top artists.'}
                </p>
            )}
        </section>
    );
}

export default TopTracksPanel;
