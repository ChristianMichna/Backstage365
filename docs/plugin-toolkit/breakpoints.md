# Breakpoints

**The problem.** A [recording](recording.md) shows a run that is over. Sometimes a developer wants to stop, look around and then go on. The sandbox cannot wait:
Dataverse ends every call after two minutes, and while it waits it holds locks other users run into. And the data of a trial must not stay.

**The idea.** The code runs on the computer of the developer, and only its calls go to Dataverse. But every call there is a transaction of its own, and to leave
nothing behind each has to be rolled back. The next call would then find nothing of what the code has saved. So **each call brings all earlier writes along**
and the helper makes them again first.

```mermaid
sequenceDiagram
    autonumber
    participant L as Code on the computer
    participant W as Window
    participant H as Helper in Dataverse
    L->>W: Create account
    W->>H: calls [Create account]
    Note over H: Create account<br/>roll back
    H-->>L: id A
    Note over L: stops at a breakpoint,<br/>as long as the user likes
    L->>W: Create contact of account A
    W->>H: calls [Create account A, Create contact]
    Note over H: Create account A again<br/>Create contact<br/>roll back
    H-->>L: id B
    L->>W: Retrieve account A
    W->>H: calls [Create account A, Create contact B, Retrieve A]
    Note over H: both writes again<br/>Retrieve finds account A<br/>roll back
    H-->>L: account A
```

Between two calls the environment is untouched and holds no lock. The code still sees a world in which all of its writes have happened.

## What makes the repetition true

- **The same records.** The program chooses the ids of new records itself. A Create that is made again gives the same record, and a lookup to it still fits. For
  an Upsert it keeps the id Dataverse has given the first time.
- **The same failures.** A refused write is repeated too. Many of them end the transaction (measured: a missing lookup target, a duplicate key, a delete of a
  record that is not there), and from then on Dataverse finds nothing of what was saved and refuses to save more, even when the code catches the error. Without
  the repetition the run would look better than reality.
- **An honest end.** When a repeated call that worked is refused now, or one that was refused works now, the environment has changed in between. The run ends
  and says so. Other differences in a repeated answer are not noticed.
- Reads change nothing, so they are not repeated.

## Stopping without a debugger

Microsoft's debugger may only run in Microsoft's products. It is not needed: the build is [woven](recording.md) anyway, and before each line the code calls the
recorder. In the local program that call simply does not return until the user goes on.

```mermaid
stateDiagram-v2
    [*] --> Running
    Running --> Waiting: before a line with a breakpoint,<br/>where a step ends, or at the first line<br/>when there is no breakpoint
    Waiting --> Running: continue, into, over, out
    Running --> [*]: the code is done, or the run is ended
    Waiting --> [*]: the run is ended
    note right of Waiting
        The thread waits on a semaphore.
        The window has the recording so far:
        open calls, variables, every line before.
        A run with breakpoints<br/>has no time limit.
    end note
```

## Who talks to whom

```mermaid
flowchart LR
    subgraph pc["Computer of the developer"]
        window["Window in PPTB"]
        subgraph prog["Local program, .NET 8"]
            same["Weaver, recorder, runner<br/>the same sources as the helper"]
            code["Build of the user"]
            sdk["SDK of Microsoft<br/>from the user's own build folder"]
        end
    end
    helper["Helper in Dataverse"]
    window <-- "JSON-RPC over stdin and stdout" --> prog
    window -- "calls, packed" --> helper
```

- **The program has no connection and no sign-in.** Its only way out is the window, which passes the calls on through PPTB.
- **The SDK of Microsoft is not in the package**, because its licence does not allow that. The program takes the one beside the build. Older ones lack some
  interfaces of the plug-in context, so the program loads a copy of itself in which those are left out.
- **PPTB starts only public packages of nuget.org, in one exact version.** It carries the same version as the helper it was built with.

## What must not break

- A run with breakpoints is always a trial. There is no way to keep its data.
- An AI cannot start one, because PPTB starts programs only for a window.
- [PACKAGE.md](../../tools/plugin-toolkit/helper/Local/PACKAGE.md) is what customers read about the program. Keep it true.

## Limits

- Other plug-ins on the tables run once for every repetition, and numbers of autonumber columns are used up.
- The code runs under modern .NET with the time zone of the computer, not in the sandbox. The culture is copied from the environment.
- Ids that Dataverse gives inside other messages, such as `QualifyLead`, change with every repetition.
- Elastic and virtual tables cannot be written, because nothing could be taken back there. The run ends then.

## In the code

| What                              | Where                                                                                                                                |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Repeating the calls in Dataverse  | [Calls.cs](../../tools/plugin-toolkit/helper/Helper/Calls.cs)                                                                        |
| The services on the computer, ids | [RemoteServices.cs](../../tools/plugin-toolkit/helper/Local/RemoteServices.cs)                                                       |
| Waiting and stepping              | [LocalRun.cs](../../tools/plugin-toolkit/helper/Local/LocalRun.cs)                                                                   |
| Talking to the window             | [Rpc.cs](../../tools/plugin-toolkit/helper/Local/Rpc.cs), [Program.cs](../../tools/plugin-toolkit/helper/Local/Program.cs)           |
| Fitting an older SDK              | [OwnCopy.cs](../../tools/plugin-toolkit/helper/Local/OwnCopy.cs), [OwnTypes.cs](../../tools/plugin-toolkit/helper/Local/OwnTypes.cs) |
| The side of the window            | [debug.ts](../../tools/plugin-toolkit/src/core/debug.ts), [debugStore.ts](../../tools/plugin-toolkit/src/app/debugStore.ts)          |
| Tests                             | [LocalTests.cs](../../tools/plugin-toolkit/helper/Tests/LocalTests.cs)                                                               |
