/** Rows copied from a spreadsheet become values of single records: which cell goes where, how texts are read, and what is said about the rest. */
import { beforeAll, describe, expect, it } from "vitest";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { loadTableDetail, type TableDetail } from "../../src/core/metadata";
import { addNode, connect, emptyScenario, firstFreeRecord, pasteRecords, setCount, STATUS_COLUMN, type Scenario } from "../../src/core/plan";

const tables: Record<string, TableDetail> = {};

beforeAll(async () => {
    const client = createFakeDataverseClient();
    for (const table of ["account", "contact", "new_anfrage", "salesorder", "task"]) tables[table] = await loadTableDetail(client, table);
});

const detailOf = (table: string) => tables[table] as TableDetail;

const plan = (table: string, count: number): Scenario => setCount(addNode(emptyScenario(), table, { x: 0, y: 0 }).scenario, "n1", count);

function paste(scenario: Scenario, text: string, place = { record: 1, columns: ["new_name", "new_volumen", "new_kanal", STATUS_COLUMN] }) {
    const table = scenario.nodes[0]?.table ?? "";
    const result = pasteRecords(scenario, "n1", detailOf(table), text, place);
    if (!result) throw new Error("refused");
    return { ...result, node: result.scenario.nodes[0] };
}

/** The value one cell gets in a column; "unread" when the text is not taken. */
function cell(table: string, column: string, text: string) {
    const { node, unread } = paste(plan(table, 1), text, { record: 1, columns: [column] });
    return unread.length > 0 ? "unread" : node?.records?.[1]?.fields?.[column];
}

