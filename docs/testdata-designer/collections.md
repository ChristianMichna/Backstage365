# Collections and runs

What the tool remembers between two sessions, and how it avoids losing any of it. There is no database: everything is in the settings PPTB keeps for the tool on
this computer.

## Saving next to another window

PPTB can have the tool open twice. When both save "the whole library", the second would throw away what the first has saved. So nobody writes what they had in
memory:

```mermaid
sequenceDiagram
    participant A as Window A
    participant S as Settings of PPTB
    participant B as Window B
    A->>S: read
    B->>S: read
    A->>S: read again, replace one entry, write
    B->>S: read again, replace one entry, write
    Note over S: has the changes of both
```

The list of recent runs is simpler and does not do this: it is read once and written as a whole. Two windows that both run a plan can therefore lose runs of
each other in this list. The records are not affected.

When both have changed the same collection, the last one to save wins.

Within one window the changes wait for each other. Two windows that write at the very same moment can still collide, because PPTB has no lock for settings.
Nobody clicks that fast in two windows.

## What cannot be read stays

```mermaid
flowchart TB
    v["Value from the settings"] --> k{"Is it a library<br/>of a known version?"}
    k -- no --> stop["Refuse to save.<br/>It is not overwritten"]
    k -- yes --> e{"Every entry"}
    e -- "readable" --> show["In the list"]
    e -- "damaged, or from<br/>a newer version" --> keep["Counted in the window,<br/>written back untouched"]
```

Somebody who opens an older version of the tool for a moment does not lose the collections of the newer one.

## The file

An exported collection (`.tdg.json`) is what the library holds for it, without the id and the time of an entry. It is meant for sharing, so it is written in a
way that shows small changes as small ones in git. Reading it is strict. The first thing that is wrong is named with its place in the file, and nothing is
loaded. A file in `tests/golden` makes sure that collections saved today can still be opened by every later version.

It contains the names of tables and columns and what the user has typed. It contains no metadata, no created records and nothing to sign in with.

## Recent runs

The last 20 runs are kept with the names and ids of their records, up to 100 for each card, the names and messages of refused ones, and the full name of the
user a run acted as. With the level each card was created on,
that is enough to open a record again after a restart and to [delete a run](cleanup.md#which-run). Other values are not kept. A run that was deleted is marked
and stays in the list. After a deletion that Dataverse refused in part it also keeps which of the listed records are gone, and how many of each card.

A link to a record uses the address of the environment the run belongs to, not of the one that is connected now.

## For people without the tool

A plan can leave the tool as a picture (SVG), as Mermaid text or described in sentences, for a ticket or a wiki. As [code](code-export.md) it can even run
without it.

## What must not break

- The library: read, change one entry, write. Never write from memory.
- A new field in a plan must be optional when reading, because collections without it are already saved. When an older version of the tool would create
  something else without the field, the README of the tool says so.
- A failing test with the golden file means that saved collections of users would be read in another way. Correct the code, not the file.

## In the code

| What             | Where                                                                                                                                                                                                                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Library          | [library](../../tools/testdata-designer/src/core/library/index.ts), [libraryStore.ts](../../tools/testdata-designer/src/app/libraryStore.ts)                                                                                                                                       |
| File             | [collection.ts](../../tools/testdata-designer/src/core/plan/collection.ts)                                                                                                                                                                                                         |
| Recent runs      | [log.ts](../../tools/testdata-designer/src/core/run/log.ts), [runLogStore.ts](../../tools/testdata-designer/src/app/runLogStore.ts)                                                                                                                                                |
| Picture and text | [diagram.ts](../../tools/testdata-designer/src/core/plan/diagram.ts)                                                                                                                                                                                                               |
| Tests            | [library.property.test.ts](../../tools/testdata-designer/tests/properties/library.property.test.ts), [collection.test.ts](../../tools/testdata-designer/tests/integration/collection.test.ts), [collection.v1.json](../../tools/testdata-designer/tests/golden/collection.v1.json) |
