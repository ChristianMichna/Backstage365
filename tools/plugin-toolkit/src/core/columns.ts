/** The columns of a table that a change can set. */
import type { DateBehavior, Field } from "./customApis";
import type { InputType } from "./helper";
import type { DataverseClient } from "./ports";
import { collectionUrl, getRows, textLiteral } from "./webApi";

/** By the types of the metadata. What is missing here cannot be entered, such as files and choices with several values. */
const TYPES: Record<string, InputType> = {
    Boolean: "Boolean",
    Customer: "EntityReference",
    DateTime: "DateTime",
    Decimal: "Decimal",
    Double: "Float",
    Integer: "Integer",
    Lookup: "EntityReference",
    Memo: "String",
    Money: "Money",
    Owner: "EntityReference",
    Picklist: "Picklist",
    State: "Picklist",
    Status: "Picklist",
    String: "String",
    Uniqueidentifier: "Guid",
};

interface ColumnRow {
    LogicalName: string;
    AttributeType: string;
    IsValidForCreate: boolean;
    IsValidForUpdate: boolean;
    DisplayName: { UserLocalizedLabel: { Label: string } | null } | null;
}

const attributesOf = (table: string) => `EntityDefinitions(LogicalName=${textLiteral(table)})/Attributes`;

const getColumns = (client: DataverseClient, table: string) =>
    getRows<ColumnRow>(
        client,
        collectionUrl(attributesOf(table), { select: ["LogicalName", "AttributeType", "DisplayName", "IsValidForCreate", "IsValidForUpdate"] }),
    );

const labelOf = ({ LogicalName, DisplayName }: ColumnRow) => DisplayName?.UserLocalizedLabel?.Label ?? LogicalName;

/** After these Dataverse keeps the name of the value a second time, such as `owneridname`. */
const NAMED = new Set(["Boolean", "Customer", "Lookup", "Owner", "Picklist", "State", "Status", "Virtual"]);

/** Every column an image can hold, those nobody can set as well. */
export async function loadImageColumns(client: DataverseClient, table: string): Promise<Array<{ name: string; label: string }>> {
    const rows = await getColumns(client, table);
    const types = new Map(rows.map(({ LogicalName, AttributeType }) => [LogicalName, AttributeType]));
    const repeats = (name: string) => NAMED.has(types.get(name.replace(/(?:yomi)?name$/, "")) ?? "") && /name$/.test(name);
    return rows
        .filter(({ LogicalName, AttributeType }) => AttributeType !== "EntityName" && !repeats(LogicalName))
        .map((row) => ({ name: row.LogicalName, label: labelOf(row) }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

/** @param isNew Whether the change makes a new record. It can set others than a later one. */
export async function loadColumns(client: DataverseClient, table: string, isNew: boolean): Promise<Field[]> {
    const columns = attributesOf(table);
    const [rows, lookups, dates] = await Promise.all([
        getColumns(client, table),
        getRows<{ LogicalName: string; Targets: string[] }>(
            client,
            collectionUrl(`${columns}/Microsoft.Dynamics.CRM.LookupAttributeMetadata`, { select: ["LogicalName", "Targets"] }),
        ),
        getRows<{ LogicalName: string; DateTimeBehavior: { Value: string } }>(
            client,
            collectionUrl(`${columns}/Microsoft.Dynamics.CRM.DateTimeAttributeMetadata`, { select: ["LogicalName", "DateTimeBehavior"] }),
        ),
    ]);
    const targets = new Map(lookups.map(({ LogicalName, Targets }) => [LogicalName, Targets]));
    const behaviors = new Map<string, DateBehavior>(
        dates.flatMap(({ LogicalName, DateTimeBehavior: { Value: behavior } }) =>
            behavior === "DateOnly" || behavior === "TimeZoneIndependent" ? [[LogicalName, behavior]] : [],
        ),
    );
    return rows
        .filter(({ IsValidForCreate, IsValidForUpdate }) => (isNew ? IsValidForCreate : IsValidForUpdate))
        .flatMap((row): Field[] => {
            const { LogicalName: name, AttributeType } = row;
            const type = TYPES[AttributeType];
            const tables = targets.get(name) ?? [];
            const table = (tables.length === 1 && tables[0]) || null;
            const behavior = behaviors.get(name);
            const label = labelOf(row);
            return type ? [{ name, label, type, table, ...(tables.length > 1 && { tables }), ...(behavior && { behavior }), isOptional: true }] : [];
        })
        .sort((a, b) => a.name.localeCompare(b.name));
}
