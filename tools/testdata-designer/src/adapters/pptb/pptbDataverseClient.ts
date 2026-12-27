/**
 * DataverseClient on top of the PPTB host APIs. The host signs in and attaches the
 * token; the tool never sees it. queryData takes a URL relative to /api/data/v9.x/,
 * which is exactly what the core builds. Works in the PPTB desktop app and the PPTB
 * VS Code extension alike.
 */
import type { DataverseClient, DataverseWriter, EnvironmentInfo, RequestHeaders } from "../../core/ports";

type DataverseHost = Pick<DataverseAPI.API, "queryData">;
type ToolboxHost = { connections: Pick<ToolBoxAPI.ConnectionsAPI, "getActiveConnection"> };

export function createPptbDataverseClient(dataverse: DataverseHost, toolbox: ToolboxHost): DataverseClient {
    return {
        async getEnvironment(): Promise<EnvironmentInfo | null> {
            const connection = await toolbox.connections.getActiveConnection();
            if (!connection) return null;
            return { name: connection.name, url: connection.url, stage: connection.environment };
        },
        async getJson(relativeUrl: string): Promise<unknown> {
            return dataverse.queryData(relativeUrl);
        },
    };
}

type WriterHost = Pick<DataverseAPI.API, "create" | "update" | "delete" | "execute" | "associate"> &
    Partial<Pick<DataverseAPI.API, "createMultiple" | "updateMultiple" | "getEntityMetadata">>;

/**
 * DataverseWriter on the host's create, update, delete, associate and execute, which both PPTB hosts offer. A host that also has
 * createMultiple and updateMultiple gets the writer's createMany and updateMany; without them a run sends single requests.
 */
export function createPptbDataverseWriter(dataverse: WriterHost): DataverseWriter {
    // The host wants the type of each record named; the table's logical name is the type's name.
    const typed = (table: string, records: Array<Record<string, unknown>>) =>
        records.map((record) => ({ "@odata.type": `Microsoft.Dynamics.CRM.${table}`, ...record }));
    // Bound, because a host object may rely on `this`.
    const createMultiple = dataverse.createMultiple?.bind(dataverse);
    const updateMultiple = dataverse.updateMultiple?.bind(dataverse);
    // The host reads the new record's id from the response header, or else from `<table>id`; the header is not there when it asks for
    // the record back, and activities (email, task, …) call their id `activityid`. So the id comes from the table's own id column.
    const idColumns = new Map<string, Promise<string>>();
    const idColumnOf = (table: string) => {
        let column = idColumns.get(table);
        if (!column) {
            column = Promise.resolve(dataverse.getEntityMetadata?.(table, true, ["PrimaryIdAttribute"])).then((m) => {
                if (typeof m?.PrimaryIdAttribute !== "string" || !m.PrimaryIdAttribute) throw new Error("The host did not name the id column.");
                return m.PrimaryIdAttribute;
            });
            idColumns.set(table, column);
            // A failed lookup is tried again at the next create.
            column.catch(() => idColumns.delete(table));
        }
        return column;
    };
    return {
        async create(table, record, headers) {
            const created = await (headers ? dataverse.create(table, record, undefined, { ...headers }) : dataverse.create(table, record));
            if (created.id) return created.id;
            // The record exists now; say so, because a failed lookup must not look like a record that was never written.
            const noId = `Dataverse created the ${table}, but the host did not return its id; cleanup removes it by the run prefix.`;
            const found =
                created[
                    await idColumnOf(table).catch(() => {
                        throw new Error(noId);
                    })
                ];
            if (typeof found === "string" && found) return found;
            throw new Error(noId);
        },
        async update(table, id, record, headers) {
            await (headers ? dataverse.update(table, id, record, undefined, { ...headers }) : dataverse.update(table, id, record));
        },
        async delete(table, id, headers) {
            await (headers ? dataverse.delete(table, id, undefined, { ...headers }) : dataverse.delete(table, id));
        },
        async associate({ table, id, relationship, otherTable, otherId }) {
            // Hosts differ in what they offer (the VS Code extension has no batch either); one clear message beats an error per pair.
            if (typeof dataverse.associate !== "function") throw new Error("This host cannot link records through a many-to-many relationship.");
            await dataverse.associate(table, id, relationship, otherTable, otherId);
        },
        async execute({ name, bound, parameters }, headers) {
            const request = { operationName: name, operationType: "action", entityName: bound?.table, entityId: bound?.id, parameters } as const;
            await (headers ? dataverse.execute(request, undefined, { ...headers }) : dataverse.execute(request));
        },
        ...(createMultiple && {
            createMany: (table: string, records: Array<Record<string, unknown>>, headers?: RequestHeaders) =>
                headers ? createMultiple(table, typed(table, records), undefined, { ...headers }) : createMultiple(table, typed(table, records)),
        }),
        ...(updateMultiple && {
            updateMany: (table: string, records: Array<Record<string, unknown>>, headers?: RequestHeaders) =>
                headers ? updateMultiple(table, typed(table, records), undefined, { ...headers }) : updateMultiple(table, typed(table, records)),
        }),
    };
}

/** True when the tool runs inside a PPTB host. */
export function hasPptbHost(): boolean {
    return typeof window !== "undefined" && "dataverseAPI" in window && "toolboxAPI" in window;
}

/** Host light/dark mode; "light" outside PPTB or when the host cannot tell. */
export async function pptbThemeMode(): Promise<"light" | "dark"> {
    try {
        return hasPptbHost() ? await window.toolboxAPI.utils.getCurrentTheme() : "light";
    } catch {
        return "light";
    }
}
