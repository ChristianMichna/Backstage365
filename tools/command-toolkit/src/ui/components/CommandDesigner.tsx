/** The way to Microsoft's command designer, the only place that writes Power Fx formulas. */
import { useEffect, useState } from "react";
import type { OpenAppState } from "../../app/openAppStore";
import type { Environment } from "../../core/ports";
import type { BarLocation } from "../../core/ribbon/location";
import type { Table } from "../../core/solutions";
import { useMessages } from "../i18n";
import { Icon } from "./Icon";
import { OpenApp } from "./OpenApp";

interface Props {
    table: Table;
    environment: Environment;
    place: BarLocation;
    /** What the user is looking at, and would write a formula for. */
    about: "click" | "visibility";
    /** The name of the only app that shows the button. */
    onlyInApp: string | null;
    /** Whether the draft of the table has changes that are not published. */
    isChanged: boolean;
    openApp: OpenAppState;
    /** Reads the bar again, with what the user has done over there. */
    onReload: () => void;
}

export function CommandDesigner({ table, environment, place, about, onlyInApp, isChanged, openApp, onReload }: Props) {
    const { designer: m } = useMessages();
    const { question, close } = openApp;
    const [hasLooked, setHasLooked] = useState(false);
    // Whatever is still open is about this button.
    useEffect(() => close, [close]);
    const isOnItsWay = question !== null && !question.isAsked;
    return (
        <div className="editor">
            <span className="label">{m.title}</span>
            <p className="hint">{m.hint[about]}</p>
            {isChanged && <p className="notice">{m.publishFirst}</p>}
            <button
                type="button"
                className="button"
                disabled={isOnItsWay}
                onClick={() => {
                    setHasLooked(true);
                    void openApp.look(table, environment, { kind: "designer", place, onlyInApp });
                }}
            >
                <Icon name="open" />
                {isOnItsWay ? m.opening : m.open}
            </button>
            <OpenApp {...openApp} />
            {hasLooked && !question && !isChanged && (
                <>
                    <p className="hint">{m.reloadHint}</p>
                    <button type="button" className="button" onClick={onReload}>
                        {m.reload}
                    </button>
                </>
            )}
        </div>
    );
}
