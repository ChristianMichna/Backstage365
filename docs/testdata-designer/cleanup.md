# Cleaning up

**The problem.** Test data has to go again, also next week, also from another computer, and also when the tool was closed in the middle. A list of ids on one
computer is not enough. A column of our own on every table would be a change of the customer's schema.

**The idea.** The records carry the mark themselves. Every one of a run begins with the same prefix in a text column it has anyway.

```mermaid
flowchart LR
    n["TDG-K7M2P-Contoso Ltd"] --- a["TDG-<br/>made by this tool"]
    n --- b["K7M2P-<br/>this run"]
    n --- c["Contoso Ltd<br/>the value"]
```

So one condition, `like 'TDG-K7M2P-%'`, finds a run, and `like 'TDG-%'` finds all of them. The run ID has no letters that look like digits, so that a tester can
read it out.

## Which column?

```mermaid
flowchart TB
    q1{"Can the primary name be written,<br/>with room for the prefix?"} -- yes --> c1["Primary name"]
    q1 -- no --> q2{"A required text column?"} -- yes --> c2["The first of them"]
    q2 -- no --> q3{"Any text column?"} -- yes --> c3["The first of them"]
    q3 -- no --> c4["The plan has an error<br/>and cannot run"]
```

## Two ways to delete

```mermaid
flowchart TB
    user["The user confirms"] --> way{"Which way?"}
    way -- "last run of this window" --> ids["Delete by id<br/>4 at a time, children first"]
    way -- "one run or all runs" --> job["One bulk-delete job<br/>a query for each table, children first"]
    ids --> d1["Gone at once.<br/>What Dataverse refuses is listed."]
    job --> d2["Dataverse does it on its own,<br/>also when the tool is closed"]
```

Both go through the levels of the plan backwards, so that no record is deleted while another one still points to it. The job needs the tables of the plan. For
other tools the window shows the queries as FetchXML.

An order that is invoiced makes Dataverse create an invoice the run never hears of. It takes over the name of the order and with it the prefix, so the job looks
for invoices too.

## What must not break

- The tool never deletes without the user confirming it, and only [in the environment of the window](run.md#only-in-its-own-environment).
- The prefix stays at the beginning, also with a fixed value or a pattern. A column too short for it does not count as a place for it.
- Every run has a new run ID.

## Limits

- What plug-ins and flows create because of the test data does not carry the prefix.
- Dataverse [deletes a business unit only when it is disabled](../dataverse.md#records), and the tool does not disable it. Until somebody does, it stays.
- A user who renames a test record takes it out of the reach of the cleanup.

## In the code

| What                | Where                                                                                                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prefix and column   | [identifier.ts](../../tools/testdata-designer/src/core/plan/identifier.ts)                                                                                                         |
| Queries and the job | [cleanup.ts](../../tools/testdata-designer/src/core/plan/cleanup.ts)                                                                                                               |
| Deleting by id      | [deleteRun.ts](../../tools/testdata-designer/src/core/run/deleteRun.ts), [cleanupStore.ts](../../tools/testdata-designer/src/app/cleanupStore.ts)                                  |
| Tests               | [cleanup.test.ts](../../tools/testdata-designer/tests/integration/cleanup.test.ts), [cleanupDelete.test.ts](../../tools/testdata-designer/tests/integration/cleanupDelete.test.ts) |
