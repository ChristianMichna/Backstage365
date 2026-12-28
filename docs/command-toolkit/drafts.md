# Drafts

**The problem.** There are two kinds of buttons. Classic ones are XML in the ribbon of a table. Modern ones are rows in the table `appaction`. A user sees one
bar and wants to edit one bar. And the most wanted change is one to a button that belongs to neither, because it is Microsoft's.

**The idea.** One model for everything: a draft is a list of parts, each an XML element with an id. Modern commands are translated into the same elements and
carry a mark. Edits are functions that take a ribbon and return a new one.

```mermaid
flowchart LR
    xml["Ribbon XML"] --> parts
    rows["Rows of appaction"] -- "translated,<br/>marked with modern" --> parts
    parts["Parts<br/>CustomAction, CommandDefinition,<br/>EnableRule, LocLabel …"] --> edit["Edits, preview, check,<br/>comparison, history"]
    edit -- "without the mark" --> imp["Import of a solution"]
    edit -- "with the mark" --> tx["Changes of rows<br/>in one transaction"]
```

So moving, renaming, deleting, undoing and comparing exist once. Only publishing takes the two kinds apart again. What a row has and the ribbon has no word for
stays on the element under its own name, so that a deleted button can come back whole.

A classic command never gets a rule of a modern one, nor the other way round.

## Editing a button of Microsoft

Microsoft's buttons cannot be changed. But the ribbon can write a button once more with the same id, and then the new one counts. The tool copies the original
as the app has it, and from then on it can be edited like an own one.

A click on such a button in the list or in the preview opens it as a chain among the own ones. The window already draws the copy, but the draft knows nothing
about it: nothing is there to publish, and the chain goes when the user picks another button. Every edit names the button as it is called in the copy. When the
draft does not have that button yet, the edit starts from the draft with the copy in it, so that the copy and the first change are one step to undo. A change
that leaves everything as it is leaves no copy behind.

```mermaid
flowchart TB
    o["Deactivate, by Microsoft"] -- "click" --> open["Open chain<br/>only in the window"]
    open -- "first change" --> where{"What does<br/>the user do?"}
    where -- "edits it where it is" --> inplace["CustomAction with<br/>Location = id of the button.<br/>It takes the place of the original."]
    where -- "moves it" --> moved["CustomAction at the new place<br/>+ HideCustomAction for the old one"]
    inplace --> own["Own version<br/>same id, everything can change"]
    moved --> own
    own -- "back to the original" --> gone["The parts are removed.<br/>Microsoft's button is there again."]
```

The price is told to the user: later changes of Microsoft to the original do not arrive in the copy. A part that only
gives a button another icon, as earlier versions of the tool and the AI write it, does not count as an own version.

## Whose change is it?

A draft keeps the state it was made from. Both together answer three questions without asking anybody.

```mermaid
flowchart LR
    base["Base<br/>as it was loaded"] -- "difference" --> mine["What I have changed"]
    draft["Draft"] --> mine
    base -- "difference" --> theirs["What others have changed"]
    now["Environment now"] --> theirs
    mine --> groups["Grouped by button:<br/>text, icon, place, condition, click"]
    theirs --> conflict["Conflict before publishing"]
```

- Whoever puts their own changes on top of what others have published comes back to the review, because what goes out now is new. Only when nothing is left to
  publish does the window go back to the buttons.
- Two states are the same when they mean the same. The order of attributes, spaces and comments do not count, because they mean nothing.
- The changes are shown by button. Every changed part is in exactly one group, so nothing goes out without being named.
- The draft is on the computer of the user, for each environment and table. An AI reads it too, so that its proposals build on what the user has begun.

## The comparison as XML

The review, the history, a proposal of the AI and a conflict show two states with the same view. It writes both the same way, one element per line, and compares
them part by part, not line by line over the whole file. Dataverse gives the parts back in any order, so a part that only stands somewhere else is no change.

"Only changes" shows the changed parts under the name of their button and says how many lines are left out. "Full XML" shows everything the table has of its own,
in the order of the file. What Microsoft delivers is in neither, because a RibbonDiffXml only holds what differs from it. Modern buttons stand below under a
heading of their own: the user has to see them, but they are no part of the file.

## The check

Dataverse accepts most broken ribbons without an error, and only the app shows later that something is wrong. So the tool checks everything itself, while the
user edits and again before anything is sent.

| Check                | What it finds                                                                                            |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| Schema               | Everything Microsoft's schema files forbid. They are compiled into `ribbonSchema.json`                   |
| Names                | A command, rule, place, label, web resource or JavaScript function that is nowhere                       |
| Duplicates           | An id twice in the same bar                                                                              |
| Order of the actions | An action worked off before the one that creates its place. Dataverse drops it without a word (measured) |
| Global command bar   | A part of the ribbon for all tables that is gone while tables still use it                               |

## Limits

- The tool shows that a click or the visibility of a modern command goes by a Power Fx formula. It cannot read what the formula says, and it writes none. A link
  leads to Microsoft's designer.
- Buttons of both kinds cannot stand in the same menu. A new menu can [change its kind](buttons.md#classic-or-modern).
- JavaScript functions are looked for as words in the scripts. A name that is only put together while the script runs is not found.

## In the code

| What                        | Where                                                                                                                                                                                                                                                                                               |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Classic and modern as parts | [ownRibbon.ts](../../tools/command-toolkit/src/core/ribbon/ownRibbon.ts), [modernParts.ts](../../tools/command-toolkit/src/core/ribbon/modernParts.ts), [modernRows.ts](../../tools/command-toolkit/src/core/ribbon/modernRows.ts)                                                                  |
| Edits                       | [editing.ts](../../tools/command-toolkit/src/core/ribbon/editing.ts), [placing.ts](../../tools/command-toolkit/src/core/ribbon/placing.ts), [conditionEditing.ts](../../tools/command-toolkit/src/core/ribbon/conditionEditing.ts)                                                                  |
| Buttons of Microsoft        | [movingOriginals.ts](../../tools/command-toolkit/src/core/ribbon/movingOriginals.ts), [hiding.ts](../../tools/command-toolkit/src/core/ribbon/hiding.ts), [restyling.ts](../../tools/command-toolkit/src/core/ribbon/restyling.ts), [useOpened.ts](../../tools/command-toolkit/src/ui/useOpened.ts) |
| Differences                 | [ribbonChanges.ts](../../tools/command-toolkit/src/core/ribbon/ribbonChanges.ts), [changeGroups.ts](../../tools/command-toolkit/src/core/ribbon/changeGroups.ts), [ribbonDiff.ts](../../tools/command-toolkit/src/core/ribbon/ribbonDiff.ts)                                                        |
| Check                       | [check.ts](../../tools/command-toolkit/src/core/ribbon/check.ts), [schema.ts](../../tools/command-toolkit/src/core/ribbon/schema.ts), [surroundings.ts](../../tools/command-toolkit/src/core/ribbon/surroundings.ts)                                                                                |
| Tests                       | [movingOriginals.test.ts](../../tools/command-toolkit/tests/integration/movingOriginals.test.ts), [brokenRibbon.test.ts](../../tools/command-toolkit/tests/properties/brokenRibbon.test.ts)                                                                                                         |
