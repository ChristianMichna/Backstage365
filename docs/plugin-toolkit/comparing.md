# Comparing and checking

Two features that use the build and the recordings for more than looking at one run.

## Comparing two runs

**The problem.** After a correction the result is different. But where did the runs go different ways, and because of what? The lines have moved, new records
have new ids, and so nearly every text differs.

**The idea.** First find which lines of the two builds are the same line. Then walk through both recordings side by side until they part.

```mermaid
flowchart TB
    src["Both sources"] --> match["Match the lines<br/>first those that are there only once,<br/>then equal neighbours"]
    match --> walk
    recs["Both recordings"] --> calls["Pair the calls of the environment<br/>equal ones first, then alike ones"]
    match --> calls
    calls --> names["Give the new records of a pair<br/>the same name: new record 1, 2 …"] --> walk
    walk["Walk in step"] --> q{"Same line<br/>in both?"}
    q -- "yes" --> values["Note variables with another value"] --> walk
    q -- "a changed line,<br/>only one side has it" --> pass["Pass it over and count it"] --> walk
    q -- "no" --> part["Here they part"]
```

- Lines that occur once in both sources are matched like in a diff (longest common subsequence). From there the matching spreads to equal lines above and below.
  A lonely brace could be the one of any block, so it never starts a match. Above 36 million pairs it only takes the equal beginning and end, so that nobody
  waits.
- A helper before 1.0.0.17 noted what an `async` method does behind an `await` as a new call. When a later run of a newer helper is compared with it, both count as the one call, so
  updating the helper does not make two runs part.
- Ids of records the code has created are different in every run. In both runs the records that belong together get the same name, so that a text with an id in
  it can be the same.
- The place where the runs part is usually the line after the cause: a variable had another value shortly before. That is why those are listed up to there.

## What is expected of saved inputs

- **The result of a run** has to come out again as a whole: outputs, changes of the `Target` and calls that write. It uses the same trick, names stand for the
  ids and dates that are different in every run.
- **What the user has entered** is only a list, and what is missing there is not checked. The recording writes a text with quotes and a number with zeros at the
  end. The user does not know that, so such differences do not count. A date the user has entered does count: next to the names, the result of a run keeps what
  really stood there. A value is compared either with the names or with what stood there, never half and half. So whoever corrects one of two dates in a value
  has to enter the other one too.
- **An error the user has entered** has to be a part of the message, because the rest of it often holds names and numbers.

## Names in the code that the environment does not have

**The problem.** `new Entity("acount")` compiles. The mistake shows up only when the record is sent to Dataverse.

**The idea.** The helper follows the values through the compiled code without running it. It knows that `new Entity("task")` is a record of `task`, so in
`record["subject"]` the text is a column of `task`, also after the record has gone through variables.

```mermaid
flowchart LR
    il["IL of the build"] --> flow["Follow each value<br/>what is it, and of which table?"]
    fetch["FetchXML in texts"] --> flow
    early["Early-bound classes"] --> flow
    flow --> found["Tables and columns<br/>with method and line"]
    found --> ask["Ask the environment<br/>all tables, the columns of each used one,<br/>and names without a table"]
    ask --> wrong["Unknown names,<br/>with the one that is spelled almost the same"]
```

Where the code does not tell the table of a column, the tool only reports it when no table at all has such a column. It rather misses a mistake than reports a
wrong one. Names that are put together while the code runs, and names in late-bound LINQ, cannot be seen.

## In the code

| What                     | Where                                                                                                                                                                              |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Comparing                | [compare.ts](../../tools/plugin-toolkit/src/core/compare.ts), [matching.ts](../../tools/plugin-toolkit/src/core/matching.ts)                                                       |
| Saved inputs and results | [cases.ts](../../tools/plugin-toolkit/src/core/cases.ts), [outcome.ts](../../tools/plugin-toolkit/src/core/outcome.ts), [wanted.ts](../../tools/plugin-toolkit/src/core/wanted.ts) |
| Finding the names        | [NameFinder.cs](../../tools/plugin-toolkit/helper/Helper/NameFinder.cs)                                                                                                            |
| Asking the environment   | [names.ts](../../tools/plugin-toolkit/src/core/names.ts)                                                                                                                           |
| Tests                    | [NameTests.cs](../../tools/plugin-toolkit/helper/Tests/NameTests.cs), [Samples/Corrected](../../tools/plugin-toolkit/helper/Samples/Corrected)                                     |
