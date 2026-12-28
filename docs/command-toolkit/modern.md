# Modern commands

**The problem.** What Microsoft's command designer makes is no ribbon XML. Each button is a row in the table `appaction`, its rules are rows in `appactionrule`,
and the app draws both kinds in one bar. A tool that knows only one kind shows half of the bar.

**The idea.** The tool reads the rows as if the ribbon had them and marks them. Everything that edits, compares or explains a ribbon then works for both. Only
the first and the last step know the difference. [Drafts](drafts.md) shows the model, this page what is special about the rows.

## One button, two forms

| In the ribbon                    | In `appaction`                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `CustomAction` with a `Location` | `location` (form, view, subgrid), `context` and `contextvalue` (the table), and the group, as a part of `sequence` |
| `Button`, `FlyoutAnchor`         | `type`: button, menu, split button, group in a menu                                                                |
| `CommandDefinition`              | the same row: one function, or a formula                                                                           |
| `EnableRule`, `DisplayRule`      | rows in `appactionrule`, linked many-to-many. The rule itself is JSON, as in the data of the app                   |
| `LocLabel`                       | labels of the row, one column of the row for each text                                                             |
| entries inside a menu            | rows that point to their parent: menu, group, entry                                                                |

There are no named groups. One number says it all:

```mermaid
flowchart LR
    n["sequence<br/>100100057"] --> t["Tab 100"] & g["Group 10"] & b["Button 57"]
```

## What a rule becomes

A rule the tool can write itself becomes the same XML element as in a ribbon, so the [editor for conditions](conditions.md) does not see a difference. A rule it
cannot write is kept as JSON, word for word, in an element of its own (`AppRule`), and goes back unchanged.

Classic buttons and modern ones cannot share a rule. When a condition is taken over from one kind to the other, the button gets a copy, and where the other kind
has no such rule, it is not offered.

**Power Fx.** A formula can decide about the click or the visibility. The tool shows that there is one and cannot read what it says. A function can take its
place, and a formula for the visibility can be removed. For writing one, a link opens Microsoft's command designer for the same table and app.

## Sending

All changes go in one transaction, in an order Dataverse accepts:

```mermaid
flowchart TB
    a["Rows that are made anew: delete the old ones"] --> b["Rules: create, change"] --> c["Buttons: create, change, link"]
    c --> d["Take links away"] --> e["Delete entries, menus, rules"] --> f["Add everything new or changed to the solution"]
```

- **The tool chooses the ids of new rows.** So a new button can point to a new rule in the same transaction.
- **Some things Dataverse only takes at the beginning.** The app a command belongs to cannot change later, so a command for another app is deleted and made anew
  with the same id. The name of a row never changes either, and Dataverse says nothing when somebody tries.
- **Rules that are left over count again.** A button that went by a formula may still be linked with old rules. They are taken off when the button goes by rules
  again.
- **Emptying one text deletes the others.** When a tooltip goes away, Dataverse forgets the other texts of the row in every language (measured). So the tool
  sends them all again.
- A deleted rule that a button in the draft still needs stops everything. Without its rule the button would show for everybody.

In the extension for VS Code PPTB has no transactions, so the tool does not send modern commands there. New buttons are classic ones in that case.

## A version for one app

A command can be there for every app with the table, or for one app only (`appmoduleid`). Teams use both together: the table gets the button, and then one app
gets the same button with a function of its own. Dataverse has no word for that. It goes by the `name` of the rows, which is not the unique name:

```mermaid
flowchart LR
    subgraph rows["Rows with the same name, table and bar"]
        all["Check credit<br/>for every app"]
        own["Check credit<br/>only Sales Hub"]
    end
    own --> sales["Sales Hub<br/>shows only its own version"]
    all --> others["Every other app<br/>shows the one of the table"]
    all -. "left out by the server" .-> sales
```

What was measured about it:

- It works for a button, a whole menu, a group in a menu and a single entry. The place does not matter, but upper and lower case of the name do.
- A version that is `hidden` still takes the place, so the app shows neither. One that is `isdisabled` does not count, and the one of the table comes back.
  The entries of a disabled menu still count, though: they take the place of those of the table, and the app shows neither.
