import { useEffect, useState } from "react";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import { loaded, type Loadable } from "../app/loadable";
import { RUN_LIMIT_MS } from "../app/within";
import type { WorkspaceState } from "../app/workspaceStore";
import type { Project } from "../core/build";

/** What the user has found by looking for a new build. */
export interface Found {
    builtAt: number;
    /** Whether that brought code they have not seen yet. */
    isNew: boolean;
}

/**
 * Loads the newest build when the user asks for it.
 * @param onBuild Shows its code, and says whether the user has not seen it yet.
 */
export function useRefresh(workspace: StoreApi<WorkspaceState>, onBuild: () => boolean) {
    const { project } = useStore(workspace);
    const [last, setLast] = useState<{ of: Project | null; found: Loadable<Found> } | null>(null);
    const forget = () => setLast(null);
    // Who comes back from another window may have built there.
    useEffect(() => {
        window.addEventListener("focus", forget);
        return () => window.removeEventListener("focus", forget);
    }, []);
    const refresh = async () => {
        const { build: before, refresh, checkSources, findCallers } = workspace.getState();
        const tell = (found: Loadable<Found>) => setLast({ of: project, found });
        tell({ status: "loading" });
        const build = await loaded(RUN_LIMIT_MS, refresh());
        // The user has gone on to another project.
        if (workspace.getState().project !== project) return;
        if (build.status === "failed") return tell(build);
        if (build.status !== "ready") return;
        const { builtAt } = build.value;
        const isOther = before.status !== "ready" || before.value.builtAt !== builtAt;
        if (!isOther) {
            // With another build the store does both by itself.
            void findCallers(true);
            await checkSources();
        }
        const isUnseen = onBuild();
        tell({ status: "ready", value: { builtAt, isNew: isUnseen || isOther } });
    };
    const found: Loadable<Found> = last?.of === project ? last.found : { status: "idle" };
    return { found, refresh, forget };
}
