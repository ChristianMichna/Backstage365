# Values

**The problem.** Dataverse refuses a record for one wrong value. Filling in every column by hand is what the tool should save, but test data that is only random
does not test what the user has in mind.

**The idea.** Fill in as little as possible. Required columns get a sensible value from their metadata, the others stay empty. Whoever wants more types it into
one box, which takes plain texts and a few short forms.

## Where a value comes from

```mermaid
flowchart TB
    c["Column of a card"] --> s{"Has the user set it?"}
    s -- yes --> set["This setting"]
    s -- no --> e{"Test limits on, and<br/>the column has limits to try?"}
    e -- yes --> edge["Next value from the<br/>limits of the column"]
    e -- no --> r{"Required, put on the card,<br/>or the column for the run prefix?"}
    r -- yes --> g["Sensible value<br/>from the metadata"]
    r -- no --> empty["Left out"]
```

A sensible value fits the type, the length, the range and the options. The name of a column helps with texts: something with "city" gets a city. No rule looks
for a certain table, so the tables of a customer work as well as those of Microsoft. A name column that says nothing gets the name of the card and a number, such
as "Order 4", and cards with the same name go on counting. A mail address is made of the first and last name of its record. When a card has the same name twice, the later address gets the number of the
record.

## A lookup that is left empty

An optional lookup stays empty. A required one needs a card, or the plan has a problem, with these two exceptions. The owner is never asked for, because
Dataverse fills it in.

| Required lookup that can only point to | Is filled with                                             |
| -------------------------------------- | ---------------------------------------------------------- |
| a business unit                        | The business unit of the user of the run                   |
| a user                                 | The user of the run, such as for "Administrator" of a team |

