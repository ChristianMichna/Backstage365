/** What a modern button is to the app the user works on, and its versions in the others. */
import { useEffect } from "react";
import type { RibbonState } from "../../app/ribbonStore";
import type { App } from "../../core/apps";
import { appsToChoose } from "../../core/ribbon/appVersions";
import type { Chain } from "../../core/ribbon/ownChains";
import { focusAround } from "../focusAround";
import { useMessages } from "../i18n";
import type { OwnRibbon } from "../../core/ribbon/ownRibbon";
import { shortFunction } from "../ribbonText";
import { Icon } from "./Icon";
import { LoadState } from "./LoadState";

/** The functions a click calls. */
export const functionsOf = ({ actions }: Chain): string[] => actions.flatMap((action) => (action.kind === "javascript" ? [action.functionName] : []));

interface VersionsProps extends Pick<RibbonState, "apps" | "loadApps"> {
    isMenu: boolean;
    ribbon: OwnRibbon;
    /** The versions single apps have. */
    versions: Chain[];
    onOpen: (app: App) => void;
}

/** Which app shows the button of the table, and which one its own version. */
export function Versions({ isMenu, ribbon, apps, loadApps, versions, onOpen }: VersionsProps) {
    const { apps: m } = useMessages();
    useEffect(() => void loadApps(), [loadApps]);
    const title = m.of[isMenu ? "menu" : "button"].versions;
    const hintOf = ({ id }: App) => {
        const version = versions.find(({ button }) => button.modern?.app?.id === id);
        if (!version) return m.same;
        const [called] = functionsOf(version);
        return called === undefined ? m.differs : m.calls(shortFunction(called));
    };
    return (
        <div className="app-versions" role="group" aria-label={title}>
            <span className="label">{title}</span>
            {apps.status === "ready" &&
                appsToChoose(apps.value, ribbon).map((app) => (
                    <button
                        key={app.id}
                        type="button"
                        className="row place"
                        onClick={(event) => {
                            focusAround(event);
                            onOpen(app);
                        }}
                    >
                        <span className="row-text">
                            <span>{app.name}</span>
                            <span className="secondary">{hintOf(app)}</span>
                        </span>
                        <Icon name="right" size={14} />
                    </button>
                ))}
            <LoadState of={apps} onRetry={() => void loadApps()} />
        </div>
    );
}

interface OfTableProps {
    app: string;
    isMenu: boolean;
    /** Null while nothing can change. */
    onChangeHere: (() => void) | null;
    onChangeEverywhere: () => void;
}

/** Lets the user say for whom they want to change a button of the table, before they do. */
export function OfTable({ app, isMenu, onChangeHere, onChangeEverywhere }: OfTableProps) {
    const { apps: m } = useMessages();
    const { belongsToTable, copyHint } = m.of[isMenu ? "menu" : "button"];
    return (
        <>
            <p className="hint">{belongsToTable(app)}</p>
            <button
                type="button"
                className="button primary"
                disabled={!onChangeHere}
                onClick={(event) => {
                    focusAround(event);
                    onChangeHere?.();
                }}
            >
                {m.changeHere(app)}
            </button>
            <button
                type="button"
                className="button"
                onClick={(event) => {
                    focusAround(event);
                    onChangeEverywhere();
                }}
            >
                {m.changeEverywhere}
            </button>
            <p className="hint">{copyHint(app)}</p>
        </>
    );
}
