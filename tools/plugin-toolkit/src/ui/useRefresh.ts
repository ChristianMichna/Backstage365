import { useEffect, useState } from "react";
import type { StoreApi } from "zustand/vanilla";
import { loaded, type Loadable } from "../app/loadable";
import { RUN_LIMIT_MS } from "../app/within";
import type { WorkspaceState } from "../app/workspaceStore";
import type { KnownBuild } from "../core/build";

/** What the user has found by looking for a new build. */
export interface Found {
    builtAt: number;
    /** Whether that brought code they have not seen yet. */
    isNew: boolean;
}

/**
 * Loads the newest build when the user asks for it.
 * @param onBuild Shows its code, and says whether older code was in view.
 */
export function useRefresh(workspace: StoreApi<WorkspaceState>, onBuild: (build: KnownBuild) => boolean) {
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
        await checkSources();
        if (build.status !== "ready") return setFound(build);
        const wasOld = onBuild(build.value);
        const isNew = wasOld || before.status !== "ready" || before.value.builtAt !== build.value.builtAt;
        setFound({ status: "ready", value: { builtAt: build.value.builtAt, isNew } });
        await findCallers(true);
    };
    return { found, refresh, forget };
}
