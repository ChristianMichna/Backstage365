# Testdata Designer

Creates chains of test records that belong together, in any table of an environment. The user draws them as cards with links, looks at every value before
anything is written, runs the plan with one click and can delete all of it again later.

![The window: tables on the left, cards with links on the canvas, the settings of the selected card on the right, the preview below](../images/testdata-designer-window.png)

## The window

| Area             | What it is for                                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Tables, left     | All tables of the environment, with a search and a filter for one solution. A table is added with its "+", a double click or by dragging it |
| Canvas           | One card for each kind of record. A link goes from a lookup to the card it points to                                                        |
| Inspector, right | The selected card or link: how many, which columns with which values, status, links                                                         |
| Tabs, bottom     | Columns, problems, preview, run, recent runs, collections and cleanup                                                                       |
| Bar on top       | Name of the collection, factor for the records, "Test limits", export, save and run                                                         |

In a narrow window the areas at the sides open over the canvas. That is worked out from the width and never saved, so the layout for a wide window stays as it
was.

## From an idea to records

```mermaid
flowchart TB
    draw["Draw cards and links"] --> values["Set values<br/>where it matters"]
    record["Take a record that exists"] --> values
    ai["Let an AI propose a plan"] --> values
    values --> preview["Look at the preview"]
    preview --> confirm{"Confirm<br/>environment, number,<br/>what reacts to it"}
    confirm --> run["Run"]
    run --> open["Open the records in D365"]
    run --> clean["Clean up, any time later"]
    preview --> code["Same data as code<br/>for automated tests"]
```

| Step                                      | Page                                   |
| ----------------------------------------- | -------------------------------------- |
| Reading the tables                        | [Metadata](metadata.md)                |
| Cards, links, layout                      | [Designing](designing.md)              |
| What stands in the columns                | [Values](values.md)                    |
| How many records, in which order          | [From plan to records](plan.md)        |
| Sending them                              | [The run](run.md)                      |
| Deleting them                             | [Cleaning up](cleanup.md)              |
| Keeping plans, sharing them, looking back | [Collections and runs](collections.md) |
| Running the same plan in a test           | [Plan as code](code-export.md)         |
| What an AI can do here                    | [AI connection](../ai.md)              |

### Before the run

![The confirmation names the environment, the number of records per table and what reacts to them](../images/testdata-designer-confirm.png)

The confirmation is the last moment without consequences, so everything that could surprise stands there: the environment, the records for each table, what
reacts to the new records and, one click further, an estimate of requests, time and storage. To know what reacts, the tool looks for plug-in steps, workflows
and cloud flows on the tables of the plan. Plug-ins can be skipped for the run, and the records can be created as another user.

### After the run

![The run tab lists the records created last](../images/testdata-designer-run.png)

The tab lists the 50 records created last, and each can be opened from there. "Recent runs" keeps up to 100 for each card. A refused one has the message of
Dataverse, and for the usual kinds a sentence that says what probably happened.

## Inside

```mermaid
flowchart LR
    subgraph ui["ui"]
        canvas["Canvas"]
        side["Tables, inspector"]
        dock["Tabs"]
    end
    subgraph app["app, a store for each job"]
        explorer["explorerStore<br/>tables, solutions"]
        plan["planStore<br/>plan, selection, undo"]
        run["runStore"]
        clean["cleanupStore"]
        lib["libraryStore"]
        log["runLogStore"]
        derive["deriveStore"]
    end
    subgraph core["core, pure"]
        commands["plan: commands, checks"]
        generate["generate: values"]
        execute["run: execute, status"]
        meta["metadata"]
    end
    canvas & side --> plan
    side --> explorer
    dock --> run & clean & lib & log
    explorer --> meta
    plan --> commands
    dock --> generate
    run --> generate & execute
    run --> log
    derive --> plan
```

## What it leaves where

| Place                         | What                                                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The environment               | The records of the runs, and bulk delete jobs the user has confirmed. No solution, no columns, no settings                                                                |
| The settings of PPTB, on disk | Saved collections, the last 20 runs with names and ids of their records, tables read last, sizes of the areas, language, look and whether plans may create business units |
| Files                         | Only where the user saves one                                                                                                                                             |

## In the code

| What                 | Where                                                                                                                         |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Window and its areas | [App.tsx](../../tools/testdata-designer/src/ui/App.tsx), [responsive.ts](../../tools/testdata-designer/src/app/responsive.ts) |
| Stores               | [src/app](../../tools/testdata-designer/src/app)                                                                              |
| What reacts to a run | [automation.ts](../../tools/testdata-designer/src/core/run/automation.ts)                                                     |
| Estimate             | [estimate.ts](../../tools/testdata-designer/src/core/run/estimate.ts)                                                         |
| Hints for refusals   | [explain.ts](../../tools/testdata-designer/src/core/run/explain.ts)                                                           |
| Every detail         | [README of the tool](../../tools/testdata-designer/README.md)                                                                 |
