import { useEffect, useState } from "react";
import type { Clipboard, LinkOpener } from "../../core/ports";
import { recordLink } from "../../core/run";
import { useMessages } from "../i18n/useMessages";
import { Icon } from "./Icon";

interface CreatedRecordProps {
    name: string;
    /** The card it was created for, where the list holds the records of several cards. */
    card?: string;
    /** The table, and below where the record was created: without either there is no link. */
    table: string | undefined;
    id: string;
    environmentUrl: string | null;
    clipboard: Clipboard;
    links: LinkOpener;
}

/** How long the note that the link was copied stays. */
const COPIED_NOTE_MS = 4000;

/** A record a run created: a click opens its form in the browser of the connection, the button beside it copies the link for another browser profile. */
export function CreatedRecord({ name, card, table, id, environmentUrl, clipboard, links }: CreatedRecordProps) {
    const m = useMessages().record;
    const [copied, setCopied] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), COPIED_NOTE_MS);
        return () => clearTimeout(timer);
    }, [copied]);

    // Runs of older versions saved activities without their id.
    const link = environmentUrl !== null && table && id !== "" ? recordLink(environmentUrl, table, id) : null;
    const label = (
        <>
            {card !== undefined && <span className="record-card">{card}</span>}
            <span className="record-name">{name}</span>
            {id !== "" ? <code>{id}</code> : <span className="record-note">{m.noId}</span>}
        </>
    );
    if (link === null) return <div className="record">{label}</div>;

    /** Takes the action itself, so a host that lacks the function is told to the user like one that refuses. */
    const attempt = async (action: () => Promise<void>, failed: (reason: string) => string) => {
        setCopied(false);
        setProblem(null);
        try {
            await action();
            return true;
        } catch (reason) {
            setProblem(failed(reason instanceof Error ? reason.message : String(reason)));
            return false;
        }
    };
    return (
        <>
            <div className="record-row">
                <button type="button" className="record" title={m.open} onClick={() => void attempt(() => links.open(link), m.openFailed)}>
                    {label}
                </button>
                <button
                    type="button"
                    className="icon-btn"
                    aria-label={m.copyLink(name)}
                    title={copied ? m.copied : m.copyLink(name)}
                    onClick={() => void attempt(() => clipboard.copyText(link), m.copyFailed).then(setCopied)}
                >
                    {/* The check mark takes the place of the icon, so nothing in the row moves under the pointer. */}
                    <Icon name={copied ? "check" : "link"} size={16} />
                </button>
                {copied && (
                    <span role="status" className="visually-hidden">
                        {m.copied}
                    </span>
                )}
            </div>
            {problem && (
                <p role="alert" className="record-problem">
                    <Icon name="alert" size={14} />
                    {problem}
                </p>
            )}
        </>
    );
}
