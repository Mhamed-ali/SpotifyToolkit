import { useCallback, useState } from 'react';
import { Heart } from 'lucide-react';
import { MAKER } from '../../config/site';
import SoonDialog from '../dialogs/SoonDialog';

const NOT_READY = 'This page is not ready yet.';

/** A link has an `href`, or else the text of the "Coming soon" pop-up that takes its place. */
const GROUPS = [
    {
        title: 'Resources',
        links: [
            { name: 'Questions', href: '#questions' },
            { name: 'How-to guide', soon: NOT_READY },
            { name: 'Changelog', soon: NOT_READY },
            { name: 'Blog', soon: NOT_READY },
            { name: 'AI assistants', soon: NOT_READY }
        ]
    },
    {
        title: 'Legal',
        links: [
            { name: 'Privacy policy', href: '#privacy' },
            { name: 'Terms of use', soon: NOT_READY }
        ]
    },
    {
        title: 'Project',
        links: [
            { name: 'Contact', href: '#contact' },
            { name: 'Stats', soon: NOT_READY },
            { name: 'Support the project', icon: Heart, soon: 'There is no way to support the project yet. Thank you for wanting to!' }
        ]
    }
];

function SiteFooter() {
    const [soon, setSoon] = useState(null); // the link whose pop-up is open
    const closeSoon = useCallback(() => setSoon(null), []);
    return (
        <>
            <footer className="site-footer">
                <p>
                    Made with <Heart size={15} className="heart" aria-hidden="true" /><span className="sr-only">love</span> by {MAKER}
                </p>
                {GROUPS.map(({ title, links }) => (
                    <nav key={title} aria-label={title}>
                        <h2>{title}</h2>
                        <ul>
                            {links.map(link => (
                                <li key={link.name}>
                                    {link.href
                                        ? <a href={link.href}>{link.name}</a>
                                        : (
                                            <button type="button" aria-haspopup="dialog" onClick={() => setSoon(link)}>
                                                {link.name}
                                                {link.icon && <link.icon size={15} className="heart" aria-hidden="true" />}
                                            </button>
                                        )}
                                </li>
                            ))}
                        </ul>
                    </nav>
                ))}
            </footer>
            {soon && <SoonDialog title={soon.name} onClose={closeSoon}>{soon.soon}</SoonDialog>}
        </>
    );
}

export default SiteFooter;
