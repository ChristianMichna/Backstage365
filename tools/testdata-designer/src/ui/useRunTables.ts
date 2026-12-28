import { useEffect, useState } from "react";
import type { TableDetails } from "../app/tableDetails";
import type { TableDetail } from "../core/metadata";

type Tables = Readonly<Record<string, TableDetail>>;

/** The metadata of these tables, or null until it is there. A table that cannot be read, for example because it was deleted, is left out. */
export function useRunTables(details: TableDetails, names: readonly string[]): Tables | null {
    const key = names.join(" ");
    const [loaded, setLoaded] = useState<{ key: string; tables: Tables } | null>(null);
    useEffect(() => {
        let current = true;
        const wanted = key === "" ? [] : key.split(" ");
        void Promise.allSettled(wanted.map(async (name) => [name, await details.get(name)] as const)).then((results) => {
            if (current) setLoaded({ key, tables: Object.fromEntries(results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []))) });
        });
        return () => {
            current = false;
        };
    }, [details, key]);
    return loaded?.key === key ? loaded.tables : null;
}
