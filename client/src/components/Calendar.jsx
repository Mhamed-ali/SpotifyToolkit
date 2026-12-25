import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { calendarOf } from '../services/insights';

const LEVELS = [0, 1, 2, 3, 4];
// Every second one, because all seven do not fit
const NAMED_DAYS = [1, 3, 5];
const STEPS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

// 2023 started on a Sunday
const nameOfDay = (day) => new Date(2023, 0, day + 1).toLocaleDateString([], { weekday: 'short' });

/**
 * A square for every day of the period, darker when more songs were added. A day with songs can be
 * chosen. The Tab key reaches one of them, and the arrow keys the others.
 */
function Calendar({ tracks, added, active, onSelect }) {
    const weeks = useMemo(() => calendarOf(tracks, added), [tracks, added]);
    const days = useMemo(() => weeks.flatMap(week => week.days).filter(day => day?.count > 0), [weeks]);
    const [focusedId, setFocusedId] = useState(null);
    const boxRef = useRef(null);
    // The newest days are the most interesting, and on phones the first ones to see
    useLayoutEffect(() => {
        if (boxRef.current) boxRef.current.scrollLeft = boxRef.current.scrollWidth;
    }, [weeks]);

    if (days.length === 0) return <p className="note">No songs were added in these days.</p>;
    const tabStop = [focusedId, active].find(id => days.some(day => day.id === id)) ?? days.at(-1).id;

    const moveFocus = (event) => {
        const step = STEPS[event.key];
        if (!step) return;
        event.preventDefault();
        const next = days[days.findIndex(({ id }) => id === tabStop) + step];
        if (next) boxRef.current.querySelector(`[data-day="${next.id}"]`).focus();
    };

    return (
        <>
            <div className="calendar" ref={boxRef} role="group" aria-label="Days" onKeyDown={moveFocus}>
                <div className="week-days note" aria-hidden="true">
                    {[0, 1, 2, 3, 4, 5, 6].map(day => <span key={day}>{NAMED_DAYS.includes(day) && nameOfDay(day)}</span>)}
                </div>
                {weeks.map(week => (
                    <div key={week.id} className="week">
                        <span className="note" aria-hidden="true">{week.month}</span>
                        {week.days.map((day, i) => {
                            if (!day) return <span key={i} />;
                            if (day.count === 0) return <span key={i} className="day" title={day.name} />;
                            return (
                                <button
                                    key={i}
                                    type="button"
                                    className="day"
                                    data-day={day.id}
                                    data-level={day.level}
                                    title={day.name}
                                    aria-label={day.name}
                                    aria-pressed={day.id === active}
                                    tabIndex={day.id === tabStop ? 0 : -1}
                                    onFocus={() => setFocusedId(day.id)}
                                    onClick={() => onSelect(day.id === active ? null : day.id)}
                                />
                            );
                        })}
                    </div>
                ))}
            </div>
            <p className="calendar-key note" aria-hidden="true">
                Fewer
                {LEVELS.map(level => <span key={level} className="day" data-level={level} />)}
                More
            </p>
        </>
    );
}

export default Calendar;
