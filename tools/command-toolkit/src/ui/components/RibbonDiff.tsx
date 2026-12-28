/** Two states of a ribbon beside or below each other, with the changes under the name of the button they belong to. */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { groupChanges, type ChangeGroup } from "../../core/ribbon/changeGroups";
import type { OwnRibbon } from "../../core/ribbon/ownRibbon";
import type { RibbonChange } from "../../core/ribbon/ribbonChanges";
import { blockOf, ribbonDiff, type DiffBlock, type DiffLine, type DiffRow } from "../../core/ribbon/ribbonDiff";
import { groupText } from "../changeText";
import { useMessages } from "../i18n";

interface Props {
    before: OwnRibbon;
    after: OwnRibbon;
    /** The changes between them, where the order matters. */
    changes?: ChangeGroup[];
    /** What the two states are called. */
    names: { before: string; after: string };
    /** Gives each group an id to jump to. */
    idOf?: (index: number) => string;
}

const TOKENS = /(?<comment><!--.*)|(?<tag><\/?[^\s<>/]+|\/?>)|(?<attribute>[^\s<>"=]+(?==))|(?<value>"[^"]*")|[^<"\s]+|\s+|./gu;

/** The piece of a line that is not the same in another one, widened to whole words. */
function changedPiece(text: string, other: string): [from: number, to: number] {
    const wordsOf = (line: string): string[] => line.match(/[\p{L}\p{N}]+|./gu) ?? [];
    const [words, others] = [wordsOf(text), wordsOf(other)];
    const shorter = Math.min(words.length, others.length);
    let start = 0;
    while (start < shorter && words[start] === others[start]) start++;
    let end = 0;
    while (end < shorter - start && words.at(-1 - end) === others.at(-1 - end)) end++;
    return [words.slice(0, start).join("").length, text.length - words.slice(words.length - end).join("").length];
}

function Code({ text, other, indent }: { text: string; other: string | null; indent: string }) {
    const [from, to] = other === null ? [0, 0] : changedPiece(text, other);
    const depth = indent.length + text.search(/\S/);
    return (
        <code style={{ "--depth": `${depth}ch` } as CSSProperties}>
            {indent}
            {[...text.matchAll(TOKENS)].flatMap(({ 0: token, index, groups = {} }) => {
                const kind = Object.keys(groups).find((name) => groups[name] !== undefined) ?? "";
                const cuts = [index, ...[from, to].filter((cut) => cut > index && cut < index + token.length), index + token.length];
                return cuts.slice(1).map((end, piece) => {
                    const start = cuts[piece] ?? end;
                    const isMarked = start >= from && end <= to;
                    return (
                        <span key={start} className={`${kind}${isMarked ? " marked" : ""}`}>
                            {text.slice(start, end)}
                        </span>
                    );
                });
            })}
        </code>
    );
}

interface SideProps {
    line: DiffLine | null;
    /** The line that stands for this one in the other state. */
    other: DiffLine | null;
    /** Null for a line that has not changed. */
    sign: "+" | "−" | null;
}

function Side({ line, other, sign, indent }: SideProps & { indent: string }) {
    const change = sign === "+" ? " added" : sign ? " removed" : "";
    if (!line)
        return (
            <>
                <td className="number nothing" />
                <td className="nothing" />
            </>
        );
    return (
        <>
            <td className={`number${change}`}>
                {line.number}
                <span className="sign">{sign}</span>
            </td>
            <td className={change.trim() || undefined}>
                <Code text={line.text} other={sign && other ? other.text : null} indent={indent} />
            </td>
        </>
    );
}

/** Below each other, the old lines of a change stand above the new ones. */
function inlineSides(rows: DiffRow[]): SideProps[] {
    const sides: SideProps[] = [];
    let added: SideProps[] = [];
    for (const { before, after, isChanged } of [...rows, { before: null, after: null, isChanged: false }]) {
        if (isChanged) {
            if (before) sides.push({ line: before, other: after, sign: "−" });
            if (after) added.push({ line: after, other: before, sign: "+" });
        } else {
            sides.push(...added);
            added = [];
            if (after) sides.push({ line: after, other: null, sign: null });
        }
    }
    return sides;
}

function Rows({ rows, isInline, indent = "" }: { rows: DiffRow[]; isInline: boolean; indent?: string }) {
    if (isInline)
        return inlineSides(rows).map((side, line) => (
            <tr key={line}>
                <Side {...side} indent={indent} />
            </tr>
        ));
    return rows.map((row, line) => (
        <tr key={line}>
            <Side line={row.before} other={row.after} sign={row.isChanged ? "−" : null} indent={indent} />
            <Side line={row.after} other={row.before} sign={row.isChanged ? "+" : null} indent={indent} />
        </tr>
    ));
}

interface WholeProps {
    blocks: DiffBlock[];
    isInline: boolean;
    name: string;
    /** The ids to jump to. */
    ids: Map<DiffBlock, string>;
}

/** Changed and unchanged parts, one below the other as in the file. */
function Whole({ blocks, isInline, name, ids }: WholeProps) {
    return (
        <table className={isInline ? "inline" : undefined} aria-label={name}>
            {blocks.map((block) => (
                <tbody key={block.key} id={ids.get(block)} tabIndex={ids.has(block) ? -1 : undefined} className={block.isChanged ? "changed" : undefined}>
                    <Rows rows={block.rows} isInline={isInline} indent={block.indent} />
                </tbody>
            ))}
        </table>
    );
}

/** Below this, half of the width is too little for a line of XML. */
const TWO_COLUMNS = 600;
/** One column is shorter, so scrollbars may go with it. The width this gives back must not bring the second column back, or both would alternate. */
const SCROLLBARS = 40;

/** What a button is comes first, then what it does, then what it says. */
const KINDS = ["CustomAction", "HideCustomAction", "GroupTemplate", "CommandDefinition", "TabDisplayRule", "DisplayRule", "EnableRule", "LocLabel"];
const byKind = (a: RibbonChange, b: RibbonChange) => KINDS.indexOf(a.part.kind) - KINDS.indexOf(b.part.kind);

export function RibbonDiff({ before, after, changes, names, idOf }: Props) {
    const m = useMessages();
    const [wantsInline, setWantsInline] = useState(false);
    const [isNarrow, setIsNarrow] = useState(false);
    const isInline = wantsInline || isNarrow;
    const [isWhole, setIsWhole] = useState(false);
    const body = useRef<HTMLDivElement>(null);
    const { blocks, groups } = useMemo(() => {
        const all = ribbonDiff(before, after);
        const shown = (changes ?? groupChanges(before, after)).map((group) => ({
            group,
            parts: [...group.changes].sort(byKind).flatMap((change) => blockOf(all, change) ?? []),
        }));
        return { blocks: all, groups: shown };
    }, [before, after, changes]);
    const changed = groups.flatMap(({ parts }) => parts.flatMap(({ rows }) => rows.filter((row) => row.isChanged)));
    const hidden = blocks.reduce((count, block) => (block.isChanged ? count : count + block.rows.length), 0);
    const ids = new Map(groups.flatMap(({ parts: [first] }, index) => (first && idOf ? [[first, idOf(index)] as const] : [])));
    const modern = blocks.filter((block) => block.isModern);

    useEffect(() => {
        if (!body.current) return;
        const observer = new ResizeObserver(([entry]) => {
            if (entry) setIsNarrow((was) => entry.contentRect.width < TWO_COLUMNS + (was ? SCROLLBARS : 0));
        });
        observer.observe(body.current);
        return () => observer.disconnect();
    }, []);
    // In a long ribbon the change would be somewhere below.
    useEffect(() => {
        if (isWhole) body.current?.querySelector(".changed")?.scrollIntoView({ block: "center" });
    }, [isWhole]);

    return (
        <div className="diff">
            <div className="diff-head">
                <span className="technical">RibbonDiffXml</span>
                <span className="pill visible">+{changed.filter((row) => row.after).length}</span>
                <span className="pill bad">−{changed.filter((row) => row.before).length}</span>
                <span className="space" />
                <div className="diff-switches">
                    <div className="segments" role="group" aria-label={m.changes.extent}>
                        {[false, true].map((whole) => (
                            <button key={String(whole)} type="button" aria-pressed={whole === isWhole} onClick={() => setIsWhole(whole)}>
                                {whole ? m.changes.fullXml : m.changes.onlyChanges}
                            </button>
                        ))}
                    </div>
                    {!isNarrow && (
                        <div className="segments" role="group" aria-label={m.changes.view}>
                            {[false, true].map((inline) => (
                                <button key={String(inline)} type="button" aria-pressed={inline === isInline} onClick={() => setWantsInline(inline)}>
                                    {inline ? m.changes.inline : m.changes.sideBySide}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>
            <div className={`diff-names label${isInline ? " inline" : ""}`}>
                <span>{isInline ? `− ${names.before}` : names.before}</span>
                <span>{isInline ? `+ ${names.after}` : names.after}</span>
            </div>
            <div className="diff-body" ref={body}>
                {isWhole ? (
                    <>
                        <Whole blocks={blocks.filter((block) => !block.isModern)} isInline={isInline} name="RibbonDiffXml" ids={ids} />
                        {modern.length > 0 && (
                            <>
                                <h2>{m.changes.modern}</h2>
                                <Whole blocks={modern} isInline={isInline} name={m.changes.modern} ids={ids} />
                            </>
                        )}
                    </>
                ) : (
                    groups.map(({ group, parts }, index) => {
                        const { title } = groupText(group, m);
                        return (
                            <section key={index} id={idOf?.(index)} tabIndex={-1} aria-label={title}>
                                <h2>{title}</h2>
                                {parts.map(({ key, part, rows }) => (
                                    <table key={key} className={isInline ? "inline" : undefined} aria-label={`${part?.kind} ${part?.id}`}>
                                        <tbody>
                                            <Rows rows={rows} isInline={isInline} />
                                        </tbody>
                                    </table>
                                ))}
                            </section>
                        );
                    })
                )}
                {!isWhole && hidden > 0 && <p className="hint hidden-lines">{m.changes.hiddenLines(hidden)}</p>}
            </div>
        </div>
    );
}
