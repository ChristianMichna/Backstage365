import { useEffect, useState } from "react";
import type { StoreApi } from "zustand/vanilla";
import { loaded, type Loadable } from "../app/loadable";
import { RUN_LIMIT_MS } from "../app/within";
import type { WorkspaceState } from "../app/workspaceStore";

/** What the user has found by looking for a new build. */
export interface Found {
    builtAt: number;
    /** Whether that brought code they have not seen yet. */
    isNew: boolean;
}

/**
 * Loads the newest build when the user asks for it.
 * @param onBuild Shows its code, and says whether a run of an older one was in view.
 */
export function useRefresh(workspace: StoreApi<WorkspaceState>, onBuild: () => boolean) {
    const [found, setFound] = useState<Loadable<Found>>({ status: "idle" });
    const forget = () => setFound({ status: "idle" });
    // Who comes back from another window may have built there.
    useEffect(() => {
        window.addEventListener("focus", forget);
        return () => window.removeEventListener("focus", forget);
    }, []);
    const refresh = async () => {
        const { build: before, refresh, checkSources, findCallers } = workspace.getState();
        setFound({ status: "loading" });
        const build = await loaded(RUN_LIMIT_MS, refresh());
        if (build.status === "failed") return setFound(build);
        if (build.status !== "ready") return;
        const { builtAt } = build.value;
        const isOther = before.status !== "ready" || before.value.builtAt !== builtAt;
        if (!isOther) {
            // With another build the store does both by itself.
            void findCallers(true);
            await checkSources();
        }
        const wasOld = onBuild();
        setFound({ status: "ready", value: { builtAt, isNew: wasOld || isOther } });
    };
    return { found, refresh, forget };
}
