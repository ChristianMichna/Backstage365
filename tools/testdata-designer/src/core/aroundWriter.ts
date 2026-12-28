import type { DataverseWriter, RequestHeaders } from "./ports";

/**
 * A writer that sends every request of `host` through `around`, which may wait, refuse, repeat or watch it. A host without the many-at-once
 * methods has none to pass on, and a run knows it by their absence.
 */
export function aroundWriter(host: DataverseWriter, around: <T>(send: () => Promise<T>) => Promise<T>): DataverseWriter {
    const createMany = host.createMany?.bind(host);
    const updateMany = host.updateMany?.bind(host);
    return {
        create: (table, record, headers) => around(() => host.create(table, record, headers)),
        update: (table, id, record, headers) => around(() => host.update(table, id, record, headers)),
        delete: (table, id, headers) => around(() => host.delete(table, id, headers)),
        execute: (action, headers) => around(() => host.execute(action, headers)),
        associate: (link) => around(() => host.associate(link)),
        ...(createMany && {
            createMany: (table: string, records: Array<Record<string, unknown>>, headers?: RequestHeaders) => around(() => createMany(table, records, headers)),
        }),
        ...(updateMany && {
            updateMany: (table: string, records: Array<Record<string, unknown>>, headers?: RequestHeaders) => around(() => updateMany(table, records, headers)),
        }),
    };
}
