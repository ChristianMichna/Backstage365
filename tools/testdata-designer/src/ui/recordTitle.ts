import { runPrefix } from "../core/plan";

/** A record of a run as the preview shows it: its card and number, and its name without the run prefix that all records share. */
export function recordTitle(card: string, number: number, name: string | null | undefined, runId: string | null): string {
    const title = `${card} ${String(number)}`;
    const prefix = runPrefix(runId ?? "");
    return name ? `${title} (${name.startsWith(prefix) ? name.slice(prefix.length) : name})` : title;
}
