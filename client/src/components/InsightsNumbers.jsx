import { useMemo } from 'react';
import { calculatePlaylistStats } from '../services/analysis.utils';
import {
    busiestMonth, countArtists, countBefore, describeLongTime, describePopularity, middleYear
} from '../services/insights';
import { formatDuration, plural } from '../utils/formatters';
import Fact from './Fact';

const compareWithBefore = (count, before) => {
    if (before === null) return 'Each counted once';
    if (count === before) return 'As many as in the period before';
    return `${Math.abs(count - before).toLocaleString()} ${count > before ? 'more' : 'fewer'} than in the period before`;
};

/** The four numbers at the top. `topGenre` is `{ name, count }`, or undefined when no genre is known. */
export function MainNumbers({ tracks, allTracks, added, topGenre, isLoadingGenres }) {
    const { stats, artists, before } = useMemo(() => ({
        stats: calculatePlaylistStats(tracks),
        artists: countArtists(tracks, allTracks),
        before: countBefore(allTracks, added)
    }), [tracks, allTracks, added]);
    const longTime = describeLongTime(stats.minutes);

    return (
        <dl className="facts big">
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
                label="Top genre"
                value={topGenre?.name ?? (isLoadingGenres ? 'Loading...' : 'Unknown')}
                note={topGenre ? plural(topGenre.count, 'song') : 'Spotify gives genres to artists'}
                help="The genre of most of these songs. Spotify gives genres to artists, so songs get those of their artists."
            />
        </dl>
    );
}

/** The other numbers, below the charts. */
export function MoreNumbers({ tracks }) {
    const { stats, arabic, year, busiest } = useMemo(() => ({
        stats: calculatePlaylistStats(tracks),
        arabic: tracks.filter(item => item._isArabic).length,
        year: middleYear(tracks),
        busiest: busiestMonth(tracks)
    }), [tracks]);
    const { avgPopularity } = stats;

    return (
        <dl className="facts">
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
                label="Average length"
                value={formatDuration(stats.averageMs)}
                note="Minutes and seconds"
                help="How long one of these songs takes, on average."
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
            <Fact
                label="Explicit"
                value={`${stats.explicitPercent}%`}
                note="Marked by Spotify"
                help="Songs with strong language, as their labels told Spotify."
            />
        </dl>
    );
}
