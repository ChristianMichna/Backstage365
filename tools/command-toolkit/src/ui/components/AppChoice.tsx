/** Whose bar the user works on: the one of an app, or what the table gives to all of them. */
import { useEffect, useRef, useState } from "react";
import type { RibbonState } from "../../app/ribbonStore";
import type { App } from "../../core/apps";
import { appsToChoose, countIn } from "../../core/ribbon/appVersions";
import { ownChains } from "../../core/ribbon/ownChains";
import type { OwnRibbon } from "../../core/ribbon/ownRibbon";
import { useMessages } from "../i18n";
import { barWithDraft } from "../workspace";
import { Icon } from "./Icon";
import { LoadState } from "./LoadState";

interface Props {
    state: Pick<RibbonState, "app" | "apps" | "loadApps" | "selectApp" | "own" | "bar" | "originals" | "location">;
    /** The draft. Null until the own ribbon is there. */
    ribbon: OwnRibbon | null;
}

export function AppChoice({ state, ribbon }: Props) {
    const { app, selectApp } = state;
    const { apps: m } = useMessages();
    const [isOpen, setIsOpen] = useState(false);
    const around = useRef<HTMLDivElement>(null);
    const opener = useRef<HTMLButtonElement>(null);
    const close = () => {
        setIsOpen(false);
        opener.current?.focus();
    };
    const choose = (next: App | null) => {
        selectApp(next);
        close();
    };
    return (
        <div
            ref={around}
            className="app-choice"
            onKeyDown={(event) => {
                if (event.key !== "Escape" || !isOpen) return;
                event.preventDefault();
                close();
            }}
            onBlur={({ relatedTarget }) => {
                if (relatedTarget && !around.current?.contains(relatedTarget)) setIsOpen(false);
            }}
        >
            <button
                ref={opener}
                type="button"
                className="tile"
                aria-label={`${m.choose}: ${app?.name ?? m.every}`}
                aria-expanded={isOpen}
                onClick={() => setIsOpen(!isOpen)}
            >
                <span className="name">{app?.name ?? m.every}</span>
                <Icon name="down" size={14} />
            </button>
            {isOpen && <Offers state={state} ribbon={ribbon} onChoose={choose} onLeave={() => setIsOpen(false)} />}
        </div>
    );
}

function Offers({ state, ribbon, onChoose, onLeave }: Props & { onChoose: (app: App | null) => void; onLeave: () => void }) {
    const { app, apps, loadApps } = state;
    const { apps: m } = useMessages();
    const menu = useRef<HTMLDivElement>(null);
    useEffect(() => void loadApps(), [loadApps]);
    // Only once: the user may have gone on from there when the apps arrive.
    useEffect(() => menu.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus(), []);
    useEffect(() => {
        const leave = ({ target }: PointerEvent) => {
            if (target instanceof Node && !menu.current?.parentElement?.contains(target)) onLeave();
        };
        document.addEventListener("pointerdown", leave);
        return () => document.removeEventListener("pointerdown", leave);
    }, [onLeave]);

    const own = ribbon ? ownChains(ribbon, barWithDraft(state, ribbon)).map(({ button }) => button) : [];
    const hintOf = (each: App) => {
        const { versions, onlyHere } = countIn(each, own);
        return m.has(versions, onlyHere);
    };
    const loaded = apps.status === "ready" ? apps.value : [];
    const offer = (each: App | null, name: string, hint: string) => (
        <button key={each?.id ?? ""} type="button" className="row" aria-pressed={app?.id === each?.id} onClick={() => onChoose(each)}>
            <span className="row-text">
                <span>{name}</span>
                <span className="secondary">{hint}</span>
            </span>
        </button>
    );
    return (
        <div ref={menu} className="panel app-offers" role="group" aria-label={m.choose}>
            {offer(null, m.every, m.everyHint)}
            {appsToChoose(loaded, own).map((each) => offer(each, each.name, hintOf(each)))}
            <LoadState of={apps} onRetry={() => void loadApps()} />
        </div>
    );
}