describe("pasting rows", () => {
    it("goes to the columns named in the first row, whatever their order, and puts new ones on the card", () => {
        const { node, records, columns } = paste(plan("new_anfrage", 2), "Volumen\tnew_name\tKanal\r\n1500\tHalle 4\tMesse\r\n99,5\tHalle 5\tTelefon\r\n");
        expect(node?.records).toEqual({
            1: { fields: { new_volumen: 1500, new_name: "Halle 4", new_kanal: 100000003 } },
            2: { fields: { new_volumen: 99.5, new_name: "Halle 5", new_kanal: 100000001 } },
        });
        expect(node?.fields).toHaveProperty("new_volumen");
        expect({ records, columns }).toEqual({ records: [1, 2], columns: ["new_volumen", "new_name", "new_kanal"] });
    });

    it("fills the cells to the right and down from its place when the first row names no columns", () => {
        const { node } = paste(plan("new_anfrage", 3), "10\tMesse\n20\tTelefon", { record: 2, columns: ["new_volumen", "new_kanal"] });
        expect(node?.records).toEqual({
            2: { fields: { new_volumen: 10, new_kanal: 100000003 } },
            3: { fields: { new_volumen: 20, new_kanal: 100000001 } },
        });
    });

    it("takes a choice that is also the name of a column for a value", () => {
        // The contact has a column "E-Mail"; here the first cell is a channel.
        const detail = detailOf("new_anfrage");
        const mail = {
            ...detail,
            columns: [...detail.columns, { ...detailOf("contact").columns.find((c) => c.logicalName === "emailaddress1") }],
        } as TableDetail;
        const result = pasteRecords(plan("new_anfrage", 2), "n1", mail, "E-Mail\nMesse", { record: 1, columns: ["new_kanal"] });
        expect(result?.scenario.nodes[0]?.records).toEqual({ 1: { fields: { new_kanal: 100000002 } }, 2: { fields: { new_kanal: 100000003 } } });
    });

    it("says so when the first row names a column and is a record all the same", () => {
        const text = "Nr\tDatum\tVolumen\n7\tmorgen\t20";
        expect(paste(plan("new_anfrage", 2), text)).toMatchObject({ notNames: ["Volumen"], unknown: [] });
        expect(paste(plan("new_anfrage", 2), "Name\tVolumen\tNr\nA\t20\t7")).toMatchObject({ notNames: [], unknown: ["Nr"] });
    });

    it("leaves a record as the card has it where a cell is empty", () => {
        const { node } = paste(plan("new_anfrage", 2), "Volumen\tKanal\n1500\t\n\tMesse");
        expect(node?.records).toEqual({ 1: { fields: { new_volumen: 1500 } }, 2: { fields: { new_kanal: 100000003 } } });
    });

    it("keeps tabs, line breaks and quotes inside a cell that Excel put in quotes", () => {
        const { node } = paste(plan("new_anfrage", 2), 'Beschreibung\tVolumen\n"Zeile 1\nsagt ""Ja""\tund"\t5\n12" Rohr\t6');
        expect(node?.records?.[1]?.fields).toEqual({ new_beschreibung: 'Zeile 1\nsagt "Ja"\tund', new_volumen: 5 });
        expect(node?.records?.[2]?.fields).toEqual({ new_beschreibung: '12" Rohr', new_volumen: 6 });
    });

    it("raises the count of a card to hold all rows, and never lowers it", () => {
        expect(paste(plan("new_anfrage", 1), "Volumen\n1\n2\n3").node?.count).toBe(3);
        expect(paste(plan("new_anfrage", 5), "Volumen\n1\n2\n3").node?.count).toBe(5);
    });

    it("leaves the card as it is when nothing fits", () => {
        const s = plan("new_anfrage", 1);
        const { scenario, records, left } = paste(s, "viel\nmehr\nnichts", { record: 1, columns: ["new_volumen"] });
        expect(scenario).toBe(s);
        expect({ records, left }).toEqual({ records: [], left: 0 });
    });

    it("leaves out rows beyond the records of a card whose number hangs on another card, and says how many", () => {
        let s = addNode(plan("new_anfrage", 1), "contact", { x: 0, y: 0 }).scenario;
        const linked = connect(s, { from: "n1", column: "new_kundeid", to: "n2" }, detailOf("new_anfrage").lookups);
        if (!linked.ok) throw new Error(linked.error);
        s = setCount(linked.scenario, "n2", 2);
        const { node, left, records } = paste(s, "Volumen\n1\n2\n3");
        expect({ count: node?.count, left, records }).toEqual({ count: 1, left: 1, records: [1, 2] });
        // Not more than there are.
        expect(paste(s, "1\n2", { record: 10, columns: ["new_volumen"] }).left).toBe(2);
    });

    it("says which records lose a value of their own", () => {
        const { scenario } = paste(plan("new_anfrage", 4), "Volumen\tStatus\n1500\t\n20\t\n\tAbgelehnt");
        expect(paste(scenario, "Volumen\tStatus\n9\t\n20\t\n9\t\n9\tOffen").replaced).toEqual([1]);
        expect(paste(scenario, "Volumen\tStatus\n\t\n\t\n\tOffen").replaced).toEqual([3]);
    });

    it("finds the first record behind all that have values of their own, and begins again where a card cannot have more", () => {
        const first = (s: Scenario) => firstFreeRecord(s, "n1");
        expect(first(plan("new_anfrage", 3))).toBe(1);
        expect(first(paste(plan("new_anfrage", 6), "Volumen\n1500\n\n\n12000").scenario)).toBe(5);
        const full = paste(plan("new_anfrage", 2), "Volumen\n1\n2").scenario;
        expect(first(full)).toBe(3);
        expect(first({ ...full, scale: 2 })).toBe(3);
        expect(first({ ...paste(full, "Volumen\n1\n2\n3\n4").scenario, scale: 1 })).toBe(5);
        expect(first({ ...full, scale: 2, nodes: full.nodes.map((n) => ({ ...n, count: 1 })) })).toBe(1);
        // Own values of records the card does not create for now count for nothing.
        expect(first(setCount(full, "n1", 1))).toBe(2);
    });

    it("says which columns it does not know and which cells it cannot read, and takes the rest", () => {
        const { node, unknown, unread } = paste(plan("new_anfrage", 2), "Name\tVolumen\tFarbe\nHalle 4\tviel\trot\nHalle 5\t20\tblau");
        expect(unknown).toEqual(["Farbe"]);
        expect(unread).toEqual([{ record: 1, column: "new_volumen", text: "viel" }]);
        expect(node?.records).toEqual({ 1: { fields: { new_name: "Halle 4" } }, 2: { fields: { new_name: "Halle 5", new_volumen: 20 } } });
    });

    it("changes nothing on a card for existing records", () => {
        const s = plan("new_anfrage", 1);
        const existing = { ...s, nodes: s.nodes.map((n) => ({ ...n, existing: { column: "new_name", value: "A" } })) } as Scenario;
        expect(pasteRecords(existing, "n1", detailOf("new_anfrage"), "Volumen\n1", { record: 1, columns: [] })).toBeNull();
    });
});

