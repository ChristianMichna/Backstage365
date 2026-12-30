# The run

**The problem.** A thousand single requests are slow. A batch is fast, but when one record in it is wrong, Dataverse refuses all of them with one message. A
timeout leaves open whether anything was created. And whoever sends too much gets locked out for a while.

**The idea.** Go fast first, and slow down only where something is refused. What may have arrived is not sent again without the user.

```mermaid
flowchart TB
    ex["Look up the existing records,<br/>and the user if a card needs it<br/>one missing: stop, nothing is created"] --> level
    subgraph each["For every level"]
        level["Group by table,<br/>at most 100 records"] --> create["Create<br/>4 requests at a time"]
        create --> status["Move the group<br/>to its status"]
    end
    status --> links["Many-to-many links,<br/>when both ends exist"]
```

The confirmation looks the existing records up as well and names the missing ones, so that nobody starts a run that would stop at once.

The user is needed for a [lookup that is left empty](values.md#a-lookup-that-is-left-empty).

A record whose parent was not created is skipped, and its children after it. A parent that exists and only missed its status is good enough. Everything else
goes on.

## Batches that fall back

```mermaid
flowchart TB
    b["Batch of up to 100"] --> a{"Answer"}
    a -- "all created" --> ok["Done, 1 request"]
    a -- "refused" --> s["Send each one alone"]
    a -- "timeout or server error" --> u["Counts as failed.<br/>Not sent again,<br/>it may have arrived"]
    s --> each["Each record has<br/>its own message"]
    each -- "all worked" --> remember["This table does not like batches:<br/>none for the rest of the run"]
```

This is safe because a batch for a standard table is one transaction: refused means that nothing was created. The live contract test checks it. Updates may be
repeated, since doing them twice changes nothing.

Records with sender or recipients always go alone, because Dataverse does not take those in a batch.

## Staying within the limits of Dataverse

The governor sits between the core and the host. It has the same interface as both, so no other code knows it is there.

```mermaid
stateDiagram-v2
    [*] --> Full
    Full: 8 reads and 4 writes at a time
    Paused: Nothing new starts
    Careful: Half as many at a time
    Full --> Paused: 429, too many requests
    Paused --> Careful: after Retry-After
    Careful --> Paused: 429 again
    Careful --> Full: one more after every 20 good answers
```

- The pause is for all requests, not only for the refused one. Dataverse counts them together.
- Several refusals at the same time are one wave and halve the numbers once.
- Without `Retry-After` the pause grows from about 1 to 16 seconds. After six tries a request has failed.
- A read is also repeated when the server is unavailable. A write is repeated only after 429, because then Dataverse has not begun with it.
- A request [that was never sent](../host.md#a-request-that-was-never-sent) is repeated as well, a write too, three tries in all.

## Only in its own environment

PPTB can give an open window another connection at any time. The plan, the ids and the confirmation of the user all belong to the environment the window was
opened for, so nothing may reach another one.

```mermaid
flowchart LR
    core["Run, cleanup,<br/>tables"] --> gov["Governor<br/>may wait for minutes"]
    gov --> bound{"Still the same<br/>address?"}
    bound -- yes --> host["PPTB"]
    bound -- no --> stop["Refused.<br/>A run or a deletion<br/>stops at the first one"]
```

- The check stands below the governor. A request that has waited there is checked when it is sent, not when it was asked for.
- It is made for reads too. It asks PPTB and not Dataverse, so it costs nothing of the limits above.
- It compares the address. A connection with a new name or stage is still the same environment.
- A run that is stopped in the middle knows what it has created and can go on once the environment is connected again. A run or a deletion that this check refuses
  before it begins leaves the last run as it is. A run an AI has asked for cannot go on: its answer goes back, and PPTB closes the window.
- A window that was opened without a connection belongs to the first one it gets.

## Reaching a status

New records are active. "Won" or "Resolved" cannot be written into a column. There are three ways, and the tool picks the right one by itself:

```mermaid
flowchart LR
    new["New record<br/>initial status"] --> how{"Target"}
    how -- "ordinary table" --> up["Update"]
    how -- "allowed transitions<br/>are enforced" --> path["Shortest way through<br/>the allowed ones, step by step"]
    how -- "order, quote, opportunity,<br/>case, lead" --> msg["Own message of Dynamics,<br/>such as WinOpportunity"]
```

The messages cannot be batched, so there is one request per record. A record that was created but did not reach its status counts as failed and keeps its id, so
that the cleanup finds it. [Single records](values.md#one-record-that-is-different) can have a status of their own; each gets only the steps it needs.

## Going on

After a stop or after errors the user can go on. The seed and the time are still known, so the [same list of records](plan.md#chance-that-repeats) comes out
again. The run then sends only what is missing:

| State of a record              | What going on does      |
| ------------------------------ | ----------------------- |
| Created                        | Nothing, its id is used |
| Created, but not in its status | Only the status         |
| Failed, skipped or never sent  | Everything              |
| Linked                         | Nothing                 |

Most errors come from a value. So the run goes on with the values, the status and the existing record that its cards have on the canvas now, those of
single records included:

```mermaid
flowchart LR
    ran["Plan of the run"] --> m["Cards with the same id<br/>and table: values, status,<br/>existing record"]
    now["Plan on the canvas,<br/>if it is still the same one"] --> m
    m --> ok{"A problem in it?"}
    ok -- no --> on["Goes on with it"]
    ok -- yes --> stop["Cannot go on<br/>until it is fixed"]
```

Counts, links and new cards stay as they were at the start, because the records that exist were made with them. The dialog names the cards it takes over, and
what is wrong with them. When another plan was opened since, the run keeps its own.

Before the plan changes, the store writes down the records that exist as they were created. A later record that takes a value of its parent gets the one the
parent really has, and the list and the log show the real names.

It only goes on [in the environment of its window](#only-in-its-own-environment). A record whose answer was lost counts as failed, so it is created again and may then exist twice. The
window says so before.

## Limits

- A card that was deleted after the start and replaced by a new one of the same table can get its id. "Continue run" then takes it for the old one, and names it.
- Between the check of the connection and the request a moment remains. PPTB offers no way to send a request to a named environment.
- One question is asked below the check: the name of the id column, once for each kind of activity and right after a create.
- When the answer is uncertain, the record may exist although the tool shows it as failed. The [cleanup](cleanup.md) finds it by its prefix.
- For activities PPTB answers a create without an id. The adapter looks up the right column. Without an id a record counts as failed, because no child could
  point to it.
- After ten failed links the rest of a many-to-many relationship is not tried.

## In the code

| What              | Where                                                                                                                                                                                                                                                             |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The run           | [executeRun.ts](../../tools/testdata-designer/src/core/run/executeRun.ts)                                                                                                                                                                                         |
| Batches           | [batching.ts](../../tools/testdata-designer/src/core/run/batching.ts)                                                                                                                                                                                             |
| Governor          | [governor.ts](../../tools/testdata-designer/src/core/governor.ts)                                                                                                                                                                                                 |
| Connection        | [boundEnvironment.ts](../../tools/testdata-designer/src/core/boundEnvironment.ts), [boundEnvironment.test.ts](../../tools/testdata-designer/tests/integration/boundEnvironment.test.ts)                                                                           |
| Status            | [statusSteps.ts](../../tools/testdata-designer/src/core/run/statusSteps.ts), [moveToStatus.ts](../../tools/testdata-designer/src/core/run/moveToStatus.ts), [fields.ts](../../tools/testdata-designer/src/core/plan/fields.ts)                                    |
| Stop and go on    | [runStore.ts](../../tools/testdata-designer/src/app/runStore.ts), [corrections.ts](../../tools/testdata-designer/src/core/run/corrections.ts)                                                                                                                     |
| Ids of activities | [pptbDataverseClient.ts](../../tools/testdata-designer/src/adapters/pptb/pptbDataverseClient.ts)                                                                                                                                                                  |
| Tests             | [batchedRun.test.ts](../../tools/testdata-designer/tests/integration/batchedRun.test.ts), [governor.test.ts](../../tools/testdata-designer/tests/integration/governor.test.ts), [writeContract.ts](../../tools/testdata-designer/tests/contract/writeContract.ts) |
