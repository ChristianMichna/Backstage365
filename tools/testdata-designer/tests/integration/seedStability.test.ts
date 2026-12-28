/**
 * Plans that use only fixed values, patterns and generated columns get the same values for the same seed as
 * in the version that pinned them, so a saved collection previews and runs as it always did. Pinned anew when every
 * column got a seed of its own.
 */
import { beforeAll, expect, it } from "vitest";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { previewRun } from "../../src/core/generate";
import { loadTableDetail, type TableDetail } from "../../src/core/metadata";
import { addNode, connect, emptyScenario, setCount, setField, type CommandResult, type Scenario } from "../../src/core/plan";

const tables: Record<string, TableDetail> = {};

beforeAll(async () => {
    const client = createFakeDataverseClient();
    for (const table of ["contact", "new_anfrage"]) tables[table] = await loadTableDetail(client, table);
});

const column = (table: string, name: string) => {
    const found = tables[table]?.columns.find((c) => c.logicalName === name);
    if (!found) throw new Error(`${table}.${name} missing`);
    return found;
};

const ok = (result: CommandResult): Scenario => {
    if (!result.ok) throw new Error(result.error);
    return result.scenario;
};

it("keeps the values of a plan without the newer settings for the same seed", () => {
    let s = setCount(addNode(emptyScenario(), "contact", { x: 0, y: 0 }).scenario, "n1", 2);
    s = ok(setField(s, "n1", column("contact", "firstname"), { kind: "generated" }));
    s = ok(setField(s, "n1", column("contact", "lastname"), { kind: "pattern", pattern: "Meier {n}" }));
    s = ok(setField(s, "n1", column("contact", "emailaddress1"), { kind: "generated" }));
    s = setCount(addNode(s, "new_anfrage", { x: 300, y: 0 }).scenario, "n2", 2);
    s = ok(connect(s, { from: "n2", column: "new_kundeid", to: "n1" }, tables.new_anfrage?.lookups ?? []));
    for (const name of ["new_wahrscheinlichkeit", "new_volumen", "new_eingang", "new_beschreibung"]) {
        s = ok(setField(s, "n2", column("new_anfrage", name), { kind: "generated" }));
    }
    s = ok(setField(s, "n2", column("new_anfrage", "new_kanal"), { kind: "fixed", value: 100000003 }));
    expect(previewRun(s, tables, { seed: 42, now: new Date("2026-12-16T09:00:00Z") }).records).toEqual(PINNED);
});

const PINNED = [
    {
        nodeId: "n1",
        number: 1,
        values: {
            emailaddress1: "louis.meier-1@example.invalid",
            firstname: "Louis",
            lastname: "TDG-DXY32-Meier 1",
        },
        links: {},
    },
    {
        nodeId: "n1",
        number: 2,
        values: {
            emailaddress1: "riana.meier-2@example.invalid",
            firstname: "Riana",
            lastname: "TDG-DXY32-Meier 2",
        },
        links: {},
    },
    {
        nodeId: "n2",
        number: 1,
        values: {
            new_name: "TDG-DXY32-Anfrage 1",
            new_beschreibung: "In aliquam corrupti odit aspernatur adipisci eius animi excepturi quas. Quaerat similique laudantium est quo.",
            new_eingang: "2027-01-09",
            new_kanal: 100000003,
            new_volumen: 25.48,
            new_wahrscheinlichkeit: 25.55,
        },
        links: {
            new_kundeid: {
                nodeId: "n1",
                number: 1,
            },
        },
    },
    {
        nodeId: "n2",
        number: 2,
        values: {
            new_name: "TDG-DXY32-Anfrage 2",
            new_beschreibung: "Odit aliquid repudiandae animi suscipit adipisci maiores. Assumenda quisquam sint assumenda numquam vero.",
            new_eingang: "2026-11-22",
            new_kanal: 100000003,
            new_volumen: 684.16,
            new_wahrscheinlichkeit: 82.65,
        },
        links: {
            new_kundeid: {
                nodeId: "n1",
                number: 1,
            },
        },
    },
    {
        nodeId: "n2",
        number: 3,
        values: {
            new_name: "TDG-DXY32-Anfrage 3",
            new_beschreibung:
                "Laboriosam veritatis quidem placeat deserunt error illo est non corporis. Natus deserunt porro ad nemo nulla tempore beatae ad nemo.",
            new_eingang: "2026-12-25",
            new_kanal: 100000003,
            new_volumen: 218.22,
            new_wahrscheinlichkeit: 30.02,
        },
        links: {
            new_kundeid: {
                nodeId: "n1",
                number: 2,
            },
        },
    },
    {
        nodeId: "n2",
        number: 4,
        values: {
            new_name: "TDG-DXY32-Anfrage 4",
            new_beschreibung: "Dicta quia sit molestiae. Delectus quae sunt.",
            new_eingang: "2026-12-13",
            new_kanal: 100000003,
            new_volumen: 694.65,
            new_wahrscheinlichkeit: 76.79,
        },
        links: {
            new_kundeid: {
                nodeId: "n1",
                number: 2,
            },
        },
    },
];
