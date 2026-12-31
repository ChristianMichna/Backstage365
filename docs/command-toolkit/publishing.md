# Publishing

**The problem.** Dataverse reports success for ribbons that are broken and for changes the app never shows. Whoever trusts that looks at an app in which nothing
has changed, and does not know why.

**The idea.** No message of Dataverse counts as success. After sending, the tool looks for the change in the environment, in the solution and in the data the
app downloads. Only what it finds is called published.

```mermaid
flowchart TB
    check["1 Check<br/>rules, table in the solution,<br/>nobody else has published"] --> backup["2 Backup<br/>into the history on this computer"]
    backup --> commands["3 Modern commands<br/>one transaction"]
    commands --> only{"Have only modern commands<br/>changed, and was the<br/>last publish found?"}
    only -- no --> import["4 Import<br/>a solution with only this ribbon"]
    import --> publish["5 Publish the table"]
    publish --> refresh["6 Refresh<br/>import the table without<br/>a word about its ribbon"]
    refresh --> prove
    only -- yes --> prove["7 Prove<br/>environment, solution, app"]
    prove --> v1["proven"]
    prove --> v2["not visible in the app"]
    prove --> v3["missing"]
```

That takes 30 to 60 seconds, and about 10 when only modern commands have changed (measured).

## Nothing is sent before the check is through

The first step changes nothing that could reach the app. It ends with an error when the draft is broken or the table is not in the solution, and with a conflict
when the environment is in a state the tool does not know. It also writes the draft into the solution file and reads it back: the file has to mean the same as
the draft.

A state counts as known when it is the base, the draft, or a draft that was sent earlier without anybody knowing what became of it. The last one matters after a
lost connection: the publish may have arrived late, and the user must be able to go on.

## Only in its own environment

PPTB can give the open window another connection at any time, also while a publish runs, which takes up to a minute. So the tool looks up the connection before
every request of a publish, a read too, and again before it [sends one a second time](../host.md#a-request-that-was-never-sent). Once it is another one, nothing
more is sent: a publish that was sending has failed and says why, and one that was proving reports its changes as missing while the connection stays there,
because what another environment holds proves nothing. The environment may then hold a part of the way, as after any other failure. An upload of an icon and the
adding of a table look up the connection before each of their requests, too.

## A solution of its own

The tool does not import the solution of the user. It builds a tiny one, `cmdkit_transport`, that holds the table without its parts and only the ribbon. So a
publish is as fast as Dataverse can make it, and nothing else of the table is touched. The solution of the user has the table already, and with it the ribbon.
Only the ribbon of the global command bar is a component of its own, which the tool adds to that solution.

## Up to three imports

```mermaid
sequenceDiagram
    participant T as Tool
    participant D as Dataverse
    participant A as Data of the app
    opt a text loses a language
        T->>D: import the draft with plain words for this text
        T->>D: publish the table
        Note over D: an import only adds languages,<br/>so the text has to be gone first
    end
    T->>D: import the draft
    T->>D: publish the table
    Note over D: the environment is right
    Note over A: the app still gets the old copy
    T->>D: import the table without a ribbon
    Note over A: the app takes a new copy
```

The last import looks pointless, because it changes nothing. (For the ribbon of the global command bar it is the full file once more.) It is what makes
Dataverse throw away the copy the app gets. Without it, a publish is done and the app shows the old bar. Both facts were found by measuring, Microsoft documents
neither.

Modern commands go first and in one transaction. If Dataverse refuses one of them, none has arrived and the ribbon stays as it was, too.

## The proof

Every look asks three places. The app is asked six times at once, because its data comes from several servers, and they take over a new state one after the
other. One of them was seen to answer with old texts for 15 to 20 seconds. The user may get any of the answers, so the worst one counts.

```mermaid
flowchart TB
    look["Look at all three places"] --> settled{"Nothing is missing and<br/>six answers agree?"}
    settled -- "no" --> pause["Pause of 2 to 6 seconds"]
    settled -- "yes" --> twice{"Did the look before<br/>say the same?"}
    twice -- "no" --> pause
    pause -- "for about half a minute" --> look
    pause -- "out of time" --> last["The last look is shown.<br/>Without two equal ones the history<br/>does not note a success"]
    twice -- "yes" --> done["The verdict counts"]
```

For every changed part the new form has to be in the data of the app and the old one gone. All other own parts are looked at as well. The three verdicts:

| Verdict      | Meaning                                                                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `proven`     | Every change was found everywhere                                                                                                             |
| `notVisible` | Nothing is missing, but the data of the app cannot show some change, such as a rule nobody uses. Sending the same again proves nothing either |
| `missing`    | A change was not found, or a place could not be read                                                                                          |

## Going back

The history is on the computer of the user: the original from before the first change stays forever, plus the newest 100 versions. An old version goes out
through the same steps as a new draft. The history also remembers which states the app may still show, so that a later publish does not count a leftover as
success.

## What must not break

- A corrupt ribbon is never published. If in doubt, the tool stops.
- An AI cannot publish. Only the user can.
- No export of a solution, because that can take very long.

## In the code

| What                 | Where                                                                                                                                                                                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The steps            | [publish.ts](../../tools/command-toolkit/src/core/ribbon/publish.ts)                                                                                                                                                                          |
| Files for the import | [solutionFile.ts](../../tools/command-toolkit/src/core/ribbon/solutionFile.ts), [solutionPackage.ts](../../tools/command-toolkit/src/core/solutionPackage.ts), [translations.ts](../../tools/command-toolkit/src/core/ribbon/translations.ts) |
| Modern commands      | [modernRequests.ts](../../tools/command-toolkit/src/core/ribbon/modernRequests.ts)                                                                                                                                                            |
| Proof                | [appProof.ts](../../tools/command-toolkit/src/core/ribbon/appProof.ts), [modernProof.ts](../../tools/command-toolkit/src/core/ribbon/modernProof.ts), [facts.ts](../../tools/command-toolkit/src/core/ribbon/facts.ts)                        |
| History              | [history.ts](../../tools/command-toolkit/src/core/ribbon/history.ts)                                                                                                                                                                          |
| Tests                | [publish.test.ts](../../tools/command-toolkit/tests/integration/publish.test.ts), [publishContract.ts](../../tools/command-toolkit/tests/contract/publishContract.ts)                                                                         |
