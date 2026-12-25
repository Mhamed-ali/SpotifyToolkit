import { useScrollToHash } from '../hooks/useHash';
import { readContactKey } from '../services/contact.service';
import ContactForm from './welcome/ContactForm';
import InfoPage from './welcome/InfoPage';
import PrivacyPage from './welcome/PrivacyPage';
import Questions from './welcome/Questions';
import SiteFooter from './welcome/SiteFooter';

const BACK_TEXT = 'Back to your library';

/** What the links in the footer open for people who are logged in. The library stays as they left it. */
function InfoScreen({ hash }) {
    useScrollToHash(hash === '#contact' ? hash : '');
    return (
        <div className="welcome">
            {hash === '#privacy' ? <PrivacyPage backText={BACK_TEXT} /> : (
                <InfoPage title={readContactKey() ? 'Questions and contact' : 'Questions'} backText={BACK_TEXT}>
                    <Questions />
                    <ContactForm />
                </InfoPage>
            )}
            <SiteFooter />
        </div>
    );
}

export default InfoScreen;
