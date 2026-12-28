import { useEffect, useState, type RefObject } from "react";

/** Below this, half of the width is too little for a line of XML. */
const TWO_COLUMNS = 600;
/** One column is shorter, so scrollbars may go with it. The width this gives back must not bring the second column back, or both would alternate. */
const SCROLLBARS = 40;

/** Whether an element is wide enough for two columns of XML. */
export function useFitsTwice(ref: RefObject<HTMLElement | null>): boolean {
    const [fits, setFits] = useState(true);
    useEffect(() => {
        if (!ref.current) return;
        const observer = new ResizeObserver(([entry]) => {
            if (entry) setFits((did) => entry.contentRect.width >= TWO_COLUMNS + (did ? 0 : SCROLLBARS));
        });
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, [ref]);
    return fits;
}
