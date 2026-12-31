# Command Toolkit

Edits, checks and publishes the buttons in the command bar of model-driven apps. It is made to replace the Ribbon Workbench: it shows what is there within
seconds, explains why a button is hidden, and says "published" only after it has found the change in the app.

![The workspace: locations and buttons on the left, the chains in the middle, the details on the right, the preview below](../images/command-toolkit-window.png)

## The window

| Area              | What it is for                                                                                                                                                                                                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Left, "Location"  | The bars of the table: form, view, subgrid. Below them the own buttons of the open bar and all others, which can be clicked or dragged into the middle. The global command bar at the very top belongs to no table and stands apart on the start page |
| Middle, chains    | One row per own button, and one for the button of Microsoft that is open: the button, the conditions under which it appears, and what a click does. Selecting a card opens its details                                                                |
| Bottom, "Preview" | The bar as the app draws it, for a situation the user picks. The buttons in it can be dragged, too. Those that do not show are listed with the reason, or stand crossed out in their place with "Show hidden"                                         |
| Right, details    | What can change about the selected card: texts, icon, place, one condition, one action                                                                                                                                                                |
| Top               | The table, the app whose buttons the window shows, the history, "Use with AI", the settings, the connected environment, and "Review and publish" with the number of open changes                                                                      |

What only experts need is off at the start and switched on in the settings, one by one or all of it: several languages, "or" and "not" in conditions (only "does
not equal" for the value of a column is there for everybody), several actions per click, the trial run, technical names, new classic buttons, and what counts
when a condition gets no answer. A switch only changes what the window shows. Whatever stands in a ribbon stays there and works.

## The way of a change

```mermaid
flowchart TB
    open["Open a table"] --> read["Read<br/>own ribbon and bar"]
    read --> edit["Edit<br/>every step can be undone"]
    ai["Proposal of an AI"] -- "accepted by the user" --> edit
    edit --> draft[("Draft on this computer")]
    draft --> review["Review<br/>in words and as XML"]
    review --> publish["Publish and prove"]
    publish --> see["See it in the app"]
    publish --> history[("History on this computer")]
    history -- "an older version<br/>as a new draft" --> draft
    publish -. "without saving<br/>in the app" .-> trial["Trial run"]
```

| Step                                  | Page                                          |
| ------------------------------------- | --------------------------------------------- |
| Reading the bar and previewing it     | [Reading the bar](reading.md)                 |
| New buttons and menus, places, clicks | [Buttons and clicks](buttons.md)              |
| When a button appears                 | [Conditions](conditions.md)                   |
| Icons and texts                       | [Icons and languages](icons-and-languages.md) |
| Buttons that are rows in Dataverse    | [Modern commands](modern.md)                  |
| The draft and its check               | [Drafts](drafts.md)                           |
| Sending it and looking whether it did | [Publishing](publishing.md)                   |
| Trying a button without saving        | [Trial run in the app](trial-run.md)          |
| What an AI can do here                | [AI connection](../ai.md)                     |

Before a publish the window shows every change, by button and in words, and line by line in the XML:

![The page before publishing: the changes in words on the left, the XML before and after on the right](../images/command-toolkit-changes.png)

Afterwards it shows what it has found, and where:

![The page after publishing: every step with its time, and the verdict for environment, solution and app](../images/command-toolkit-published.png)

## Inside

```mermaid
flowchart TB
    subgraph ui["ui"]
        win["Workspace, preview, details,<br/>review, history, settings"]
    end
    subgraph app["app: one store per concern"]
        prop["proposalStore<br/>plans of an AI"]
        pub["publishStore<br/>one publish at a time"]
        ribbon["ribbonStore<br/>open table, draft, undo"]
        drafts["draftStore<br/>keeps the draft"]
        rest["Others<br/>record, rights, files …"]
    end
    subgraph core["core/ribbon"]
        model["Parts and edits"]
        check["Check"]
        bar["Bar and preview"]
        out["Publish and proof"]
    end
    win --> ribbon & pub & prop & rest
    ribbon --> drafts
    prop --> ribbon & drafts
    pub --> ribbon
    ribbon --> model & check & bar
    pub --> out
```

- **`ribbonStore` holds the published ribbon and the list of states since.** A change is a function that takes a ribbon and gives back a new one. Undo goes back
  one state in that list.
- **Every slot of the store knows whether it is loading.** The own buttons and the bar load side by side, so that work can begin while the slower one is on its
  way. An answer that comes after a newer question is dropped.
- **No query keeps the user waiting longer than 30 seconds.** Publishing, and installing or removing a solution, take the time they need. PPTB cannot cancel a
  request, so the tool stops waiting and ignores the late answer.
- **Before every step that changes something, the connection is looked up again.** PPTB can connect an open window with another environment, also in the middle
  of a publish. The tool then stops.

## What it leaves where

| Place                         | What                                                                                                                                          |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| The environment               | The published buttons. The solution `cmdkit_transport`, which carries a publish. `cmdkit_open`, the page for trial runs, once the user agrees |
| The solution of the user      | The table, new pictures, the modern commands with their rules, and the ribbon of the global command bar when that was published               |
| The settings of PPTB, on disk | Drafts and history for each environment and table, proposals of an AI, the settings, the layout, the language, the look                       |

The settings of the tool list both of its solutions and remove them again. The buttons stay.

## In the code

| What              | Where                                                                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Wiring the stores | [App.tsx](../../tools/command-toolkit/src/ui/App.tsx)                                                                                    |
| The open table    | [ribbonStore.ts](../../tools/command-toolkit/src/app/ribbonStore.ts), [draftStore.ts](../../tools/command-toolkit/src/app/draftStore.ts) |
| Time limit        | [within.ts](../../tools/command-toolkit/src/app/within.ts)                                                                               |
| Connection        | [connection.ts](../../tools/command-toolkit/src/app/connection.ts)                                                                       |
| Settings          | [settingsStore.ts](../../tools/command-toolkit/src/app/settingsStore.ts)                                                                 |
| What it brought   | [added.ts](../../tools/command-toolkit/src/core/added.ts)                                                                                |
| Every detail      | [README of the tool](../../tools/command-toolkit/README.md)                                                                              |
