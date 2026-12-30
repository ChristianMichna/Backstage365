/** Values of a record that belong together: a pattern with another column of the record, an address made of its name, a default name that says what it is. */
import { beforeAll, describe, expect, it } from "vitest";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { previewRun } from "../../src/core/generate";
import { loadTableDetail, type TableDetail } from "../../src/core/metadata";
import { addNode, connect, emptyScenario, parseSetting, setAlias, setCount, setField, validateScenario, type Scenario } from "../../src/core/plan";

const tables: Record<string, TableDetail> = {};

beforeAll(async () => {
    const client = createFakeDataverseClient();
    for (const table of ["account", "contact", "new_anfrage"]) tables[table] = await loadTableDetail(client, table);
});

/** One card with what a user types into its value boxes. */
function plan(table: string, count: number, typed: Record<string, string>): Scenario {
    let s = setCount(addNode(emptyScenario(), table, { x: 0, y: 0 }).scenario, "n1", count);
    for (const [name, text] of Object.entries(typed)) s = withValue(s, table, name, text);
    return s;
}

function withValue(s: Scenario, table: string, name: string, text: string): Scenario {
    const column = tables[table]?.columns.find((c) => c.logicalName === name);
    if (!column) throw new Error(`${table}.${name} missing`);
    const result = setField(s, "n1", column, parseSetting(column, text) ?? { kind: "generated" });
    if (!result.ok) throw new Error(result.error);
    return result.scenario;
}

const values = (s: Scenario, column: string, seed = 7) =>
    previewRun(s, tables, { seed, now: new Date("2026-12-28T09:00:00Z") }).records.map((r) => String(r.values[column]).replace(/^TDG-[A-Z0-9]+-/, ""));
const issues = (s: Scenario) => validateScenario(s, tables, []).map((i) => `${i.code}:${i.column ?? ""}`);

describe("a value of the same record in a pattern", () => {
    it("is filled in, without the run prefix and whatever order the columns have", () => {
        const s = plan("contact", 2, { description: "{firstname} {lastname} is number {n}", firstname: "Anna | Anna", lastname: "Meyer {n}" });
        expect(issues(s)).toEqual([]);
        expect(values(s, "description")).toEqual(["Anna Meyer 1 is number 1", "Anna Meyer 2 is number 2"]);
    });

    it("can use a column that uses another one", () => {
        const s = plan("contact", 1, { firstname: "{lastname}!", lastname: "Meyer", description: "Hello {firstname}" });
        expect(values(s, "description")).toEqual(["Hello Meyer!"]);
    });

    it("is a problem when the column does not exist, stays empty or leads back to itself", () => {
        for (const text of ["{vorname}", "{Vorname}", "{First Name}", "{E-Mail}", "{Phone (home)}"])
            expect(issues(plan("contact", 1, { description: text })), text).toEqual(["bad-reference:description"]);
        expect(issues(plan("contact", 1, { description: "{firstname}" }))).toEqual(["bad-reference:description"]);
        expect(issues(plan("contact", 1, { firstname: "{description}", description: "{firstname}" })).sort()).toEqual([
            "bad-reference:description",
            "bad-reference:firstname",
        ]);
    });

    it("leaves other braces alone", () => {
        const s = plan("contact", 1, { description: '{{firstname}} {{n}} {0} { "a": 1 }' });
        expect(issues(s)).toEqual([]);
        expect(values(s, "description")).toEqual(['{{firstname}} {{n}} {0} { "a": 1 }']);
    });
});

