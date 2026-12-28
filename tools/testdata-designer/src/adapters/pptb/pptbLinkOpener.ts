/** Opens links through the PPTB host: in the browser and profile set for the tool's connection, or the default browser when none is set. */
import type { LinkOpener } from "../../core/ports";

export function createPptbLinkOpener(utils: Pick<ToolBoxAPI.UtilsAPI, "openInConnectionBrowser">): LinkOpener {
    return { open: (url) => utils.openInConnectionBrowser(url) };
}
