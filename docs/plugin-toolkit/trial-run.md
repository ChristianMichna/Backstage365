# Trial run

**The problem.** To try a plug-in, a developer normally registers it, sets off the right change, reads a log and cleans up. Local tests avoid that, but only
against a made-up Dataverse. This tool runs the build that lies on the disk in the real sandbox, with real data, without registering it, and nothing of it
stays.

**The idea.** Dataverse runs every Custom API in a database transaction and rolls that back when the plug-in behind it fails. So the tool brings one plug-in of
its own into the environment, the helper. The build of the user travels to it as a parameter. The helper loads it, runs it and then fails on purpose. The answer
travels in the error.

```mermaid
sequenceDiagram
    autonumber
    participant W as Window
    participant D as Dataverse
    participant H as Helper in the sandbox
    participant C as Code of the user
    W->>W: read the newest DLL, PDB and dependencies from the disk
    W->>D: plugkit_Run with all of it in one text
    activate D
    Note over D: a transaction begins
    D->>H: Execute
    H->>H: weave the recorder in, load the build
    H->>C: Execute, with the real services
    C->>D: Create, Update, Retrieve
    D-->>C: real answers
    C-->>H: done, or an exception
    H--xD: exception "PTK1:" + packed recording
    Note over D: rolled back
    D-->>W: an error with that text
    deactivate D
    W->>W: find PTK1 in the text and unpack it
```

A failed run and a good one therefore look the same to Dataverse. What came of the code stands in the recording.

## Why the answer has to be an error

Only an exception that leaves the plug-in makes Dataverse roll back everything, including what other plug-ins have done because of a write. Deleting the records
afterwards would leave their traces, such as audit entries, tasks for others or changed parents. The price is that everything has to fit into the text of an
error. Texts of 5 MB went through (measured). Above 4 million characters the helper keeps the lines and variables of only the last 1,500 events, and shortens
long values until it fits.

The request and the answer are JSON, zipped, in letters that look like one long word. That is not only for size: recordings hold real data, and whatever logs an
error on the way, such as PPTB, sees nothing it could read.

## Keeping the data

The user can also choose to keep the result. The helper then answers normally, and Dataverse commits. It does so only when all of this is true:

```mermaid
flowchart LR
    ask{"Asked for<br/>by the user?"} -- yes --> step{"A plug-in step?"} -- no --> ok{"Ended<br/>without an error?"} -- yes --> commit["Answer as output,<br/>the data stays"]
    ask -- no --> back["Answer as error,<br/>everything is rolled back"]
    step -- yes --> back
    ok -- no --> back
```

A step never keeps anything because the change around it was only [played](steps.md). An AI cannot ask for it.

## Loading a build twice

The sandbox is one long-lived process for many runs, and .NET remembers a file it has loaded by its name. The second run of a corrected build would get the
dependencies of the first one, without any error. So the files of one run refer to each other by names that exist only in this run:

```mermaid
flowchart LR
    subgraph r1["Run 1"]
        a1["Sales.dll"] -- "Pricing~3f2a…" --> b1["Pricing.dll"]
    end
    subgraph r2["Run 2, after a correction"]
        a2["Sales.dll"] -- "Pricing~91c7…" --> b2["Pricing.dll"]
    end
    r1 -.- p[("the same process<br/>of the sandbox")]
    r2 -.- p
```

The same happens to the helper itself. After an update the process still has the old one, and once it seems to have had even the new one twice. So the woven code asks for the
helper by a name that each copy makes up when it is loaded. Otherwise it would report its lines to a copy that knows nothing of the run, and the recording would
have none. The library that rewrites the code (Mono.Cecil) is packed inside the helper, so that one file is all that has to be installed.

## What must not break

- **Dev environments only.** The window and the AI both refuse every other stage.
- The Custom API asks for the privilege to create plug-in assemblies. Whoever has it could register the same code anyway, so the helper gives nobody more power.
- Every request names the version of the helper it is meant for, and any other one refuses it. After an update some servers of Dataverse still have the old
  helper for a while. The window recognises that answer and asks again.
- The helper is a managed solution of its own. Deleting it removes everything.
- Raise `HelperVersion` with every change of the helper. Nobody has to update at once: the window works with every helper from `OLDEST` in `helper.ts` on that
  has the same first number, asks each in its own version, and leaves out what an old one lacks. Raise `OLDEST` only when nothing works otherwise.

## Limits

- A call of another service cannot be rolled back, nor a write to an elastic or virtual table, which have no transaction.
- Numbers of an autonumber column can be used up.
- Dataverse ends a call after two minutes. The recorder stops the code after 100 seconds, so that the recording is not lost.

## In the code

| What                             | Where                                                                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| The plug-in and its way to end   | [RunApi.cs](../../tools/plugin-toolkit/helper/Helper/RunApi.cs), [Runner.cs](../../tools/plugin-toolkit/helper/Helper/Runner.cs)            |
| Loading                          | [Assemblies.cs](../../tools/plugin-toolkit/helper/Helper/Assemblies.cs), [Linker.cs](../../tools/plugin-toolkit/helper/Helper/Linker.cs)    |
| What both sides say              | [Contract.cs](../../tools/plugin-toolkit/helper/Helper/Contract.cs), [wire.ts](../../tools/plugin-toolkit/src/core/wire.ts)                 |
| Installing, asking, trying again | [helper.ts](../../tools/plugin-toolkit/src/core/helper.ts), [helperSolution.ts](../../tools/plugin-toolkit/src/core/helperSolution.ts)      |
| Finding the newest build         | [build.ts](../../tools/plugin-toolkit/src/core/build.ts), [run.ts](../../tools/plugin-toolkit/src/core/run.ts)                              |
| Tests                            | [RunTests.cs](../../tools/plugin-toolkit/helper/Tests/RunTests.cs), [run.test.ts](../../tools/plugin-toolkit/tests/integration/run.test.ts) |
