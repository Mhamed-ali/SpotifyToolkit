import { useEffect, useState } from 'react';

/** Whether an element with `position: sticky` and `top: -1px` is held at the top of the window. */
export const useIsStuck = (ref) => {
    const [isStuck, setIsStuck] = useState(false);
    useEffect(() => {
        // Only an element that is held there has its first line outside the window
        const observer = new IntersectionObserver(
            ([entry]) => setIsStuck(entry.intersectionRatio < 1 && entry.boundingClientRect.top < 0),
            { threshold: [0, 1] }
        );
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, [ref]);
    return isStuck;
};
