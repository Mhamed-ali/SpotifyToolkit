import { useMemo } from 'react';
import { ChevronRight, CircleCheck, Undo2 } from 'lucide-react';
import { countByYearAdded, withOwnDates } from '../services/trackViews';
import Button from './Button';
import ChangeText from './ChangeText';
import ColumnChart from './ColumnChart';

const MAX_YEARS = 14;

const plural = (count, word) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;

function Task({ count, title, text, action, onAction }) {
    return (
        <li>
            <span className="task-count">{count.toLocaleString()}</span>
            <span className="grow">
                <strong>{title}</strong>
                <span className="note">{text}</span>
            </span>
            <Button onClick={onAction}>{action}</Button>
        </li>
    );
}

function YearChart({ tracks, isMine, onOpenYear }) {
    const years = useMemo(() => countByYearAdded(withOwnDates(tracks, isMine)).slice(-MAX_YEARS), [tracks, isMine]);
    if (years.length < 2) return null;
    return (
        <ColumnChart
            title="Songs added each year"
            columns={years.map(({ year, count }) => ({ id: String(year), label: year, name: `added in ${year}`, count }))}
            onSelect={onOpenYear}
        >
            <p className="note">Choose a year to see its songs.</p>
        </ColumnChart>
    );
}

function RecentChanges({ changes, isBusy, onUndo, onOpenBackups }) {
    return (
        <section className="panel" aria-label="Recent changes">
            <div className="panel-head">
                <h2>Recent changes</h2>
                {changes.length > 0 && <Button kind="quiet" onClick={onOpenBackups}>All backups</Button>}
            </div>
            {changes.length === 0 && <p className="note">Before the app changes a playlist it saves a backup. You can undo changes here.</p>}
            <ul className="rows">
                {changes.map(change => (
                    <li key={change.id}>
                        <ChangeText change={change} />
                        <Button icon={Undo2} disabled={isBusy} onClick={() => onUndo(change)}>Undo</Button>
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** The library at a glance. `isMine(copy)` says which copies of songs the user added, and `tasks` is a list of `{ id, count, title, text, action, onAction }`. */
function HomePage({ tracks, isMine, playlistCount, arabicCount, isLoading, tasks, onOpenYear, onOpenArabic, recentChanges }) {
    const open = tasks.filter(task => task.count > 0);
    const arabicShare = tracks.length > 0 ? Math.round((arabicCount / tracks.length) * 100) : 0;
    return (
        <>
            <section className="overview" aria-label="Your library in numbers">
                <p className="overview-text">
                    <strong>{plural(tracks.length, 'song')}</strong> in {plural(playlistCount, 'playlist')}
                    {isLoading && ' so far'}
                </p>
                <button type="button" className="share" onClick={onOpenArabic} title="Show the Arabic songs">
                    <span className="share-bar" style={{ '--share': `${arabicShare}%` }} />
                    <span className="share-link">
                        <i className="dot" />{arabicCount.toLocaleString()} Arabic ({arabicShare}%)
                        <ChevronRight size={18} aria-hidden="true" />
                    </span>
                    <span className="note">{(tracks.length - arabicCount).toLocaleString()} other</span>
                </button>
            </section>

            <section className="panel" aria-label="To tidy up">
                <div className="panel-head"><h2>To tidy up</h2></div>
                {open.length > 0 ? (
                    <ul className="tasks">
                        {open.map(({ id, ...task }) => <Task key={id} {...task} />)}
                    </ul>
                ) : (
                    <p className="all-good">
                        {!isLoading && <CircleCheck size={20} aria-hidden="true" />}
                        {isLoading ? 'Looking through your songs...' : 'Nothing. Your library is in order.'}
                    </p>
                )}
            </section>

            <div className="charts two">
                <YearChart tracks={tracks} isMine={isMine} onOpenYear={onOpenYear} />
                <RecentChanges {...recentChanges} />
            </div>
        </>
    );
}

export default HomePage;
