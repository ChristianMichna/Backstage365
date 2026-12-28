/** What a modern button is to the app the user works on, and its versions in the others. */
import { useEffect } from "react";
import type { RibbonState } from "../../app/ribbonStore";
import type { App } from "../../core/apps";
import { appsToChoose, ofAppsIn, onlyInVersion, replacedIn, roleOf, versionsOf, type Role } from "../../core/ribbon/appVersions";
import type { Chain } from "../../core/ribbon/ownChains";
import { isModernGroup } from "../../core/ribbon/location";
import type { OwnButton } from "../../core/ribbon/ownButtons";
import type { OwnRibbon } from "../../core/ribbon/ownRibbon";
import { nameOf } from "../changeText";
import { focusAround } from "../focusAround";
import { useMessages, type Messages } from "../i18n";
import { shortFunction } from "../ribbonText";
import { onlyAppOf } from "../workspace";
import { Icon } from "./Icon";
import { LoadState } from "./LoadState";

/** The functions a click calls. */
export const functionsOf = ({ actions }: Chain): string[] => actions.flatMap((action) => (action.kind === "javascript" ? [action.functionName] : []));

/** What the user reads about a button in a list because of the apps. */
export function appNoteOf(button: OwnButton, app: App | null, own: OwnButton[], { apps: m }: Messages): string {
    const names = versionsOf(button, own).flatMap(({ modern }) => (modern?.app && !modern.isDisabled ? [modern.app.name] : []));
    const isEntry = button.list !== null && !isModernGroup(button.list);
    const notes: Record<Role, string> = {
        classic: "",
        shared: names.length ? m.haveVersion(names) : "",
        // An entry comes with its menu.
        ofTable: isEntry ? "" : m.fromTable,
        withMenu: "",
        version: m.ownVersion,
        onlyHere: m.onlyHere,
    };
    return notes[roleOf(button, app, own)];
}

interface Props {
    chain: Chain;
    /** Those of all apps. */
    chains: Chain[];
    state: Pick<RibbonState, "app" | "apps" | "loadApps" | "selectApp">;
    ribbon: OwnRibbon;
    /** Gives the open app its own version. Null while nothing can change. */
    onChangeHere: (() => void) | null;
}

/** What the user has to know about the apps before they change a button. */
export function AboutApps(props: Props) {
    const { apps: m, details } = useMessages();
    const { chain, chains, state, onChangeHere } = props;
    const { button } = chain;
    const own = chains.map((each) => each.button);
    const isMenu = button.menu !== null;
    const app = onlyAppOf(chain)?.name ?? "";
    switch (roleOf(button, state.app, own)) {
        case "classic":
            return state.app && <p className="hint">{m.classic}</p>;
        case "ofTable":
            return state.app && <OfTable app={state.app.name} isMenu={isMenu} onChangeHere={onChangeHere} onChangeEverywhere={() => state.selectApp(null)} />;
        case "version": {
            const others = onlyInVersion(button, own).map(({ label }) => label);
            return (
                <>
                    <p className="hint">{m.of[isMenu ? "menu" : "button"].isVersion(app)}</p>
                    {isMenu && <p className="hint">{m.menuGoes(app, others)}</p>}
                </>
            );
        }
        case "withMenu":
        case "onlyHere":
            return <p className="hint">{details.onlyInApp(app)}</p>;
        case "shared":
            // The menu around it may be one of somebody else, for one app.
            return app ? <p className="hint">{details.onlyInApp(app)}</p> : <Versions {...props} />;
    }
}

/** Which app shows the button of the table, and which one something of its own. */
function Versions({ chain: { button }, chains, state: { apps, loadApps, selectApp }, ribbon }: Props) {
    const { apps: m } = useMessages();
    useEffect(() => void loadApps(), [loadApps]);
    const title = m.of[button.menu ? "menu" : "button"].versions;
    const own = chains.map((each) => each.button);
    const replaced = replacedIn(button, own);
    const ofApps = ofAppsIn(button, own).map(nameOf);
    const hintOf = ({ id }: App) => {
        const other = replaced.find(({ app }) => app.id === id);
        if (!other) return m.same;
        const version = chains.find((each) => each.button === other.by);
        if (!version) return m.lacks;
        const [called] = functionsOf(version);
        return called === undefined ? m.differs : m.calls(shortFunction(called));
    };
    return (
        <>
            <p className="hint">{replaced.length ? m.sharedByOthers : m.shared}</p>
            {ofApps.length > 0 && <p className="hint">{m.menuHolds(ofApps)}</p>}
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
                                selectApp(app);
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
        </>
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
function OfTable({ app, isMenu, onChangeHere, onChangeEverywhere }: OfTableProps) {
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
