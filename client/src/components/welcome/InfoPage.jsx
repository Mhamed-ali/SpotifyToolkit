import { useEffect, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Logo } from '../Sidebar';

/** A page of its own with a way back. It opens at the top, and screen readers start at the title. */
function InfoPage({ title, backText, className = '', children }) {
    const titleRef = useRef(null);

    useEffect(() => {
        titleRef.current.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }, []);

    return (
        <main className={`info-page ${className}`}>
            <Logo />
            <a href="#" className="back"><ArrowLeft size={18} aria-hidden="true" />{backText}</a>
            <h1 ref={titleRef} tabIndex={-1}>{title}</h1>
            {children}
        </main>
    );
}

export default InfoPage;
