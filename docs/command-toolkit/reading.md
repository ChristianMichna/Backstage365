# Reading the bar

**The problem.** The documented way to a command bar, `RetrieveEntityRibbon`, took up to 53 seconds on our environment (measured), and it does not say what the
app makes of it. Users should see the bar at once, know which buttons are their own, and why a button is hidden.

**The idea.** Two questions, two sources. What did somebody customize here? That is in ordinary tables. What does the app draw? That is what the app itself
downloads.

```mermaid
flowchart LR
    subgraph dv["Dataverse"]
        rt[("ribbondiffs<br/>ribboncommands<br/>ribbonrules")]
        am[("appactions<br/>appactionrules")]
        gcm["GetClientMetadata<br/>undocumented"]
    end
    rt -- "unmanaged rows only,<br/>a fraction of a second" --> own["Own ribbon<br/>what can be edited"]
    am -- "modern commands" --> own
    gcm -- "about 1 s per bar" --> bar["Bar of the app<br/>with Microsoft's buttons"]
    own --> draft["Bar with the draft in it"]
    bar --> draft
    draft --> preview["Preview for one situation"]
```

The two sources have different weight. The own ribbon is what gets edited and published, and it comes from documented tables only. `GetClientMetadata` is what
the app asks at its start. Microsoft can change it at any time, so only the picture of the bar and the [proof after publishing](publishing.md) may depend on it.

## A part that cannot be read is an error

An import replaces the whole own ribbon of a table. Whatever is missing in it gets deleted. So the reader never skips anything: an element it does not know, or
a text that is no XML, ends the loading with a message instead of a ribbon with a hole in it.

```mermaid
flowchart LR
    row["Row of the ribbon"] --> known{"Known element<br/>with an id?"}
    known -- yes --> keep["Kept word for word"]
    known -- no --> stop["Error, the table cannot be edited"]
    stop -.-> why["Leaving it out would delete it<br/>with the next publish"]
```

## The preview

The data of the app holds buttons and rules, but not the answers to the rules. The preview works those out for a situation the user picks: which bar, a new or
an existing record, how many rows are selected, which record, which user, which screen.

```mermaid
flowchart TB
    rule["Check of a rule"] --> kind{"Can the tool know?"}
    kind -- "selection, form state,<br/>status, table, app" --> calc["Works it out"]
    kind -- "value of a record" --> rec["Reads the chosen record"]
    kind -- "privilege" --> rights["Reads the rights of the chosen user"]
    kind -- "JavaScript function" --> ass["Cannot know"]
    calc --> yn["yes or no"]
    rec --> yn
    rights --> yn
    rec & rights -- "none chosen,<br/>or not certain" --> a
    ass --> a["assumed, and marked as such"]
    yn --> all{"All checks<br/>of the button"}
    a --> all
    all -- "one says no" --> hidden["Hidden, with the reason"]
    all -- "none says no, some assumed" --> maybe["Probably visible, and the user<br/>can say that it is not met"]
    all -- "all say yes" --> shown["Shown"]
```

At the very top of the app and in a subgrid some checks are about the page around the bar, which the tool does not know. They are assumed too.

The status of a record needs no record: on the form, "existing record" stands for an active one, and "inactive record" for one that is not. Which
number an inactive one has differs from table to table, so a rule that asks for such a number stays assumed. In some tables an open record can have several, such
as a scheduled appointment. The tool then assumes the answer for an existing record, too.

The answer has three values on purpose. A tool that says "visible" where it only guesses is worse than one that says it guesses. So a button that shows only
as long as an assumption holds is "probably visible".

With "Show hidden" the bar holds every button in its place, the ones nobody sees with a dashed border and the reason as their tooltip. A menu that is
hidden itself opens then, too. Below the bar stay only the own buttons that are in none of the lists in sight: entries of a closed menu, and buttons the app
does not have at all.

"3+" selected records are three for the rules. Two are a situation of their own, because a rule may ask for exactly two.

Much of what the app does is not in any rule and was found by watching the real app:

- With a row selected, it hides commands that have no rule about the selection.
- A menu is hidden when all its entries are hidden for everybody. Entries that only miss a condition do not hide it.
- Only the sequence of the button itself decides about its place. The one of its action does not. With the same number, own buttons stand behind Microsoft's,
  among own ones the sequence of the action decides after all, and modern commands stand before all of them.
- The rules `Mscrm.HideOnModern` and `Mscrm.HideOnCommandBar` keep a button out of the data of the app altogether.
- Dataverse adds the rule `Mscrm.OutlookRenderTypeWeb` to every command, and `Mscrm.GlobalTab` at the very top. They are always met, and no ribbon has to name
  them. So the tool leaves them out, and a button of Microsoft has as many conditions before the first change as after it.
- Some of Microsoft's scripts and features said no in every try. They are in a list in the code, because without it the preview would show buttons nobody has.

`tests/fixtures/realApp.json` holds what the real app showed in many situations, and the preview has to give the same. Whoever changes a rule of the preview
needs a new look into the real app, not only a green test.

## Limits

- A JavaScript rule is never run. The [trial run](trial-run.md) shows what it really answers.
- Modern commands are missing in the answer of `GetClientMetadata` as long as no app is named, so the tool adds them from their own tables.

## In the code

| What                     | Where                                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Own ribbon               | [ownRibbon.ts](../../tools/command-toolkit/src/core/ribbon/ownRibbon.ts), [modernCommands.ts](../../tools/command-toolkit/src/core/ribbon/modernCommands.ts) |
| Bar of the app           | [appBar.ts](../../tools/command-toolkit/src/core/ribbon/appBar.ts)                                                                                           |
| Bar with the draft in it | [draftBar.ts](../../tools/command-toolkit/src/core/ribbon/draftBar.ts), [barOrder.ts](../../tools/command-toolkit/src/core/ribbon/barOrder.ts)               |
| Preview                  | [preview.ts](../../tools/command-toolkit/src/core/ribbon/preview.ts), [conditions.ts](../../tools/command-toolkit/src/core/ribbon/conditions.ts)             |
| Records and rights       | [records.ts](../../tools/command-toolkit/src/core/records.ts), [rights.ts](../../tools/command-toolkit/src/core/rights.ts)                                   |
| Tests                    | [preview.test.ts](../../tools/command-toolkit/tests/integration/preview.test.ts), [realApp.json](../../tools/command-toolkit/tests/fixtures/realApp.json)    |