The forms of Dynamics fill in the business unit too, so nobody expects to be asked. The Web API does not: it [refuses](../dataverse.md#records) a business unit
without the unit above it. So the run asks Dataverse once who the user is, before it creates anything, and writes the lookup itself. When the run acts as
another user, it is that one. A linked card for [another business unit](designing.md#business-units) or user always wins, and the [code export](code-export.md)
looks the user up when the code runs.

## The box

| Typed                           | Column             | Meaning                                                                              |
| ------------------------------- | ------------------ | ------------------------------------------------------------------------------------ |
| `Müller`                        | any                | Always this value. A single choice is picked from its options                        |
| `Case {n} of {customerid.name}` | text               | Number of the record, and a value of a record it points to                           |
| `Hello {firstname}`             | text               | Another column of the same record. `{{firstname}}` stays as it is                    |
| `Open \| Won*3 \| Lost`         | text, number, date | One of them, Won three times as often. For a choice only from a file or an AI        |
| `seq(100, 5)`                   | number             | 100, 105, 110 …                                                                      |
| `range(10, 99)`                 | number             | By chance in between                                                                 |
| `12.5`, `12,5`                  | number             | The same number. `1,500` and `1.500` are refused: each can mean two numbers          |
| `today+14d`, `now-2h`           | date               | Relative to the day of the run, with `h`, `d`, `w`, `m` and `y`                      |
| `range(today-30d, today)`       | date               | By chance in between. `, spread` hands them out evenly, `, weekdays` avoids weekends |
| `faker(city)`                   | text               | Made up: names, companies, addresses, words                                          |
| `file(png)`                     | picture, text      | A small file that is really valid. Also `txt`, `csv` and `pdf` for a text column     |

A text that looks like a form of another type of column, such as `seq(1)` in a text, stays a text. What does not fit is a problem in the tab "Problems" before
the run, with the card and the column.

Nobody has to know these forms. The box is the same on the selected card, in the inspector and in the tab "Columns", and it helps depending on the column:

| Column          | Help                                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Text, number    | A list of the forms with an example of each. Only what the column takes is in it                                               |
| Date            | A calendar, with the time in UTC when the column has one, and days counted from the run. A day typed without a time gets 12:00 |
| Several choices | A list to tick                                                                                                                 |
| Picture         | A list with the sample picture                                                                                                 |
| Several lines   | The box grows, and Enter starts a new line                                                                                     |

The list and the calendar only write a text into the box, the same one a user could type, and every suggestion is checked with the reader of the box before it is
shown. Several choices and pictures have no box: what is ticked or picked is the setting itself.

## One record that is different

A card describes all of its records with one rule per column. A test often needs the one that is different: the fourth order over the limit, the sixth canceled.
Without help that is a card of its own for each. So the data preview takes values too, and what is typed there counts for one record.

```mermaid
flowchart LR
    card["Card<br/>one rule per column"] --> draw["Value of every record"]
    draw --> own{"Has the record<br/>its own?"}
    own -- no --> v["Value of the card"]
    own -- yes --> o["Own value"]
    v --> prefix["Run prefix"]
    o --> prefix
    prefix --> use["Preview, run, code"]
```

The value of the card is made first and then replaced. That is why the other records keep theirs, whatever is changed beside them, and why "New values" leaves the
own ones alone. A status works the same way, and its steps are sent only for the records that need them.

Own values are kept by the number of the record. When the card creates fewer records for a while, the ones beyond wait and count again later. A column that only one
record has a value for is put on the card, so that the others have one too and the card can say that they differ. Taking the column off the card drops the own values.

### Rows from Excel

Copied rows are texts with tabs. Three rules keep them from landing in the wrong place without a word:

- When most cells of the first row name a column, by its label or its logical name, the row is the header. Otherwise the cells go to the right and down from where they
  were pasted. A first row that names a column without being the header is said, too.
- What is not taken is said: cells the column does not take, columns the table does not have, rows beyond the records of the card. A card with a count of its own
  grows to hold all rows. One that creates its records for each record of another card does not, because its number has another reason.
- "Paste from Excel" begins behind the last record with values of its own, so that a list never takes the place of what was set by hand. The user can name another
  first record, and the dialog says whose values that overwrites. Ctrl+V in a cell begins at that cell.

An empty cell leaves the record as the card has it. A cell holds a value, never a form of the box above. Numbers and dates are read the way people in different
countries write them, but only when they can mean one thing:

| Text                               | Is                                                                |
| ---------------------------------- | ----------------------------------------------------------------- |
| `1500`, `99,5`, `1.500,00 €`       | A number                                                          |
| `1.500`, `1,500`                   | 1500 in a column of whole numbers, elsewhere refused: 1500 or 1.5 |
| `31.12.2026`, `12/31/2026 2:30 PM` | A date                                                            |
| `03/04/2026`                       | Refused: in March or in April                                     |
| `Yes`, `ja`, `x`, `0`              | Yes or no                                                         |
| `Won`, `Closed: Won`               | A choice or a status, by its labels                               |

## A text that uses other columns

A column in braces is made first, whatever the order of the columns, and it can itself be a text that uses others. A choice or yes/no puts its label into the
text, not the number that is stored: the same label the tool shows, whatever the language of the invented names. Three things are a problem before the run: a
column the table does not have, one the card leaves empty, and two columns that need each other. Double braces are text and stay double, because mail templates
are written like that. A mail address does not use a name that itself uses the address.

## Nobody gets mail

Test records can start real automation. That is why invented addresses lead nowhere: mail and web addresses end in `example.invalid`, a domain that is reserved
for this, and phone numbers are from the ranges the authorities keep for films and books. When such an address is too long for its column, it is shortened
before the domain or left out, because a cut one could belong to somebody. One gap is known: with extreme values, a phone number is cut when its column is
shorter than 13 characters.

## Extreme values

With the switch "Test limits" the records go through the limits of every column that has no setting:

| Type              | Values                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Text              | As long as allowed, one character, other alphabets, emoji, blanks at both ends, characters that have a meaning in HTML and SQL |
| Number            | Smallest, largest, zero and next to zero                                                                                       |
| Date              | 1900-01-01, 2024-02-29, 2999-12-31                                                                                             |
| Choice, yes or no | Every option                                                                                                                   |
| Several choices   | All of them, only the first, only the last                                                                                     |
| Any               | Also empty, when it is not required                                                                                            |

There is no chance in it: record 1 takes the first value, record 2 the second, and after the last it starts again. So a failure can be repeated. Optional
columns that hold internal codes are left out. These are columns on no form, deprecated ones, and numbers for time zone or language. Dataverse refuses
everything that is not in its own list there.

## What must not break

- **An address never reaches a person.** A new kind of address needs a reserved range.
- **The same seed and time give the same value**, see [Chance that repeats](plan.md#chance-that-repeats). So no `Math.random()` and no clock in `core/generate`.
- **The run prefix is added last** and the text is cut to leave room for it. Without the prefix the [cleanup](cleanup.md) does not find the record.
- A text takes the value of another column or of a parent without its prefix, otherwise a chain would collect one after the other.

## In the code

| What                  | Where                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reading the box       | [fieldSyntax.ts](../../tools/testdata-designer/src/core/plan/fieldSyntax.ts), [relativeDate.ts](../../tools/testdata-designer/src/core/plan/relativeDate.ts)                                                                                                                                                                                                                                                                                                                                      |
| Help for the box      | [FieldValue.tsx](../../tools/testdata-designer/src/ui/components/FieldValue.tsx), [valueSuggestions.ts](../../tools/testdata-designer/src/ui/valueSuggestions.ts)                                                                                                                                                                                                                                                                                                                                 |
| Order of the sources  | [preview.ts](../../tools/testdata-designer/src/core/generate/preview.ts)                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Single records        | [records.ts](../../tools/testdata-designer/src/core/plan/records.ts), [RecordGrid.tsx](../../tools/testdata-designer/src/ui/components/RecordGrid.tsx)                                                                                                                                                                                                                                                                                                                                            |
| Rows from Excel       | [pasteRecords.ts](../../tools/testdata-designer/src/core/plan/pasteRecords.ts), [cellText.ts](../../tools/testdata-designer/src/core/plan/cellText.ts)                                                                                                                                                                                                                                                                                                                                            |
| Settings and defaults | [setting.ts](../../tools/testdata-designer/src/core/generate/setting.ts), [values.ts](../../tools/testdata-designer/src/core/generate/values.ts)                                                                                                                                                                                                                                                                                                                                                  |
| Extreme values        | [edgeValues.ts](../../tools/testdata-designer/src/core/generate/edgeValues.ts)                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Empty lookups         | [columns.ts](../../tools/testdata-designer/src/core/metadata/columns.ts), [ownRecords.ts](../../tools/testdata-designer/src/core/run/ownRecords.ts)                                                                                                                                                                                                                                                                                                                                               |
| Files                 | [sampleFile.ts](../../tools/testdata-designer/src/core/plan/sampleFile.ts)                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Tests                 | [ownValues.test.ts](../../tools/testdata-designer/tests/integration/ownValues.test.ts), [fieldGenerators.test.ts](../../tools/testdata-designer/tests/integration/fieldGenerators.test.ts), [recordValues.test.ts](../../tools/testdata-designer/tests/integration/recordValues.test.ts), [pasteRecords.test.ts](../../tools/testdata-designer/tests/integration/pasteRecords.test.ts), [generators.property.test.ts](../../tools/testdata-designer/tests/properties/generators.property.test.ts) |
