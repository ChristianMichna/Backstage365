/** Whose bar the user works on: the one of an app, or what the table gives to all of them. */
import { useEffect, useRef, useState } from "react";
import type { RibbonState } from "../../app/ribbonStore";
import type { App } from "../../core/apps";
import { appsWithOwn, originalOf } from "../../core/ribbon/appVersions";
import { ownButtons } from "../../core/ribbon/ownButtons";
import type { OwnRibbon } from "../../core/ribbon/ownRibbon";
import { useMessages } from "../i18n";
import { Icon } from "./Icon";
import { LoadState } from "./LoadState";

interface Props extends Pick<RibbonState, "app" | "apps" | "loadApps" | "selectApp"> {
    /** Null until the own ribbon is there. */
    ribbon: OwnRibbon | null;
}

export function AppChoice({ app, apps, loadApps, selectApp, ribbon }: Props) {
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
            {isOpen && <Offers {...{ app, apps, loadApps, ribbon }} onChoose={choose} onLeave={() => setIsOpen(false)} />}
        </div>
    );
}

function Offers({ app, apps, loadApps, ribbon, onChoose, onLeave }: Omit<Props, "selectApp"> & { onChoose: (app: App | null) => void; onLeave: () => void }) {
    const { apps: m } = useMessages();
    const menu = useRef<HTMLDivElement>(null);
    useEffect(() => void loadApps(), [loadApps]);
    useEffect(() => {
        menu.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
        const leave = ({ target }: PointerEvent) => {
            if (target instanceof Node && !menu.current?.parentElement?.contains(target)) onLeave();
        };
        document.addEventListener("pointerdown", leave);
        return () => document.removeEventListener("pointerdown", leave);
    }, [onLeave]);

    const all = ribbon ? ownButtons(ribbon) : [];
    const owners = ribbon ? appsWithOwn(ribbon) : [];
    const hintOf = ({ name }: App) => {
        const own = owners.find((each) => each.app.name === name)?.buttons ?? [];
        const versions = own.filter((button) => originalOf(button, all)).length;
        return m.has(versions, own.length - versions);
    };
    const loaded = apps.status === "ready" ? apps.value : [];
    // An app may have lost the table and still have buttons for it.
    const others = owners.flatMap((each) => (loaded.some(({ name }) => name === each.app.name) ? [] : [each.app]));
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
            {[...loaded, ...others].map((each) => offer(each, each.name, hintOf(each)))}
            <LoadState of={apps} onRetry={() => void loadApps()} />
        </div>
    );
}
