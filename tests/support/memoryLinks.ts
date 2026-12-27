import type { LinkOpener } from "../../src/core/ports";

/** A browser that remembers which links were opened. */
export function memoryLinks() {
    const opened: string[] = [];
    const links: LinkOpener = {
        open: (url) => {
            opened.push(url);
            return Promise.resolve();
        },
    };
    return { links, opened };
}
