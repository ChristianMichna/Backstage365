/** Opens links in a new tab of a plain browser (npm run dev). */
import type { LinkOpener } from "../../core/ports";

export function createBrowserLinkOpener(): LinkOpener {
    return {
        open: (url) => {
            window.open(url, "_blank", "noopener");
            return Promise.resolve();
        },
    };
}
