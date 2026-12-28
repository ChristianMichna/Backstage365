import type { Issue } from "../core/plan";
import type { Messages } from "./i18n";

/** What a plan problem means for the user. `columnName` is the column's display name, if the issue has one. */
export function issueText(issue: Issue, columnName: string, m: Messages): string {
    const text = m.problems.issues[issue.code](columnName);
    return issue.record === undefined ? text : m.problems.ofRecord(issue.record, text);
}

/** Tells the problems of a plan apart. */
export const issueKey = (issue: Issue): string => [issue.nodeId, issue.code, issue.column, issue.record].join("|");
