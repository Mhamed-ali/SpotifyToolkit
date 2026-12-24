import { UserRound } from 'lucide-react';
import Button from './Button';
import RankChange from './RankChange';

const MAX_NAMES = 3;

const plural = (count, word) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;

/** A numbered list. `rows` is a list of `{ id, name, note, cover, action }`, `changes` comes from compareRanking. */
function Ranking({ label, rows, changes, isLoading, emptyText }) {
    if (rows.length === 0) return <p className="empty" role="status">{isLoading ? 'Loading...' : emptyText}</p>;
    return (
        <ol className="ranking" aria-label={label}>
            {rows.map(({ id, name, note, cover, action }, i) => (
                <li key={id}>
                    <span className="rank">{i + 1}</span>
                    {cover}
                    <span className="grow">
                        <strong dir="auto">{name}</strong>
                        <RankChange change={changes.get(id)} />
                        {note && <span className="note" dir="auto">{note}</span>}
                    </span>
                    {action}
                </li>
            ))}
        </ol>
    );
}

/** `songCounts` maps artist names to how many of their songs the user has. */
export function ArtistRanking({ top, songCounts, onOpenArtist }) {
    const rows = top.artists.map(({ id, name, genres = [], images = [] }) => {
        const count = songCounts.get(name) ?? 0;
        const image = images[images.length - 1]?.url;
        return {
            id,
            name,
            note: genres.slice(0, MAX_NAMES).join(', '),
            cover: (
                <span className="cover round">
                    {image ? <img src={image} alt="" loading="lazy" /> : <UserRound size={18} aria-hidden="true" />}
                </span>
            ),
            action: count > 0 && (
                <Button onClick={() => onOpenArtist(name)} title="Show the songs you have by this artist">{plural(count, 'song')}</Button>
            )
        };
    });
    return (
        <Ranking
            label="Top artists"
            rows={rows}
            changes={top.changes}
            isLoading={top.isLoading}
            emptyText="Spotify did not share top artists for this period."
        />
    );
}

export function GenreRanking({ top }) {
    const rows = top.genres.map(({ id, name, artists }) => {
        const others = artists.length - MAX_NAMES;
        return { id, name, note: `${artists.slice(0, MAX_NAMES).join(', ')}${others > 0 ? ` and ${others} more` : ''}` };
    });
    return (
        <Ranking
            label="Top genres"
            rows={rows}
            changes={top.changes}
            isLoading={top.isLoading}
            emptyText="Spotify did not share genres for your top artists."
        />
    );
}
