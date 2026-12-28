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
    way -- "a run of the log" --> ids["Delete by id<br/>4 at a time, children first"]
    way -- "a run of the log or everything" --> job["One bulk-delete job<br/>a query for each table, children first"]
    ids --> d1["Gone at once.<br/>What Dataverse refuses is listed."]
    job --> d2["Dataverse does it on its own,<br/>also when the tool is closed"]
```

Both go through the levels of the plan backwards, so that no record is deleted while another one still points to it. For other tools the window shows the
queries as FetchXML.

## Which run?

The user picks a run from the [log](collections.md#recent-runs), also one of last week, also in a window that was opened after it. The log holds what is needed
for that: the ids of the records, the table of each card and the level of the plan it was created on. The plan itself is not needed any more.

```mermaid
flowchart TB
    entry["A run of the log"] --> env{"Of this environment?"}
    env -- no --> not["Not offered"]
    env -- yes --> left{"Known records left?"}
    left -- yes --> ids{"Is the id of every<br/>record in the log?"}
    ids -- yes --> direct["Delete by id,<br/>or a job"]
    ids -- "no: over 100 on a card" --> job["Only a job"]
    left -- no --> unknown{"Can there be others<br/>nobody told the tool about?"}
    unknown -- "yes: an invoice,<br/>or a lost answer" --> job
    unknown -- no --> not
```

The window that made the run still knows all ids, so it can delete a larger one by id too. When Dataverse refuses some records, the log keeps the ids of those
that are gone, and the next try asks only for the rest. A record somebody has deleted in the meantime counts as gone: Dataverse names it in its answer.

Two kinds of records can stay behind although everything known is gone: an invoice that Dataverse made when an order was invoiced, and a record that counts as
failed although Dataverse created it, because the answer was lost. Only their names tell them, so such a run stays in the list for a job. A record that Dataverse clearly refused, for example because a required column is missing, is none of them. A record whose answer
was lost and that "Continue run" then created a second time is not noted: only the job for all test data of the table finds the first one.

A job looks at the tables the run wrote to, not at the ones it took existing records from. When the columns of one of them cannot be read, there is no job until
they can, because it would leave records behind without saying so.

Runs that were logged before the log knew the level are deleted from the last card to the first. When that order is wrong, Dataverse refuses the records others
still point to, and a second try gets them.

"All test data of these tables" is the choice without a run ID. It reaches the records of colleagues too, needs the tables of the plan on the canvas and is
never chosen by the tool.

A plan can create [business units](designing.md#business-units) when the user allows it. Dataverse [deletes only disabled ones](../dataverse.md#records). So the
tool disables each of them just before it deletes it, and before a job it disables all that carry the prefix, whether the user still allows new ones or not.
When one cannot be disabled, no job is made and the window says why. Whoever uses the queries in another tool has to disable them by hand, and the window says
that too.

An order that is invoiced makes Dataverse create an invoice the run never hears of. It takes over the name of the order and with it the prefix, so the job looks
for invoices too.

## What must not break

- The tool never deletes without the user confirming it, and only [in the environment of the window](run.md#only-in-its-own-environment).
- The prefix stays at the beginning, also with a fixed value or a pattern. A column too short for it does not count as a place for it.
- Every run has a new run ID.
- After a deletion no other run is chosen by itself: a second click must not hit the next one.

## Limits

- What plug-ins and flows create because of the test data does not carry the prefix.
- Every business unit has a team of its own with the same name. A job finds these teams too and counts them as failed, because they only go with their unit.
- A user who renames a test record takes it out of the reach of the cleanup.

## In the code

| What                | Where                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prefix and column   | [identifier.ts](../../tools/testdata-designer/src/core/plan/identifier.ts)                                                                                                                                                                                                                                                                                                         |
| Queries and the job | [cleanup.ts](../../tools/testdata-designer/src/core/plan/cleanup.ts)                                                                                                                                                                                                                                                                                                               |
| What the log knows  | [log.ts](../../tools/testdata-designer/src/core/run/log.ts)                                                                                                                                                                                                                                                                                                                        |
| Deleting by id      | [deleteRun.ts](../../tools/testdata-designer/src/core/run/deleteRun.ts), [cleanupStore.ts](../../tools/testdata-designer/src/app/cleanupStore.ts)                                                                                                                                                                                                                                  |
| Tests               | [cleanup.test.ts](../../tools/testdata-designer/tests/integration/cleanup.test.ts), [cleanupDelete.test.ts](../../tools/testdata-designer/tests/integration/cleanupDelete.test.ts), [deletePastRun.test.ts](../../tools/testdata-designer/tests/integration/deletePastRun.test.ts), [businessUnits.test.ts](../../tools/testdata-designer/tests/integration/businessUnits.test.ts) |
