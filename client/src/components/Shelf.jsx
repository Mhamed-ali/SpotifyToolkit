import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Button from './Button';

/**
 * A row of pictures that scrolls sideways, by touch, with the arrow keys, or with the buttons. `children`
 * are list items. `heading` can replace the title on screen.
 */
function Shelf({ title, heading = <h3>{title}</h3>, children }) {
    const listRef = useRef(null);
    const scroll = (direction) => listRef.current.scrollBy({ left: direction * listRef.current.clientWidth * 0.8, behavior: 'smooth' });
    return (
        <div className="shelf">
            <div className="panel-head">
                {heading}
                <span className="shelf-moves">
                    <Button kind="quiet" icon={ChevronLeft} label={`Back in ${title}`} onClick={() => scroll(-1)} />
                    <Button kind="quiet" icon={ChevronRight} label={`Further in ${title}`} onClick={() => scroll(1)} />
                </span>
            </div>
            <ol ref={listRef} aria-label={title} tabIndex={0}>{children}</ol>
        </div>
    );
}

export default Shelf;
