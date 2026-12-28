# Metadata

**The problem.** The tool works with any table, also with ones a customer made yesterday. So it cannot know anything about tables in advance. It has to ask the
environment, and that takes time exactly when the user wants to begin.

**The idea.** Ask for little, but for all of it at the same time. Keep the answer and show it at once the next time, while the new one is on its way.

```mermaid
sequenceDiagram
    participant U as Window
    participant S as Saved copy
    participant D as Dataverse
    U->>S: table account?
    S-->>U: the one from last time
    Note over U: columns are there at once
    U->>D: about 19 small queries at the same time
    D-->>U: fresh metadata
    Note over U: replaces the old one
    U->>S: save, a second later
```

## What is asked

Dataverse gives the length of a text or the options of a choice only when asked for that type of column. One query for each type is still much less than the
complete definition of a table, which has hundreds of properties per column.

```mermaid
flowchart LR
    t["Pick a table"] --> a["Table, columns,<br/>relationships in both directions,<br/>many-to-many"]
    t --> b["One query per type of column<br/>length, range, options, targets"]
    a --> d["TableDetail<br/>only what the tool uses"]
    b --> d
    d --> x["Columns tab, plan,<br/>values, checks, AI"]
```

All other code sees only `TableDetail`. No other place knows how Dataverse names these things.

## Late answers

When the user switches the language or loads the tables again, answers of the first load may still arrive. Every start raises a number, and an answer with an
old number is thrown away. Another environment never comes into it: the window [belongs to one](run.md#only-in-its-own-environment).

```mermaid
sequenceDiagram
    participant W as Window
    participant D as Dataverse
    W->>D: names in English, number 1
    Note over W: the user switches to German, number is 2 now
    W->>D: names in German, number 2
    D-->>W: answer 2 is shown
    D-->>W: answer 1 is dropped
```

## What must not break

- The saved copy holds names, types and options. Never records, and nothing about the sign-in.
- There is one copy for each environment and language, with the 40 tables used last.
- A run and the checks before it only use what was read in this window. The saved copy is for showing.
- Raise `FORMAT` when the shape changes. A copy that does not look right counts as none.

## In the code

| What         | Where                                                                                                                                                                                                                                                                           |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Queries      | [detail.ts](../../tools/testdata-designer/src/core/metadata/detail.ts), [catalog.ts](../../tools/testdata-designer/src/core/metadata/catalog.ts)                                                                                                                                |
| Shape        | [model.ts](../../tools/testdata-designer/src/core/metadata/model.ts)                                                                                                                                                                                                            |
| Saved copy   | [metadataCache.ts](../../tools/testdata-designer/src/app/metadataCache.ts)                                                                                                                                                                                                      |
| Loading once | [tableDetails.ts](../../tools/testdata-designer/src/app/tableDetails.ts)                                                                                                                                                                                                        |
| Tests        | [metadata.test.ts](../../tools/testdata-designer/tests/integration/metadata.test.ts), [metadataCache.test.ts](../../tools/testdata-designer/tests/integration/metadataCache.test.ts), [dataverseContract.ts](../../tools/testdata-designer/tests/contract/dataverseContract.ts) |
