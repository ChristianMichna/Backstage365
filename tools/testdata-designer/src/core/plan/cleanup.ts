/**
 * Cleanup queries for D365 bulk-delete jobs: one FetchXML per table that finds the records of a
 * run (or of every run) by the prefix in the table's prefix column, and the BulkDelete request that creates
 * one job for them all. The jobs run in Dataverse; the tool deletes only what the user confirms in the window.
 */
import type { ActionRequest } from "../ports";
import type { TableDetail } from "../metadata";
import { createsInvoice } from "./fields";
import { prefixColumn, runPrefixPattern } from "./identifier";
import type { Scenario } from "./model";
import { someStatus } from "./records";
import { buildPlan } from "./planner";

export interface CleanupQuery {
    table: string;
    /** The primary id column of the table. */
    idColumn: string;
    /** The column holding the prefix. */
    column: string;
    /** What the column begins with, with % for the rest of the name. */
    value: string;
    fetchXml: string;
}

const escapeXml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

function query(table: string, idColumn: string, column: string, value: string): CleanupQuery {
    const fetchXml =
        `<fetch><entity name="${escapeXml(table)}"><attribute name="${escapeXml(idColumn)}" />` +
        `<filter><condition attribute="${escapeXml(column)}" operator="like" value="${escapeXml(value)}" /></filter></entity></fetch>`;
    return { table, idColumn, column, value, fetchXml };
}

/**
 * Queries in delete order: tables of later plan levels first, so records that point to others go
 * before the records they point to. A table on several levels is deleted at its latest level.
 * runId null matches the records of every run.
 */
export function cleanupQueries(scenario: Scenario, tables: Readonly<Record<string, TableDetail>>, runId: string | null): CleanupQuery[] {
    const inOrder = buildPlan(scenario)
        .reverse()
        .flatMap((level) => level.map((step) => step.table));
    // Invoices created by an order run to Invoiced point to their order, so they are deleted first.
    const invoices = scenario.nodes.some((n) => someStatus(n, (s) => createsInvoice(n.table, s))) && !inOrder.includes("invoice") ? ["invoice"] : [];
    return tableQueries([...new Set([...invoices, ...inOrder])], tables, runId);
}

/** The queries for these tables, in the order given. A table whose metadata is missing is left out, but for the invoices Dataverse creates itself. */
export function tableQueries(names: readonly string[], tables: Readonly<Record<string, TableDetail>>, runId: string | null): CleanupQuery[] {
    const value = runPrefixPattern(runId);
    return names.flatMap((table) => {
        const detail = tables[table];
        if (!detail) return table === "invoice" ? [query(table, "invoiceid", "name", value)] : [];
        const column = prefixColumn(detail);
        return column ? [query(table, detail.table.primaryIdColumn, column, value)] : [];
    });
}

/**
 * The BulkDelete request for these queries (see `cleanupQueries`): one job that deletes the table's records in the order given,
 * as a QueryExpression per table, starting at `startAt` and not repeating. Dataverse runs the job; the request only creates it.
 */
export function bulkDeleteAction(queries: readonly CleanupQuery[], jobName: string, startAt: Date): ActionRequest {
    return {
        name: "BulkDelete",
        parameters: {
            QuerySet: queries.map((q) => ({
                "@odata.type": "Microsoft.Dynamics.CRM.QueryExpression",
                EntityName: q.table,
                ColumnSet: { AllColumns: false, Columns: [q.idColumn] },
                Criteria: {
                    FilterOperator: "And",
                    Conditions: [{ AttributeName: q.column, Operator: "Like", Values: [{ Type: "System.String", Value: q.value }] }],
                },
            })),
            JobName: jobName,
            SendEmailNotification: false,
            ToRecipients: [],
            CCRecipients: [],
            RecurrencePattern: "",
            StartDateTime: startAt.toISOString(),
        },
    };
}
