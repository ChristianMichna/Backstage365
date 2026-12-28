import type { ReactNode } from "react";
import type { Loadable } from "../../app/loadable";
import type { Environment } from "../../core/ports";
import type { KnownBuild } from "../../core/build";
import { useMessages } from "../i18n";
import { fileName } from "../file";
import type { Found } from "../useRefresh";
import { Icon } from "./Icon";

interface Props {
    environment: Environment | null;
    build: KnownBuild | null;
    /** What became of the last look for a new build. */
    found: Loadable<Found>;
    /** Source files that are newer than the build. */
    changed: string[];
    onRefresh: () => void;
    onChangeProject: () => void;
    children?: ReactNode;
}

export function Header({ environment, build, found, changed, onRefresh, onChangeProject, children }: Props) {
    const m = useMessages();
    const tell = ({ builtAt, isNew }: Found) => {
        if (builtAt !== build?.builtAt) return null;
        return changed.length ? m.header.unbuilt(changed.join(", ")) : isNew ? m.header.loaded : m.header.newest;
    };
    return (
        <header>
            <div className="tile brand">
                <Icon name="code" size={18} />
                Plugin Toolkit
            </div>
            {build && (
                <>
                    <button type="button" className="tile" title={m.header.setup} onClick={onChangeProject}>
                        <span className="name">{fileName(build.dll)}</span> <span className="secondary">{m.header.built(m.time(build.builtAt))}</span>
                        <Icon name="folder" />
                    </button>
                    <button type="button" className="tile quiet" title={m.header.refreshHint} disabled={found.status === "loading"} onClick={onRefresh}>
                        <Icon name="refresh" />
                        {m.header.refresh}
                    </button>
                    <span className="looked secondary" role="status">
                        {found.status === "loading" ? m.loading : found.status === "ready" && tell(found.value)}
                    </span>
                </>
            )}
            {!build && <span className="space" />}
            {environment && (
                // Where people look for the way to take the helper out again. Without a build they are there already.
                <button type="button" className="tile environment" title={m.header.setup} disabled={!build} onClick={onChangeProject}>
                    <span className="pill">{environment.stage}</span> <span className="name">{environment.name}</span>
                </button>
            )}
            {children}
        </header>
    );
}
