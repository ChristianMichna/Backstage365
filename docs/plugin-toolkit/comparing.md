# Comparing and checking

Two features that use the build and the recordings for more than looking at one run.

## Comparing two runs

**The problem.** After a correction the result is different. But where did the runs go different ways, and because of what? The lines have moved, new records have new ids, and
so nearly every text differs.

**The idea.** First find which lines of the two builds are the same line. Then walk through both recordings side by side until they part.

```mermaid
flowchart TB
    src["Both sources"] --> match["Match the lines<br/>as many equal ones as possible, in order"]
    match --> walk
    recs["Both recordings"] --> names["Give new records a name<br/>new record 1, new record 2"] --> walk
    walk["Walk in step"] --> q{"Same line<br/>in both?"}
    q -- "yes" --> values["Note variables with another value"] --> walk
    q -- "a changed line,<br/>only one side has it" --> pass["Pass it over and count it"] --> walk
    q -- "no" --> part["Here they part"]
    recs --> calls["Pair the calls of the environment<br/>equal ones first, then alike ones"]
```

- The matching is the one of a diff (longest common subsequence). Above 36 million pairs it only takes the equal beginning and end, so that nobody waits.
- Ids of records the code has created are different in every run. In both runs the records that belong together get the same name, so that a text with an id in it can be the
  same.
- The place where the runs part is usually the line after the cause: a variable had another value shortly before. That is why those are listed up to there.

Saved inputs with a result are checked with the same trick: names stand for the ids and dates that are different in every run.

## Names in the code that the environment does not have

**The problem.** `new Entity("acount")` compiles. The mistake shows up when that line runs.

**The idea.** The helper follows the values through the compiled code without running it. It knows that `new Entity("task")` is a record of `task`, so in
`record["subject"]` the text is a column of `task`, also after the record has gone through variables.

```mermaid
flowchart LR
    il["IL of the build"] --> flow["Follow each value<br/>what is it, and of which table?"]
    fetch["FetchXML in texts"] --> flow
    early["Early-bound classes"] --> flow
    flow --> found["Tables and columns<br/>with method and line"]
    found --> ask["Ask the environment<br/>30 names per question,<br/>8 questions at a time"]
    ask --> wrong["Unknown names,<br/>with the one that is spelled almost the same"]
```

Where the code does not tell the table of a column, the tool only reports it when no table at all has such a column. It rather misses a mistake than reports a wrong one. Names that are put together
while the code runs, and names in late-bound LINQ, cannot be seen.

## In the code

| What                     | Where                                                                                                                                          |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Comparing                | [compare.ts](../../tools/plugin-toolkit/src/core/compare.ts), [matching.ts](../../tools/plugin-toolkit/src/core/matching.ts)                   |
| Saved inputs and results | [cases.ts](../../tools/plugin-toolkit/src/core/cases.ts), [outcome.ts](../../tools/plugin-toolkit/src/core/outcome.ts)                         |
| Finding the names        | [NameFinder.cs](../../tools/plugin-toolkit/helper/Helper/NameFinder.cs)                                                                        |
| Asking the environment   | [names.ts](../../tools/plugin-toolkit/src/core/names.ts)                                                                                       |
| Tests                    | [NameTests.cs](../../tools/plugin-toolkit/helper/Tests/NameTests.cs), [Samples/Corrected](../../tools/plugin-toolkit/helper/Samples/Corrected) |
