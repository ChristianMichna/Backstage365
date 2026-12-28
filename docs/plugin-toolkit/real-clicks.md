# Real clicks

**The problem.** The hardest part of testing a plug-in is what it gets. A click in the app sends columns nobody thinks of, and other plug-ins change them on the
way. The user should simply click in Dynamics 365, and the new code should run with exactly what Dataverse gave the registered one.

**The idea.** Two witnesses listen at the same time. One is fast and can miss things, the other is slow and has the last word.

```mermaid
flowchart TB
    click["Click in the app"] --> save["Dataverse saves"]
    subgraph tx["In the stage and mode of the step"]
        listener["Listening step of the helper<br/>rank one before the plug-in"]
        plugin["Plug-in of the user<br/>as it is registered"]
        listener --> plugin
    end
    save --> tx
    listener -- "writes the call down" --> note[("Note<br/>table annotation")]
    plugin -- "logged by Dataverse<br/>for its profiler" --> log[("Plug-in trace log")]
    note -- "1 to 2 seconds" --> window["Window asks twice a second"]
    log -- "up to half a minute" --> window
    window --> run["Trial run of the new code<br/>with this call"]
```

|                             | Note of the listening step                                                                                                                                                            | Log of Dataverse                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Is there after              | a second or two                                                                                                                                                                       | up to half a minute                 |
| Has calls that were refused | only where the step runs outside the transaction of the change (asynchronous, or PreValidation without one), and without the error. Otherwise the note is rolled back with the change | yes, with the error                 |
| Knows the final values      | no, a plug-in of the same rank can still change them                                                                                                                                  | yes, it is what the plug-in has got |
| Works everywhere            | no, some environments refuse such a note, and a helper before 1.0.0.12 cannot listen                                                                                                  | yes                                 |

The listening step copies the stage and mode of the step and gets a rank one lower, so that it hears the call before the plug-in changes anything. That order is
certain only for a synchronous step with a rank above 0. For an asynchronous step Dataverse makes two jobs that know nothing of each other.

So the note shows the call at once, and the log has the last word. When it holds other values, the code runs once more with those.

Dataverse writes a call down in a format of its own that is not documented: numbered fields with .NET objects inside. The helper reads it (`RealCall.cs`) and
writes its notes in the same one, so there is only one reader for both.

## Changing an environment and always putting it back

Waiting changes three things: the step gets the mark for the profiler, the trace log of the whole environment is switched to "All", and the listening step is
there. The window can be closed at any moment, and nobody may have to clean up by hand.

```mermaid
flowchart TB
    note["Write down on the computer<br/>what the settings were"] --> change["Only now change them"]
    change -- "every change has been answered" --> wait["Wait for calls,<br/>run the new code with each"]
    wait -- "stop, another step,<br/>or 10 minutes without a call" --> back["Put the settings back,<br/>then delete step and notes"]
    back --> forget["Forget what was written down"]
    note & change & wait -. "window closed" .-> next["The next window finds<br/>what was written down"]
    next -.-> back
```

A window that is closed in the middle of the changes leaves some on their way. What was written down says whether all have been answered, and the next window
keeps it for some minutes until nothing can arrive any more.

## What must not break

- **The listening step never makes the change of a user fail.** It catches everything. But a note that Dataverse refuses would end the transaction even when the
  exception is caught. So the helper tries one out before it begins, and where that fails only the log is left.
- **The order: write down, change, put back the settings, delete.** Settings of the whole environment come before notes, so that an error with a note cannot
  leave the log on.
- Whoever has changed a setting in the meantime has the last word. It is only put back when it is still the way the tool has left it.
- Steps of managed solutions are left alone, because a change would stay as a layer above the solution.
- Trials of the tool itself set the step off too. Their calls are recognised and left out, or the tool would run in circles.
- After an hour the listening step writes nothing more, whatever has happened to the window.

## Limits

- In the first half a minute after the log was switched on, Dataverse can miss a call.
- The run finds the environment as it is now, not as it was at the click. For a step in PostOperation the helper makes an Update again, a Create only when the
  record is gone, and a Delete only when it is still there.
- The tool knows only of windows on the same computer. Two developers who wait in the same environment can end each other's wait.
- The recorded calls stay in the plug-in trace log until Dataverse deletes them after a day.

## In the code

| What                          | Where                                                                                                                                                                                                                            |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Settings, both witnesses      | [capture.ts](../../tools/plugin-toolkit/src/core/capture.ts), [listening.ts](../../tools/plugin-toolkit/src/core/listening.ts)                                                                                                   |
| Waiting and running           | [captureStore.ts](../../tools/plugin-toolkit/src/app/captureStore.ts)                                                                                                                                                            |
| The step that listens         | [Listen.cs](../../tools/plugin-toolkit/helper/Helper/Listen.cs)                                                                                                                                                                  |
| The format of a recorded call | [RealCall.cs](../../tools/plugin-toolkit/helper/Helper/RealCall.cs), [recordedCall.ts](../../tools/plugin-toolkit/src/core/recordedCall.ts)                                                                                      |
| Tests                         | [ListenTests.cs](../../tools/plugin-toolkit/helper/Tests/ListenTests.cs), [RealCallTests.cs](../../tools/plugin-toolkit/helper/Tests/RealCallTests.cs), [capture.test.tsx](../../tools/plugin-toolkit/tests/ui/capture.test.tsx) |
