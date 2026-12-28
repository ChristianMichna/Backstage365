/** Two states of a ribbon line by line, both written the same way, so only real changes stand out. */
import { elementsOf, writeXml, type XmlElement, type XmlNode } from "../xml/xml";
import { ofModern, ofRibbon } from "./modernParts";
import { partOf, type OwnRibbon, type RibbonPart } from "./ownRibbon";
import { sameMeaning, type PartName, type RibbonChange } from "./ribbonChanges";
import { CONTAINERS, ribbonXml } from "./solutionFile";

export interface DiffLine {
    /** The line in the whole ribbon. */
    number: number;
    text: string;
}
export interface DiffRow {
    /** Null for a line that is new. */
    before: DiffLine | null;
    /** Null for a line that is gone. */
    after: DiffLine | null;
    isChanged: boolean;
}
/** The lines of one part, or of one of the tags around the parts. */
export interface DiffBlock {
    /** The same in every state of the ribbon. */
    key: string;
    /** Null for a tag around the parts. */
    part: PartName | null;
    /** A modern command stands in no file of the ribbon. */
    isModern: boolean;
    /** What stands before each line in the whole ribbon. */
    indent: string;
    isChanged: boolean;
    rows: DiffRow[];
}

const keyOf = ({ kind, id }: PartName) => `${kind}|${id}`;

const openingTag = (element: XmlElement) => writeXml({ ...element, children: [] }).replace(/ \/>$/, ">");

/** One element per line, indented by its depth. Blank text between elements means nothing and is left out. */
function linesOf(node: XmlNode, indent = ""): string[] {
    if (node.kind !== "element") {
        const lines = writeXml(node).split("\n");
        return lines.filter((line) => line.trim()).map((line) => indent + line.trim());
    }
    const inside = node.children.flatMap((child) => linesOf(child, `${indent}  `));
    return inside.length ? [indent + openingTag(node), ...inside, `${indent}</${node.name}>`] : [indent + writeXml({ ...node, children: [] })];
}

/** A part of a ribbon, or one of the tags around the parts. */
interface Piece extends Pick<DiffBlock, "key" | "part" | "isModern" | "indent"> {
    xml: XmlElement | null;
    lines: DiffLine[];
}

/** Everything a ribbon holds, in the order of its file. The modern commands come behind it, with numbers of their own. */
function piecesOf(ribbon: OwnRibbon): Piece[] {
    const pieces: Piece[] = [];
    let next = 1;
    const add = (piece: Omit<Piece, "lines">, lines: string[]) => pieces.push({ ...piece, lines: lines.map((text) => ({ number: next++, text })) });
    const addPart = ({ id, xml }: RibbonPart, isModern: boolean, indent = "") =>
        add({ key: keyOf({ kind: xml.name, id }), part: { kind: xml.name, id }, isModern, indent, xml }, linesOf(xml));
    const addTag = (text: string, indent: string) => add({ key: text, part: null, isModern: false, indent, xml: null }, [text]);
    const walk = (element: XmlElement, indent = "") => {
        if (!CONTAINERS.has(element.name)) return void addPart(partOf(element), false, indent);
        addTag(openingTag(element), indent);
        for (const child of elementsOf(element)) walk(child, `${indent}  `);
        addTag(`</${element.name}>`, indent);
    };
    walk(ribbonXml(ribbon));
    next = 1;
    for (const part of ofModern(ribbon).parts) addPart(part, true);
    return pieces;
}

/** By key. A broken ribbon may hold a part twice. The last one counts, as everywhere, so it is the one that keeps its plain key. */
function byKey(pieces: Piece[]): Map<string, Piece> {
    const all = new Map<string, Piece>();
    const later = new Map<string, number>();
    for (const piece of [...pieces].reverse()) {
        const count = later.get(piece.key) ?? 0;
        later.set(piece.key, count + 1);
        all.set(count ? `${piece.key}|${count}` : piece.key, piece);
    }
    return new Map([...all].reverse());
}

/** The whole ribbon as text, written the same way as in a diff. */
export const ribbonText = (ribbon: OwnRibbon) =>
    piecesOf(ofRibbon(ribbon))
        .flatMap(({ indent, lines }) => lines.map(({ text }) => `${indent}${text}\n`))
        .join("");

/** The lines both have in common, as pairs of indexes: a longest common subsequence. */
function commonLines(before: string[], after: string[]): Array<[number, number]> {
    const lengths = Array.from({ length: before.length + 1 }, () => new Uint32Array(after.length + 1));
    const lengthAt = (row: number, column: number) => lengths[row]?.[column] ?? 0;
    for (let row = before.length - 1; row >= 0; row--)
        for (let column = after.length - 1; column >= 0; column--) {
            const longest = before[row] === after[column] ? lengthAt(row + 1, column + 1) + 1 : Math.max(lengthAt(row + 1, column), lengthAt(row, column + 1));
            lengths[row]?.fill(longest, column, column + 1);
        }
    const pairs: Array<[number, number]> = [];
    for (let row = 0, column = 0; row < before.length && column < after.length;)
        if (before[row] === after[column]) pairs.push([row++, column++]);
        else if (lengthAt(row + 1, column) >= lengthAt(row, column + 1)) row++;
        else column++;
    return pairs;
}

function rowsOf(before: DiffLine[], after: DiffLine[]): DiffRow[] {
    const pairs = commonLines(
        before.map(({ text }) => text),
        after.map(({ text }) => text),
    );
    const rows: DiffRow[] = [];
    let [row, column] = [0, 0];
    // A changed line stands beside the one that took its place.
    for (const [nextRow, nextColumn] of [...pairs, [before.length, after.length] as const]) {
        const height = Math.max(nextRow - row, nextColumn - column);
        for (let index = 0; index < height; index++)
            rows.push({
                before: row + index < nextRow ? (before[row + index] ?? null) : null,
                after: column + index < nextColumn ? (after[column + index] ?? null) : null,
                isChanged: true,
            });
        const [left, right] = [before[nextRow], after[nextColumn]];
        if (left && right) rows.push({ before: left, after: right, isChanged: false });
        [row, column] = [nextRow + 1, nextColumn + 1];
    }
    return rows;
}

/**
 * Both states as a whole, in the order of the second one. A part that only stands somewhere else is not changed, because the order of the parts
 * means nothing.
 */
export function ribbonDiff(before: OwnRibbon, after: OwnRibbon): DiffBlock[] {
    const [old, current] = [byKey(piecesOf(before)), byKey(piecesOf(after))];
    const keys = [...current.keys()];
    let previous = "";
    for (const key of old.keys()) {
        // What is gone stands behind what was before it.
        if (!current.has(key)) keys.splice(keys.indexOf(previous) + 1, 0, key);
        previous = key;
    }
    return keys.flatMap((key) => {
        const [was, is] = [old.get(key), current.get(key)];
        const piece = is ?? was;
        if (!piece) return [];
        const { part, isModern, indent } = piece;
        const isChanged = !was || !is || (was.xml !== null && is.xml !== null && !sameMeaning(was.xml, is.xml));
        const rows = rowsOf(was?.lines ?? [], is?.lines ?? []);
        return [{ key, part, isModern, indent, isChanged, rows: isChanged ? rows : rows.map((row) => ({ ...row, isChanged: false })) }];
    });
}

/** The block that shows a change. */
export function blockOf(blocks: DiffBlock[], { part }: RibbonChange): DiffBlock {
    const block = blocks.find(({ key }) => key === keyOf(part));
    if (!block) throw new Error(`The comparison does not show ${keyOf(part)}.`);
    return block;
}