describe("the status in pasted rows", () => {
    it("is found by its reason, by the status, or by both", () => {
        const { node } = paste(plan("salesorder", 4), "Status\nErfüllt: Teilweise\nVollständig\nStorniert\nErfüllt", { record: 1, columns: [] });
        expect(Object.values(node?.records ?? {}).map((r) => r.status?.reason)).toEqual([100002, 100001, 4, 100001]);
    });

    it("follows the reason when both columns are there, in any order", () => {
        for (const text of ["statuscode\tstatecode\nTeilweise\tErfüllt", "statecode\tstatuscode\nErfüllt\tTeilweise"])
            expect(paste(plan("salesorder", 1), text).node?.records, text).toEqual({ 1: { status: { state: 3, reason: 100002 } } });
    });
});

describe("the text of a cell", () => {
    it.each([
        ["1500", 1500],
        ["-3", -3],
        ["1500,5", 1500.5],
        ["1,500.00", 1500],
        ["1.500,00 €", 1500],
        ["$ 1,234,567", 1234567],
        ["1 500,25", 1500.25],
        // 1500 in one language and 1.5 in the other.
        ["1.500", "unread"],
        ["1,500", "unread"],
        ["12a", "unread"],
    ])("is the number: %s", (text, value) => {
        expect(cell("new_anfrage", "new_volumen", text)).toBe(value);
    });

    it("is a number with thousands where only whole ones are allowed", () => {
        expect(cell("account", "numberofemployees", "1.500")).toBe(1500);
    });

    it.each([
        ["2026-12-31", "2026-12-31"],
        ["31.12.2026", "2026-12-31"],
        ["1.2.2026 00:00", "2026-02-01"],
        ["12/31/2026", "2026-12-31"],
        ["31/12/2026", "2026-12-31"],
        // Two days, depending on the country.
        ["03/04/2026", "unread"],
        ["31.02.2026", "unread"],
        ["morgen", "unread"],
    ])("is the day: %s", (text, value) => {
        expect(cell("contact", "birthdate", text)).toBe(value);
    });

    it.each([
        ["31.12.2026 14:30", "2026-12-31T14:30"],
        ["12/31/2026 2:30 PM", "2026-12-31T14:30"],
        ["12/31/2026 12:05:00 AM", "2026-12-31T00:05"],
        ["12/31/2026 13:30 AM", "unread"],
        ["2026-12-31T08:05:00", "2026-12-31T08:05"],
        ["31.12.2026", "2026-12-31T12:00"],
    ])("is the time: %s", (text, value) => {
        expect(cell("task", "scheduledend", text)).toBe(value);
    });

    it.each([
        ["Ja", true],
        ["FALSCH", false],
        ["x", true],
        ["vielleicht", "unread"],
    ])("is yes or no: %s", (text, value) => {
        expect(cell("contact", "donotemail", text)).toBe(value);
    });

    it("is one or several choices by label or number", () => {
        expect(cell("new_anfrage", "new_kanal", "telefon")).toBe(100000001);
        expect(cell("new_anfrage", "new_kanal", "100000001")).toBe(100000001);
        expect(cell("new_anfrage", "new_kanal", "Brief")).toBe("unread");
        expect(cell("new_anfrage", "new_interessen", "Wartung; Schulung")).toBe("100000001,100000002");
        expect(cell("new_anfrage", "new_interessen", "Wartung; Tanz")).toBe("unread");
    });

    it("is no choice when two options have the label", () => {
        const detail = detailOf("new_anfrage");
        const twice = {
            ...detail,
            columns: detail.columns.map((c) =>
                c.type === "choice" && c.logicalName === "new_kanal" ? { ...c, options: [...c.options, { value: 7, label: "Telefon" }] } : c,
            ),
        };
        const read = (text: string) => pasteRecords(plan("new_anfrage", 1), "n1", twice, text, { record: 1, columns: ["new_kanal"] });
        expect(read("Telefon")?.unread).toHaveLength(1);
        expect(read("7")?.scenario.nodes[0]?.records).toEqual({ 1: { fields: { new_kanal: 7 } } });
    });

    it("is a text as it stands, with none of the forms of the value box", () => {
        expect(cell("contact", "description", "faker(x) | {n}")).toBe("faker(x) | {n}");
    });
});
