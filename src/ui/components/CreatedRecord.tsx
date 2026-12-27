import { useEffect, useState } from "react";
import type { Clipboard, LinkOpener } from "../../core/ports";
import { recordLink } from "../../core/run";
import { useMessages } from "../i18n/useMessages";
import { Icon } from "./Icon";

interface CreatedRecordProps {
    name: string;
    table: string;
    id: string;
    /** Where the record was created; without it there is no link. */
    environmentUrl: string | null;
    clipboard: Clipboard;
    /** Without it the link can only be copied. */
    links: LinkOpener | undefined;
}

/** How long the note that the link was copied stays. */
const COPIED_NOTE_MS = 4000;

/** A record a run created: a click opens its form in the browser of the connection, the button beside it copies the link for another browser profile. */
export function CreatedRecord({ name, table, id, environmentUrl, clipboard, links }: CreatedRecordProps) {
    const m = useMessages().record;
    const [copied, setCopied] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), COPIED_NOTE_MS);
        return () => clearTimeout(timer);
    }, [copied]);

    // Runs of older versions saved activities without their id.
    const link = environmentUrl !== null && id !== "" ? recordLink(environmentUrl, table, id) : null;
    const label = (
        <>
            <span className="record-name">{name}</span>
            {id !== "" ? <code>{id}</code> : <span className="record-note">{m.noId}</span>}
        </>
    );
    if (link === null) return <div className="record">{label}</div>;

    const attempt = async (action: Promise<void>, failed: (reason: string) => string) => {
        setCopied(false);
        setProblem(null);
        try {
            await action;
            return true;
        } catch (reason) {
            setProblem(failed(reason instanceof Error ? reason.message : String(reason)));
            return false;
        }
    };
    return (
        <>
            <div className="record-row">
                {links ? (
                    <button type="button" className="record" title={m.open} onClick={() => void attempt(links.open(link), m.openFailed)}>
                        {label}
                    </button>
                ) : (
                    <div className="record">{label}</div>
                )}
                <button
                    type="button"
                    className="icon-btn"
                    aria-label={m.copyLink(name)}
                    title={copied ? m.copied : m.copyLink(name)}
                    onClick={() => void attempt(clipboard.copyText(link), m.copyFailed).then(setCopied)}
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
