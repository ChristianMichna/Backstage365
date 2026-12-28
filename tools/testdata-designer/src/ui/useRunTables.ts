import { useEffect, useState } from "react";
import type { TableDetails } from "../app/tableDetails";
import { messageOf } from "../core/errors";
import type { TableDetail } from "../core/metadata";

interface RunTables {
    /** What could be read; null until all of them have answered. */
    tables: Readonly<Record<string, TableDetail>> | null;
    /** The tables that could not be read, and why the first of them could not. */
    unread: { tables: string[]; reason: string } | null;
}

const NOT_YET: RunTables = { tables: null, unread: null };

/** The metadata of these tables, and a way to ask again for those that could not be read. */
export function useRunTables(details: TableDetails, names: readonly string[]): RunTables & { retry: () => void } {
    const [attempt, setAttempt] = useState(0);
    const key = [attempt, ...names].join(" ");
    const [loaded, setLoaded] = useState<RunTables & { key: string }>({ key: "", ...NOT_YET });
    useEffect(() => {
        let current = true;
        const wanted = key.split(" ").slice(1);
        void Promise.allSettled(wanted.map((name) => details.get(name))).then((results) => {
            if (!current) return;
            const tables: Record<string, TableDetail> = {};
            const refused: Array<{ table: string; reason: string }> = [];
            wanted.forEach((table, i) => {
                const result = results[i];
                if (result?.status === "fulfilled") tables[table] = result.value;
                else refused.push({ table, reason: messageOf(result?.reason) });
            });
            setLoaded({ key, tables, unread: refused[0] ? { tables: refused.map((r) => r.table), reason: refused[0].reason } : null });
        });
        return () => {
            current = false;
        };
    }, [details, key]);
    return { ...(loaded.key === key ? loaded : NOT_YET), retry: () => setAttempt((n) => n + 1) };
}
