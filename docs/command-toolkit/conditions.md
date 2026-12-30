# Conditions

When a button appears is decided by the rules of its command. In the ribbon there are some fifty kinds of them in two groups, and the same question can often be
asked in several ways.

**The idea.** The user says what must be true. The tool picks the rule, the group and the way to write it.

## From a question to a rule

```mermaid
flowchart LR
    d["What the user wants<br/>for example: at least one row selected"] --> kind{"Which rules<br/>can ask that?"}
    kind --> type["Group that allows<br/>all of it"]
    type --> share{"Do other buttons<br/>have this rule?"}
    share -- "no, or the user<br/>wants it for all" --> change["The rule changes"]
    share -- "yes" --> copy["This button gets<br/>a rule of its own"]
    share -- "it belongs to Microsoft or<br/>an installed solution" --> copy
```

| Question                | Written as            | Possible groups      | Example                            |
| ----------------------- | --------------------- | -------------------- | ---------------------------------- |
| State of the form       | `FormStateRule`       | display, then enable | The record is new                  |
| Selected rows           | `SelectionCountRule`  | enable               | At least 1 row                     |
| Value of a column       | `ValueRule`           | enable, then display | Status is "Active"                 |
| Privilege on the table  | `EntityPrivilegeRule` | display              | The user may delete contacts       |
| Privilege on the record | `RecordPrivilegeRule` | enable               | The user may edit this very record |
| Own function            | `CustomRule`          | enable               | A function returns true            |

The window calls the groups by what they mean: "Belongs here" for display rules and "Possible right now" for enable rules. For today's app both do the same,
they hide the button. The difference only decides which kinds of rules are allowed there, so the tool chooses the group and nobody has to know it.

## And, or, not

All conditions of a button must hold. For "one of them is enough" the ribbon has the `OrRule`, and "not" is the attribute `InvertResult`. Both are among the
features for experts, with one exception: that a column must not have a value is a usual question, so everybody can choose between "equals" and "does not equal".

```mermaid
flowchart TB
    b["Button appears"] --> and{{"all of them"}}
    and --> c1["Selected rows: at least 1"]
    and --> c2{{"one is enough<br/>OrRule"}}
    c2 --> c3["Status is Active"]
    c2 --> c4["Not: record is new<br/>InvertResult"]
```

An `OrRule` stands in one group, so everything in it has to be allowed there. That is why a privilege on the table cannot be combined with a function: one needs
the display group, the other one the enable group. The window then does not offer it.

## No answer

A column may be empty or not on the form, and a function may fail. What counts then is a setting of the rule, `Default`. Left out it means yes, and it is
inverted together with the answer. New conditions of the tool count as not met then. Only "does not equal" counts as met, because an empty column has another
value, too. For "is not empty" an empty column is an answer, so there this only counts while the column is not on the form or in the view. Experts can change that with a plain question, "met" or "not met", and the tool works out what to write. In a ribbon from elsewhere, `Default` is
often missing. Then a typing error in the name of a function shows the button to everybody.

The app only knows the value of a column that is on the open form or in the view. The tool looks that up and says on which forms and in which views the column
is missing. `statecode` is the exception, the app always has it.

## Which conditions can be taken over

The picker also offers the conditions that other buttons of the same bar have. Of Microsoft's rules it shows only those that make sense for any button: a single
question about the form state, the selection, a privilege without a table, or the relationship. Rules that mean the same are shown once, the most used first. A
modern button is offered none of Microsoft's, because it cannot name a rule of the ribbon.

## What the app does and no rule says

- As soon as a row is selected, the app hides every button without a rule about the selection. "Any number of rows" keeps it visible.
- The app looks at the rules when it draws the bar. When somebody types into the form, the bar follows only after saving, or when a script asks for it with
  `refreshRibbon`.
- Of a rule about a record and one about its table without a depth the app gets the same. So the tool treats them as the same, too.

Which checks the preview can answer and which it only assumes is on the page [Reading the bar](reading.md#the-preview).

## What must not break

- **Rules of Microsoft never change.** A button that shall go by another one gets a rule of its own.
- **What the tool cannot express stays as it is written.** A rule with more in it than the editor shows is shown in words, but it cannot be edited, so that
  nothing gets lost.
- When a rule changes, everything else it says stays, in the way it was written.

## In the code

| What                        | Where                                                                                                                                                           |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reading rules, both kinds   | [conditions.ts](../../tools/command-toolkit/src/core/ribbon/conditions.ts)                                                                                      |
| Writing and changing them   | [conditionEditing.ts](../../tools/command-toolkit/src/core/ribbon/conditionEditing.ts)                                                                          |
| Conditions of other buttons | [offers.ts](../../tools/command-toolkit/src/core/ribbon/offers.ts)                                                                                              |
| Columns on forms and views  | [screens.ts](../../tools/command-toolkit/src/core/screens.ts)                                                                                                   |
| Tests                       | [conditions.test.ts](../../tools/command-toolkit/tests/integration/conditions.test.ts), [realApp.json](../../tools/command-toolkit/tests/fixtures/realApp.json) |
