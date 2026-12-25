import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { readAddress } from '../config/address';
import { findWorkflow, goToSpotifyLogin } from '../config/workflows';
import { useHash, useScrollToHash } from '../hooks/useHash';
import Button from './Button';
import { Logo } from './Sidebar';
import ContactForm from './welcome/ContactForm';
import Points from './welcome/Points';
import PrivacyPage from './welcome/PrivacyPage';
import Questions from './welcome/Questions';
import SiteFooter from './welcome/SiteFooter';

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

/** The way in: log in, choose a tool first, or start with one playlist. */
function Start({ provider }) {
    const isOffline = useServerStatus();
    const [link, setLink] = useState('');
    const [linkError, setLinkError] = useState(null);

    // The address of a tool, such as from a bookmark, opens it after the login
    const continueToTool = () => goToSpotifyLogin({ workflow: readAddress(window.location.hash)?.workflow });

    const openLink = (event) => {
        event.preventDefault();
        if (!link.trim()) return;
        if (provider.extractPlaylistIdFromInput(link)) goToSpotifyLogin({ link });
        else setLinkError('That is not a Spotify playlist link. In Spotify, open the playlist and choose Share, then Copy link.');
    };

    return (
        <section className="start" aria-label="Log in">
            <div className="start-lead">
                <Logo />
                <h1>Put your Spotify library in order</h1>
                <p className="login-text">Find your Arabic songs, clean up duplicates, sort what you liked, and keep playlists up to date.</p>
                <Button kind="primary" className="large" onClick={continueToTool}>Continue with Spotify</Button>
                {isOffline && <p className="error" role="alert">The login server is not running. Start it, then reload this page.</p>}
            </div>
            <div className="start-choices">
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
            </div>
        </section>
    );
}

/**
 * What people see before they log in. The privacy policy is a page of its own, at #privacy, so that
 * it can be linked to.
 */
function LoginScreen({ provider }) {
    const hash = useHash();
    const isPrivacy = hash === '#privacy';

    useScrollToHash(hash);

    return (
        <div className="welcome">
            {isPrivacy ? <PrivacyPage backText="Back to the start page" /> : (
                <main>
                    <Start provider={provider} />
                    <Points />
                    <Questions />
                    <ContactForm />
                </main>
            )}
            <SiteFooter />
        </div>
    );
}

export default LoginScreen;
