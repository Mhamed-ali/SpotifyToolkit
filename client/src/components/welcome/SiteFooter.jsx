import { useState } from 'react';
import { Heart } from 'lucide-react';
import { MAKER } from '../../config/site';
import { readContactKey } from '../../services/contact.service';

/** Only what is there. Contact comes with the key of its form. */
const LINKS = [
    { name: 'Questions', href: '#questions' },
    { name: 'Contact', href: '#contact', needsKey: true },
    { name: 'Privacy policy', href: '#privacy' }
];

function SiteFooter() {
    const [hasContact] = useState(() => readContactKey() !== '');
    return (
        <footer className="site-footer">
            <p>
                Made with <Heart size={15} className="heart" aria-hidden="true" /><span className="sr-only">love</span> by {MAKER}
            </p>
            <nav aria-label="About this site">
                <ul>
                    {LINKS.filter(({ needsKey }) => hasContact || !needsKey).map(({ name, href }) => (
                        <li key={name}><a href={href}>{name}</a></li>
                    ))}
                </ul>
            </nav>
        </footer>
    );
}

export default SiteFooter;
