/**
 * The PPTB adapter with stand-in host objects: what the tool reads from the host connection
 * and that metadata URLs reach the host unchanged.
 */
import { describe, expect, it, vi } from "vitest";
import { createPptbDataverseClient, createPptbDataverseWriter } from "../../src/adapters/pptb/pptbDataverseClient";

type Connection = Awaited<ReturnType<ToolBoxAPI.ConnectionsAPI["getActiveConnection"]>>;

function host(connection: Connection) {
    const urls: string[] = [];
    const dataverse = {
        queryData: (url: string) => {
            urls.push(url);
            return Promise.resolve({ value: [] });
        },
    } as unknown as Pick<DataverseAPI.API, "queryData">;
    const toolbox = { connections: { getActiveConnection: () => Promise.resolve(connection) } };
    return { client: createPptbDataverseClient(dataverse, toolbox), urls };
}

describe("PPTB Dataverse client", () => {
    it("names the active connection with its stage", async () => {
        const { client } = host({ id: "1", name: "Contoso DEV", url: "https://contoso.crm4.dynamics.com", environment: "Dev" });
        expect(await client.getEnvironment()).toEqual({ name: "Contoso DEV", url: "https://contoso.crm4.dynamics.com", stage: "Dev" });
    });

    it("reports no environment when the host has no active connection", async () => {
        const { client } = host(null);
        expect(await client.getEnvironment()).toBeNull();
    });

    it("passes metadata URLs to the host unchanged", async () => {
        const { client, urls } = host(null);
        await client.getJson("EntityDefinitions?$select=LogicalName");
        expect(urls).toEqual(["EntityDefinitions?$select=LogicalName"]);
    });

    it("says clearly that a host without association support cannot link records", async () => {
        const noop = () => Promise.resolve({ id: "x" });
        const writer = createPptbDataverseWriter({ create: noop, update: () => Promise.resolve(), execute: () => Promise.resolve({}) } as never);
        await expect(
            writer.associate({ table: "team", id: "t", relationship: "teammembership_association", otherTable: "systemuser", otherId: "u" }),
        ).rejects.toThrow("This host cannot link records");
    });

    it("creates, updates, associates and runs actions through the host and returns the id the host reports", async () => {
        const calls: unknown[][] = [];
        const writer = createPptbDataverseWriter({
            create: (...args: unknown[]) => {
                calls.push(["create", ...args]);
                return Promise.resolve({ id: "c0ffee00-0000-0000-0000-000000000001" });
            },
            update: (...args: unknown[]) => {
                calls.push(["update", ...args]);
                return Promise.resolve();
            },
            execute: (...args: unknown[]) => {
                calls.push(["execute", ...args]);
                return Promise.resolve({});
            },
            associate: (...args: unknown[]) => {
                calls.push(["associate", ...args]);
                return Promise.resolve();
            },
            delete: (...args: unknown[]) => {
                calls.push(["delete", ...args]);
                return Promise.resolve();
            },
        });
        const id = await writer.create("account", { name: "TDG-ABCDE-Firma" });
        await writer.update("account", id, { statecode: 1, statuscode: 2 });
        await writer.associate({ table: "systemuser", id, relationship: "systemuserroles_association", otherTable: "role", otherId: "r0" });
        await writer.execute({ name: "QualifyLead", bound: { table: "lead", id }, parameters: { CreateAccount: false } });
        await writer.delete("account", id);
        expect(calls).toEqual([
            ["create", "account", { name: "TDG-ABCDE-Firma" }],
            ["update", "account", "c0ffee00-0000-0000-0000-000000000001", { statecode: 1, statuscode: 2 }],
            ["associate", "systemuser", "c0ffee00-0000-0000-0000-000000000001", "systemuserroles_association", "role", "r0"],
            [
                "execute",
                {
                    operationName: "QualifyLead",
                    operationType: "action",
                    entityName: "lead",
                    entityId: "c0ffee00-0000-0000-0000-000000000001",
                    parameters: { CreateAccount: false },
                },
            ],
            ["delete", "account", "c0ffee00-0000-0000-0000-000000000001"],
        ]);
    });

    describe("the id of a created record", () => {
        const guid = "c0ffee00-0000-0000-0000-0000000000a1";
        const base = {
            update: () => Promise.resolve(),
            delete: () => Promise.resolve(),
            execute: () => Promise.resolve({}),
            associate: () => Promise.resolve(),
        };
        type Host = Parameters<typeof createPptbDataverseWriter>[0];

        // The host answers a create with the record itself and reads the id from `<table>id`, which an activity (activityid) does not have.
        it("takes the id from the table's primary id column when the host reports none, asking the metadata once per table", async () => {
            const getEntityMetadata = vi.fn(() => Promise.resolve({ PrimaryIdAttribute: "activityid" }));
            const writer = createPptbDataverseWriter({
                ...base,
                create: () => Promise.resolve({ id: "", activityid: guid, subject: "TDG-ABCDE-Mail" }),
                getEntityMetadata,
            } as unknown as Host);
            expect(await writer.create("email", { subject: "TDG-ABCDE-Mail" })).toBe(guid);
            expect(await writer.create("email", { subject: "TDG-ABCDE-Mail 2" })).toBe(guid);
            expect(getEntityMetadata).toHaveBeenCalledTimes(1);
            expect(getEntityMetadata).toHaveBeenCalledWith("email", true, ["PrimaryIdAttribute"]);
        });

        it("does not ask the metadata when the host reports the id", async () => {
            const getEntityMetadata = vi.fn(() => Promise.resolve({ PrimaryIdAttribute: "contactid" }));
            const writer = createPptbDataverseWriter({ ...base, create: () => Promise.resolve({ id: guid }), getEntityMetadata } as unknown as Host);
            expect(await writer.create("contact", { lastname: "x" })).toBe(guid);
            expect(getEntityMetadata).not.toHaveBeenCalled();
        });

        it("rejects, saying the record exists, when the id cannot be found", async () => {
            const writer = createPptbDataverseWriter({
                ...base,
                create: () => Promise.resolve({ id: "" }),
                getEntityMetadata: () => Promise.resolve({ PrimaryIdAttribute: "activityid" }),
            } as unknown as Host);
            await expect(writer.create("email", { subject: "x" })).rejects.toThrow(/created the email.*cleanup removes it/);
        });

        it("rejects the same way when the host cannot read the metadata, and asks again at the next create", async () => {
            const getEntityMetadata = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ PrimaryIdAttribute: "activityid" });
            const writer = createPptbDataverseWriter({
                ...base,
                create: () => Promise.resolve({ id: "", activityid: guid }),
                getEntityMetadata,
            });
            await expect(writer.create("email", {})).rejects.toThrow(/created the email.*cleanup removes it/);
            expect(await writer.create("email", {})).toBe(guid);
        });

        it("rejects the same way on a host without metadata access", async () => {
            const writer = createPptbDataverseWriter({ ...base, create: () => Promise.resolve({ id: "" }) });
            await expect(writer.create("email", {})).rejects.toThrow(/created the email.*cleanup removes it/);
        });
    });

    describe("many records at once", () => {
        const single = {
            create: () => Promise.resolve({ id: "x" }),
            update: () => Promise.resolve(),
            delete: () => Promise.resolve(),
            execute: () => Promise.resolve({}),
            associate: () => Promise.resolve(),
        };

        it("offers createMany and updateMany when the host has createMultiple and updateMultiple, and names the record type", async () => {
            const calls: unknown[][] = [];
            const writer = createPptbDataverseWriter({
                ...single,
                createMultiple: (...args: unknown[]) => {
                    calls.push(["createMultiple", ...args]);
                    return Promise.resolve(["id-1", "id-2"]);
                },
                updateMultiple: (...args: unknown[]) => {
                    calls.push(["updateMultiple", ...args]);
                    return Promise.resolve();
                },
            });
            expect(await writer.createMany?.("contact", [{ lastname: "A" }, { lastname: "B" }])).toEqual(["id-1", "id-2"]);
            await writer.updateMany?.("contact", [{ contactid: "id-1", statecode: 1 }]);
            expect(calls).toEqual([
                [
                    "createMultiple",
                    "contact",
                    [
                        { "@odata.type": "Microsoft.Dynamics.CRM.contact", lastname: "A" },
                        { "@odata.type": "Microsoft.Dynamics.CRM.contact", lastname: "B" },
                    ],
                ],
                ["updateMultiple", "contact", [{ "@odata.type": "Microsoft.Dynamics.CRM.contact", contactid: "id-1", statecode: 1 }]],
            ]);
        });

        it("offers neither on a host without them, such as the VS Code extension", () => {
            const writer = createPptbDataverseWriter(single);
            expect(writer.createMany).toBeUndefined();
            expect(writer.updateMany).toBeUndefined();
        });

        it("hands the extra headers of a run to createMultiple and updateMultiple", async () => {
            const calls: unknown[][] = [];
            const writer = createPptbDataverseWriter({
                ...single,
                createMultiple: (...args: unknown[]) => {
                    calls.push(args);
                    return Promise.resolve(["id-1"]);
                },
                updateMultiple: (...args: unknown[]) => {
                    calls.push(args);
                    return Promise.resolve();
                },
            });
            const headers = { "MSCRM.BypassCustomPluginExecution": "true" };
            await writer.createMany?.("contact", [{ lastname: "A" }], headers);
            await writer.updateMany?.("contact", [{ contactid: "id-1" }], headers);
            const type = "Microsoft.Dynamics.CRM.contact";
            // After the records comes the connection target (left out), then the headers.
            expect(calls).toEqual([
                ["contact", [{ "@odata.type": type, lastname: "A" }], undefined, headers],
                ["contact", [{ "@odata.type": type, contactid: "id-1" }], undefined, headers],
            ]);
        });
    });

    it("hands the extra headers of a run to the host with the create, update and action requests", async () => {
        const calls: unknown[][] = [];
        const record =
            (name: string) =>
            (...args: unknown[]) => {
                calls.push([name, ...args]);
                return Promise.resolve({ id: "i0" });
            };
        const writer = createPptbDataverseWriter({
            create: record("create"),
            update: record("update"),
            execute: record("execute"),
            associate: record("associate"),
        } as never);
        const headers = { "MSCRM.BypassCustomPluginExecution": "true" };
        await writer.create("account", { name: "x" }, headers);
        await writer.update("account", "i0", { name: "y" }, headers);
        await writer.execute({ name: "WinOpportunity", parameters: {} }, headers);
        expect(calls.map(([name, ...args]) => [name, args.at(-1)])).toEqual([
            ["create", headers],
            ["update", headers],
            ["execute", headers],
        ]);
    });
});
