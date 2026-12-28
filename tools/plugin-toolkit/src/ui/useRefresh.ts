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
        const { build: before, refresh: readBuild, checkSources, findCallers } = workspace.getState();
        /** Null when there is nothing to tell. The user may have looked for a build of another project since. */
        const tell = (what: Loadable<Found> | null) => setLast((now) => (now && now.of !== project ? now : what && { of: project, found: what }));
        setLast({ of: project, found: { status: "loading" } });
        const build = await loaded(RUN_LIMIT_MS, readBuild());
        const isOther = build.status === "ready" && (before.status !== "ready" || before.value.builtAt !== build.value.builtAt);
        if (build.status === "ready" && !isOther) {
            // With another build the store does both by itself.
            void findCallers(true);
            await checkSources();
        }
        // After the last wait, because the user can go on to another project during each.
        if (workspace.getState().project !== project) return tell(null);
        if (build.status === "failed") return tell(build);
        if (build.status !== "ready") return;
        const isUnseen = onBuild();
        tell({ status: "ready", value: { builtAt: build.value.builtAt, isNew: isUnseen || isOther } });
    };
    const found: Loadable<Found> = last?.of === project ? last.found : { status: "idle" };
    return { found, refresh, forget };
}
