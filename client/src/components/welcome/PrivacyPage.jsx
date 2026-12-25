import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { SPOTIFY_APPS_URL } from '../../config/site';
import { readContactKey } from '../../services/contact.service';
import { Logo } from '../Sidebar';

/** Has to match what the app does. Change it together with what is stored, or where it is sent. */
function PrivacyPage() {
    const [canSendMessages] = useState(() => readContactKey() !== '');
    const titleRef = useRef(null);

    useEffect(() => {
        titleRef.current.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }, []);

    return (
        <main className="privacy">
            <Logo />
            <a href="#" className="back"><ArrowLeft size={18} aria-hidden="true" />Back to the start page</a>
            <h1 ref={titleRef} tabIndex={-1}>Privacy policy</h1>
            <p className="note">Last changed on December 25, 2026</p>
            <p>
                The toolkit has no accounts, no database, no ads and no visitor statistics. Your songs go from Spotify straight to your browser, not through the server of this site.
            </p>

            <h2>What your browser keeps</h2>
            <ul>
                <li><strong>Your login,</strong> in a cookie that the page itself cannot read. It is deleted when you log out, or 30 days after your last visit. Another cookie protects the login itself, and lasts ten minutes.</li>
                <li><strong>The songs of your last visit,</strong> with the genres and countries of their artists, so that the toolkit opens faster. They are used for at most a week, and deleted when you log out.</li>
                <li><strong>Backups, smart playlists, your corrections to Arabic songs, and the last order of your top songs.</strong> They stay after you log out, until you clear the data of this site in your browser.</li>
                <li><strong>Your settings,</strong> such as the theme and the columns for Excel. They stay too. A tool or playlist link that you choose before logging in is kept only until you are logged in.</li>
            </ul>

            <h2>What the server sees</h2>
            <p>
                The server handles the login. It uses the cookie to ask Spotify for access, passes that on to your browser, and keeps no copy. It never receives your songs or playlists. Like most web servers, it writes a technical log of the requests it gets, with the time, the address of the page, your IP address and the type of browser.
            </p>

            <h2>What others receive</h2>
            <ul>
                <li><strong>Spotify</strong> receives your login, and every request to read or change your library. Your covers and the player come from Spotify too. The profile that Spotify sends to your browser includes your email address. The toolkit does not use or store it.</li>
                <li><strong>Wikidata</strong> receives the Spotify ids of artists, but only when you open the countries in Insights. The request does not say who you are.</li>
                {canSendMessages && (
                    <li><strong>Web3Forms</strong> receives what you write in the contact form, and emails it to me. It may also store your IP address and the type of browser. It keeps messages for up to three years.</li>
                )}
            </ul>
            <p>As with every website, all of them see the IP address that your browser asks from.</p>

            <h2>How to stop</h2>
            <p>
                Log out to delete your login and your songs from this browser. Clear the data of this site in your browser to delete the rest. To take the access back, open <a href={SPOTIFY_APPS_URL}>the apps page of your Spotify account</a> and choose Remove Access.
            </p>
        </main>
    );
}

export default PrivacyPage;
