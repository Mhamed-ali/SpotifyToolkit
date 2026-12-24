import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { findWorkflow, goToSpotifyLogin } from '../config/workflows';
import Button from './Button';
import { Logo } from './Sidebar';

const STARTS = [
    { workflow: 'arabic', text: 'Finds every Arabic song you have, by script, artist and genre.' },
    { workflow: 'duplicates', text: 'Finds extra copies and lets you remove them. A backup comes first.' },
    { workflow: 'insights', text: 'Shows your genres, artists and decades, and replaces songs that no longer play.' }
];

const useServerStatus = () => {
    const [isOffline, setIsOffline] = useState(false);
    useEffect(() => {
        let isCancelled = false;
        fetch('/health')
            .then(res => res.json())
            .catch(() => !isCancelled && setIsOffline(true));
        return () => {
            isCancelled = true;
        };
    }, []);
    return isOffline;
};

function LoginScreen({ provider }) {
    const isOffline = useServerStatus();
    const [link, setLink] = useState('');
    const [linkError, setLinkError] = useState(null);

    const openLink = (event) => {
        event.preventDefault();
        if (!link.trim()) return;
        if (provider.extractPlaylistIdFromInput(link)) goToSpotifyLogin({ link });
        else setLinkError('That is not a Spotify playlist link. In Spotify, open the playlist and choose Share, then Copy link.');
    };

    return (
        <main className="login">
            <Logo />
            <h1>Put your Spotify library in order</h1>
            <p className="login-text">Find your Arabic songs, clean up duplicates, sort what you liked, and keep playlists up to date.</p>
            <Button kind="primary" className="large" onClick={() => goToSpotifyLogin()}>Continue with Spotify</Button>
            {isOffline && <p className="error" role="alert">The login server is not running. Start it, then reload this page.</p>}

            <ul className="starts">
                {STARTS.map(({ workflow, text }) => {
                    const { icon: Icon, title } = findWorkflow(workflow);
                    return (
                        <li key={workflow}>
                            <button type="button" onClick={() => goToSpotifyLogin({ workflow })}>
                                <Icon size={22} aria-hidden="true" />
                                <span className="grow">
                                    <strong>{title}</strong>
                                    <span className="note">{text}</span>
                                </span>
                                <ArrowRight size={18} aria-hidden="true" />
                            </button>
                        </li>
                    );
                })}
            </ul>

            <form onSubmit={openLink}>
                <label className="field" htmlFor="login-link">Or start with one playlist</label>
                <div className="input-row">
                    <input
                        id="login-link"
                        type="text"
                        value={link}
                        onChange={e => {
                            setLink(e.target.value);
                            setLinkError(null);
                        }}
                        placeholder="Paste a playlist link"
                    />
                    <Button type="submit">Open</Button>
                </div>
                {linkError && <p className="error" role="alert">{linkError}</p>}
            </form>
        </main>
    );
}

export default LoginScreen;
