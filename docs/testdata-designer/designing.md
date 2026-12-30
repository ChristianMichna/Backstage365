# Designing a plan

**The problem.** A plan is changed from many sides: by mouse, keyboard, the command palette, undo, pasted cards, an imported file and an AI. Each could break a
rule, such as two cards that wait for each other.

**The idea.** A plan is plain data, and a small set of pure functions is the only way to change it, apart from the [positions](#where-cards-stand). Whoever
wants something calls the same function and gets a new plan or a reason why not.

```mermaid
flowchart LR
    m["Canvas"] & k["Keyboard"] & p["Palette"] & i["Inspector"] --> c
    c(["commands.ts<br/>connect, setCount, setField …"])
    c -- "new plan" --> s["planStore"]
    c -- "reason" --> n["Notice"]
    s --> u["Up to 100 steps to undo"]
    f["Files, AI, saved collections"] --> r(["Reader checks shape<br/>and the same rules"]) --> s
```

Undo needs no code for a single kind of change: the store keeps the plan from before. A step that changes nothing is not remembered.

## Parts of a plan

| Part          | On the canvas    | In Dataverse                                                                       |
| ------------- | ---------------- | ---------------------------------------------------------------------------------- |
| Card          | Card             | This many records of a table                                                       |
| Existing card | Card with a mark | One record that is there already, or up to 50. It is found by a column and a value |
| Link          | Line             | A lookup                                                                           |
| Many-to-many  | Dotted line      | A row in the table between the two                                                 |
| Participant   | Dash-dot line    | From, To, Cc … of an activity                                                      |

Participants look like lookups to the user and are something else for Dataverse: rows of the table `activityparty` with a number for the role. They are created
in the same request as the activity, because a completed one refuses them.

## Drawing a link

The user can drag from the row of a lookup, then it is clear which one is meant. Dragging from card to card is easier, but two tables may be connected in
several ways:

```mermaid
flowchart TB
    d["Drag from Contact to Account"] --> r{"Metadata of<br/>both read?"}
    r -- no --> w["No link yet"]
    r -- yes --> q{"Free ways<br/>in both directions"}
    q -- none --> why["Says why not:<br/>no lookup, a circle,<br/>linked already"]
    q -- one --> l["Link"]
    q -- several --> ask["Asks: the company of the contact,<br/>or the primary contact of the account?"]
    ask --> l
```

The tool asks and does not guess, because the answer decides which record is created first and how many there are.

The first link of a card to one that creates records means "for each": three contacts linked to two accounts are six. Every further one hands the records out, or
[matches](plan.md#which-parent) when the card reaches the same records through another link.
So adding a second lookup never multiplies the number the user has already seen. When the last "for each" is taken away, the next link takes over, for the same
reason.

## Where cards stand

When a link is drawn, the card with the lookup moves to the right of the card it points to, unless the user has put it somewhere or it stands well already. A
new card made from a lookup is put to the left of the card it was made from. "Tidy up" arranges all of them.

```mermaid
flowchart LR
    a["Links"] --> b["Columns<br/>parents left,<br/>longest way counts"]
    b --> c["Order in a column<br/>4 sweeps against crossings"]
    c --> d["Height<br/>near the linked cards,<br/>nothing overlaps"]
    d --> e["Separate groups below each other,<br/>cards without links last"]
```

- A plan from a record or from an AI has no positions, so it is tidied up at once. Cards the AI has placed stay.
- A copy stands below the original, or where it is pasted, and goes on down until it covers no card.
- The result depends on the plan and not on where each card is now. Only the top left corner of all of them stays. Tidying up twice changes nothing.
- A card moved by hand stays where it is until the user tidies up.
- There is only left to right. Lookups are on the left edge of a card and what points to it arrives on the right one.

## Choosing a record that exists

A card for an existing record offers the values its column has in the environment, the name first. Typing searches. The plan keeps the value and not the id, so it
also runs in another environment, and a value nobody has there yet can be typed.

Disabled users, disabled business units and access teams are not offered, and a run does not find them either, because Dataverse gives them no records. Other
lookups could point to them, but one rule for all is easier to understand.

## Business units

Most people want their test data in a business unit that is there already. A new one changes the hierarchy, and with it the security, of everybody. So a card
for a business unit always stands for an existing one, unless the user has switched on "Allow new business units" under Settings > Advanced.

```mermaid
flowchart TB
    c["Lookup to a business unit"] --> q{"Card linked?"}
    q -- no --> own["The unit of the user<br/>of the run"]
    q -- yes --> n{"New ones allowed<br/>in the settings?"}
    n -- no --> ex["An existing unit,<br/>chosen by its name"]
    n -- yes --> both["An existing or a new one"]
```

The setting belongs to the user and is not part of a plan. A plan from a file, from somebody else or from an AI that would create one has a problem and does not
run, and the AI is told that only the user can change that.

## From a record that exists

"From a record" turns one record into a plan: its values become fixed ones, its lookups become cards for existing records, found by their name, or copies on
request. It goes one level up, not through the whole environment. A copy would not be created without its required lookups, so those are followed one step
further: to the copy of that record when there is one, else to the record that is there. Two copies never need each other. Users, teams, business units and currencies are never copied, because they are how the environment is set up. A record
an earlier run has made is copied without its prefix, as the new run adds its own.

The user searches for the record in its table, by the name or another text column, and sees the ones changed last first. The plan is made from the id of the chosen
one, so two records with the same name are no problem. Dates are copied as they are, because the case somebody wants to repeat may hang on them. A day without a
time comes from Dataverse as midnight of the user's time zone in UTC, which can be the day before. The nearest midnight tells the day,
except in the zones 13 and 14 hours ahead of UTC (New Zealand in summer, Samoa).

## What must not break

- Only the pure functions in `core/plan` change a plan: `commands.ts`, and `layout.ts` for the positions. A rule added to a command must be in `brokenPlanRule`
  too, or a file could bring in what the canvas refuses.
- No circles. Parents are created first, and with a circle there is no first one.
- A card for an existing record has no count, columns, status or lookups of its own. The run reads it and changes none of its columns.

## In the code

| What                     | Where                                                                                                                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Changing a plan          | [commands.ts](../../tools/testdata-designer/src/core/plan/commands.ts), [planStore.ts](../../tools/testdata-designer/src/app/planStore.ts)                                                            |
| What a user allows plans | [rules.ts](../../tools/testdata-designer/src/core/plan/rules.ts)                                                                                                                                      |
| Records to choose from   | [existing.ts](../../tools/testdata-designer/src/core/run/existing.ts), [ExistingValue.tsx](../../tools/testdata-designer/src/ui/components/ExistingValue.tsx)                                         |
| Checks before a run      | [validation.ts](../../tools/testdata-designer/src/core/plan/validation.ts), [warnings.ts](../../tools/testdata-designer/src/core/plan/warnings.ts)                                                    |
| Participants             | [parties.ts](../../tools/testdata-designer/src/core/plan/parties.ts)                                                                                                                                  |
| Layout                   | [layout.ts](../../tools/testdata-designer/src/core/plan/layout.ts)                                                                                                                                    |
| Lines on the canvas      | [linkRoute.ts](../../tools/testdata-designer/src/ui/canvas/linkRoute.ts)                                                                                                                              |
| Plan from a record       | [findRecords.ts](../../tools/testdata-designer/src/core/derive/findRecords.ts), [deriveFromRecord.ts](../../tools/testdata-designer/src/core/derive/deriveFromRecord.ts)                              |
| Tests                    | [linkOptions.test.ts](../../tools/testdata-designer/tests/integration/linkOptions.test.ts), [tidyLayout.property.test.ts](../../tools/testdata-designer/tests/properties/tidyLayout.property.test.ts) |