describe("a choice in a pattern", () => {
    it("is filled in as its label, of the record and of its parent, and so is yes or no", () => {
        let s = plan("contact", 1, { lastname: "Meyer" });
        const contact = (name: string, value: number | boolean) => {
            const column = tables.contact!.columns.find((c) => c.logicalName === name)!;
            const result = setField(s, "n1", column, { kind: "fixed", value });
            if (!result.ok) throw new Error(result.error);
            s = result.scenario;
        };
        contact("gendercode", 2);
        contact("donotemail", true);
        s = addNode(s, "new_anfrage", { x: 0, y: 0 }).scenario;
        const connected = connect(s, { from: "n2", column: "new_kundeid", to: "n1" }, tables.new_anfrage!.lookups);
        if (!connected.ok) throw new Error(connected.error);
        s = connected.scenario;
        for (const [name, value] of [
            ["new_kanal", { kind: "fixed", value: 100000002 }],
            ["new_interessen", { kind: "fixed", value: "100000000,100000002" }],
            ["new_name", { kind: "pattern", pattern: "{new_kanal}: {new_interessen}, {new_kundeid.gendercode}, {new_kundeid.donotemail}" }],
        ] as const) {
            const result = setField(
                s,
                "n2",
                tables.new_anfrage!.columns.find((c) => c.logicalName === name)!,
                value,
            );
            if (!result.ok) throw new Error(result.error);
            s = result.scenario;
        }
        expect(issues(s)).toEqual([]);
        const request = previewRun(s, tables, { seed: 7, now: new Date("2026-12-28T09:00:00Z") }).records.find((r) => r.nodeId === "n2");
        expect(String(request?.values.new_name).replace(/^TDG-[A-Z0-9]+-/, "")).toBe("E-Mail: Beratung; Schulung, Weiblich, Nicht zulassen");
    });
});

describe("a generated e-mail address", () => {
    it("is made of the name of the record, and tells records with the same name apart", () => {
        const s = plan("contact", 3, { firstname: "Änne", lastname: "Groß | Groß", emailaddress1: "" });
        expect(values(s, "emailaddress1")).toEqual(["anne.gross@example.invalid", "anne.gross2@example.invalid", "anne.gross3@example.invalid"]);
    });

    it("takes the last name even when the first name is not filled", () => {
        const [address] = values(plan("contact", 1, { lastname: "Meyer", emailaddress1: "faker(email)" }), "emailaddress1");
        expect(address).toMatch(/^[a-z-]+\.meyer@example\.invalid$/);
    });

    it("can be used in the name itself, which then has a made-up address", () => {
        for (const typed of ["", "faker(email)"]) {
            const s = plan("contact", 1, { firstname: "Anna", lastname: "Contact {emailaddress1}", emailaddress1: typed });
            expect(issues(s)).toEqual([]);
            expect(values(s, "lastname")).toEqual([`Contact ${String(values(s, "emailaddress1")[0])}`]);
            expect(values(s, "emailaddress1")[0]).toMatch(/^anna\.(?!contact)[a-z-]+@example\.invalid$/);
        }
    });
});

describe("a text that is too long for its column", () => {
    it("never cuts into the reserved domain of an address", () => {
        const name = tables.contact?.columns.find((c) => c.logicalName === "firstname");
        if (name?.type !== "text") throw new Error("contact.firstname missing");
        const s = plan("contact", 1, { firstname: "{emailaddress1}", lastname: "Meyer", emailaddress1: "" });
        const short = { ...tables, contact: { ...tables.contact, columns: tables.contact?.columns.map((c) => (c === name ? { ...name, maxLength: 18 } : c)) } };
        const [record] = previewRun(s, short as typeof tables, { seed: 7, now: new Date("2026-12-28T09:00:00Z") }).records;
        expect(record?.values.firstname).toMatch(/^[a-z]{1,2}@example\.invalid$/);
    });
});

describe("a generated name", () => {
    it("says what the record is, a company only for a column that asks for one", () => {
        expect(values(plan("new_anfrage", 2, {}), "new_name")).toEqual(["Anfrage 1", "Anfrage 2"]);
        expect(values(setAlias(plan("new_anfrage", 1, {}), "n1", "Messeanfrage"), "new_name")).toEqual(["Messeanfrage 1"]);
        expect(values(plan("account", 1, {}), "name")[0]).not.toMatch(/ 1$/);
    });

    it("is not used twice when several cards create records of a table", () => {
        const s = setCount(addNode(plan("new_anfrage", 2, {}), "new_anfrage", { x: 400, y: 0 }).scenario, "n2", 2);
        expect(values(s, "new_name")).toEqual(["Anfrage 1", "Anfrage 2", "Anfrage 3", "Anfrage 4"]);
    });
});

describe("the preview while a plan is changed", () => {
    it("keeps the values of the other columns when a column is added or set", () => {
        const before = plan("contact", 3, { emailaddress1: "", birthdate: "" });
        const after = withValue(withValue(before, "contact", "gendercode", ""), "contact", "description", "faker(sentence)");
        for (const column of ["lastname", "emailaddress1", "birthdate"]) expect(values(after, column)).toEqual(values(before, column));
    });
});
