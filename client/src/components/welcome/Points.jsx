import { KeyRound, ShieldCheck, WandSparkles } from 'lucide-react';
import { SPOTIFY_APPS_URL } from '../../config/site';

const POINTS = [
    {
        icon: WandSparkles,
        title: 'Finds what needs fixing',
        text: 'Arabic songs, extra copies, songs that no longer play, and liked songs you never sorted. It looks in your playlists and your Liked Songs.'
    },
    {
        icon: ShieldCheck,
        title: 'Removes nothing by itself',
        text: 'You see the songs and confirm before any of them is removed. A backup is saved first, so you can undo it.'
    },
    {
        icon: KeyRound,
        title: 'You log in at Spotify',
        text: <>Your password goes to Spotify only, never to this site. You can <a href={SPOTIFY_APPS_URL}>take the access back</a> at any time.</>
    }
];

function Points() {
    return (
        <ul className="points">
            {POINTS.map(({ icon: Icon, title, text }) => (
                <li key={title}>
                    <Icon size={24} aria-hidden="true" />
                    <h2>{title}</h2>
                    <p>{text}</p>
                </li>
            ))}
        </ul>
    );
}

export default Points;
