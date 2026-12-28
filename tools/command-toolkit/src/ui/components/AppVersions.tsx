/** What a modern button is to the app the user works on, and its versions in the others. */
import { useEffect } from "react";
import type { RibbonState } from "../../app/ribbonStore";
import type { App } from "../../core/apps";
import type { Chain } from "../../core/ribbon/ownChains";
import { useMessages } from "../i18n";
import { shortFunction } from "../ribbonText";
import { Icon } from "./Icon";
import { LoadState } from "./LoadState";

/** The functions a click calls. */
export const functionsOf = ({ actions }: Chain): string[] => actions.flatMap((action) => (action.kind === "javascript" ? [action.functionName] : []));

interface VersionsProps extends Pick<RibbonState, "apps" | "loadApps"> {
    /** The versions single apps have. */
    versions: Chain[];
    onOpen: (app: App) => void;
}

/** Which app shows the button of the table, and which one its own version. */
export function Versions({ apps, loadApps, versions, onOpen }: VersionsProps) {
    const { apps: m } = useMessages();
    useEffect(() => void loadApps(), [loadApps]);
    const hintOf = ({ name }: App) => {
        const version = versions.find(({ button }) => button.modern?.app === name);
        if (!version) return m.same;
        const [called] = functionsOf(version);
        return called === undefined ? m.differs : m.calls(shortFunction(called));
    };
    return (
        <div role="group" aria-label={m.versions}>
            <span className="label">{m.versions}</span>
            {apps.status === "ready" &&
                apps.value.map((app) => (
                    <button key={app.id} type="button" className="row" onClick={() => onOpen(app)}>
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
    return (
        <>
            <p className="hint">{m.belongsToTable(app)}</p>
            <button type="button" className="button primary" disabled={!onChangeHere} onClick={() => onChangeHere?.()}>
                {m.changeHere(app)}
            </button>
            <button type="button" className="button" onClick={onChangeEverywhere}>
                {m.changeEverywhere}
            </button>
            <p className="hint">{isMenu ? m.menuCopyHint(app) : m.copyHint(app)}</p>
        </>
    );
}