- The version of a menu does not get the entries of the original. Without entries of its own it is empty.

**What the tool makes of it.** The user chooses an app beside the table. The bar, the list and the preview are then the ones of this app, and "Every app" shows
only what all of them share. A button of the table cannot change while an app is open, because that change would reach every app. The user first says which of
the two they mean:

- **"Change it only for …"** makes a copy with the same name and the id of the app in its unique name. A menu is copied with everything the app shows in it;
  what the app already had of its own in there moves along. Conditions and texts are shared parts until somebody changes one of them.
- **"Use the button of the table again"** deletes the copy. With a menu all of its entries go, also what this app had of its own in there before. The window
  says so and names the entries no other app has.

The changes of a draft name the app of a version, because all versions may have the same label. A version that goes away reads as "The button of the table
again" and not as deleted. Deleting a menu of the table also deletes what single apps have in there, and its details name those entries.

An own entry can stand in the menu of an installed solution. Its row may name no app while the menu is for one, and then only this app shows the entry. The
own ribbon does not have the menu, so the tool takes its app from the bar.

A button that finds no free number next to its new neighbours still gives them new ones, whichever app is open. The tool looks at the buttons of all apps then, so
the order stays the same in each of them. Two apps can have the same name, so the tool tells them apart by their ids.

From then on both live on their own: a later change of the one for every app does not arrive in the copy. A new button never gets a name that is still in use
for one app, or it would be hidden there from the start.

The [proof](publishing.md) of a change for every app looks into an app without an own version. When every app has one, nobody can see the change, and the tool
says so.

## Global command bar

The bar at the very top of every app belongs to no table. Its ribbon is the one without a table name, and the tool treats it as a table of its own. On the start
page it stands apart from the tables, under "Without a table". It also holds what somebody has given to all tables, where ids carry the placeholder
`{!EntityLogicalName}`. Dataverse refuses modern commands there, so its buttons are always classic.

## Limits

- A modern command calls one function. Several actions or a URL are for classic ones.
- The bar of a modern button is the one it was added in. For which app it is can be chosen until it is published. A button of the table can get a
  version for one app at any time. Classic buttons are the same in every app.
- A modern button for a subgrid does not show in the lists of the "Related" tab. A classic one does.
- Commands of installed solutions and those for all tables are shown and explained, but cannot be changed.
- Buttons of both kinds cannot stand in the same menu. A new menu can [change its kind](buttons.md#classic-or-modern).

## In the code

| What               | Where                                                                                                                                                                                                                                                                                  |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rows become parts  | [modernCommands.ts](../../tools/command-toolkit/src/core/ribbon/modernCommands.ts), [modernParts.ts](../../tools/command-toolkit/src/core/ribbon/modernParts.ts)                                                                                                                       |
| Parts become rows  | [modernRows.ts](../../tools/command-toolkit/src/core/ribbon/modernRows.ts), [modernRequests.ts](../../tools/command-toolkit/src/core/ribbon/modernRequests.ts)                                                                                                                         |
| Rules and texts    | [modernRules.ts](../../tools/command-toolkit/src/core/ribbon/modernRules.ts), [modernTexts.ts](../../tools/command-toolkit/src/core/ribbon/modernTexts.ts)                                                                                                                             |
| Versions per app   | [appVersions.ts](../../tools/command-toolkit/src/core/ribbon/appVersions.ts)                                                                                                                                                                                                           |
| Global command bar | [wholeApp.ts](../../tools/command-toolkit/src/core/ribbon/wholeApp.ts)                                                                                                                                                                                                                 |
| Tests              | [modernCommands.test.ts](../../tools/command-toolkit/tests/integration/modernCommands.test.ts), [modernPublish.test.ts](../../tools/command-toolkit/tests/integration/modernPublish.test.ts), [appVersions.test.ts](../../tools/command-toolkit/tests/integration/appVersions.test.ts) |
