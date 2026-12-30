# Playing a step

**The problem.** A plug-in step does not stand alone. Before it runs, Dataverse has taken images of the record, filled in columns, and in PostOperation it has
already saved the change. Called directly, the same code finds none of that and behaves differently.

**The idea.** The helper does what Dataverse does around the step, in the same transaction that is [rolled back](trial-run.md) at the end. Where the change has
to be saved already, it really saves it.

```mermaid
flowchart TB
    start["The user picks a record and what changes"] --> pre["Take the images before the change,<br/>as SYSTEM, with the columns they are registered with"]
    pre --> stage{"Stage of the step"}
    stage -- "PreValidation" --> run
    stage -- "PreOperation" --> fill["Update: add user and time<br/>Create: add the id"] --> run
    stage -- "PostOperation" --> save["Really save the change,<br/>without other synchronous plug-ins"] --> post["Update: add user and time to Target<br/>Create: also owner and status<br/>Both: take the images after the change"] --> run
    run["Run the code of the user"] --> back["Roll everything back"]
```

## Why other plug-ins stay out of the change

The registered version of the same plug-in is usually among them. It would run first, on the change the helper makes, and the new code would find what the old
one has already done. So the change carries `BypassBusinessLogicExecution`, for which the user needs the privilege `prvBypassCustomBusinessLogic`. What the code
of the user itself writes sets off all plug-ins, like in reality.

## Details that would otherwise surprise

- **Who the plug-in runs as.** A Delete from PreOperation on runs as SYSTEM in Dataverse, unless the step names a user. The one who asked for it stands only in
  `InitiatingUserId`.
- **The id of a new record.** Dataverse chooses it before the first stage, but it stands in the columns only from PreOperation on.
- **The secure configuration** is read by the helper itself. It never passes the window in a trial run.

## A class that is registered nowhere

It can be tried too, with a step that exists only in the window. The user says which message, table and stage it is meant for, and can add what the step will
hand to the class besides the change: images with their names and columns, and the unsecure configuration. The helper treats them like those of a registered
step. A secure configuration cannot be given, because it would be typed into the window and end up in the settings with the saved inputs.

- Only the images Dataverse has are offered: a PreImage for every message but Create, a PostImage only in PostOperation and not for Delete. One that does not
  fit the message or stage of the moment stays in the form and is not sent. Saved inputs and earlier runs hold only what was sent.
- The window reads the names the class asks for from its source, such as `PreEntityImages["before"]`, and offers to add those the run lacks. It reads only the
  class itself. A name in a constant or in a base class is not found.
- Saved inputs keep images and configuration. Those of a registered step are not saved, they come from the environment each time.

## Limits

- For a Create, Target does not hold everything Dataverse would have put there. Default values of columns are missing in every stage, and in PreOperation also
  owner, status, users and times. The window says so for a registered step.
- For messages other than Create, Update and Delete the operation itself is not made. The code runs with the parameters it is given.
- Elastic and virtual tables have no transaction, so the helper refuses to make the change of a PostOperation step there.
- Every run is one transaction, also for an asynchronous step, which Dataverse would run without one.

With a [real click](real-clicks.md) the images and parameters are the ones Dataverse gave. Only the change itself still has to be made again for PostOperation.

## In the code

| What                         | Where                                                                                                                                        |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Before and after the change  | [StepRun.cs](../../tools/plugin-toolkit/helper/Helper/StepRun.cs)                                                                            |
| The context the code gets    | [RunContext.cs](../../tools/plugin-toolkit/helper/Helper/RunContext.cs), [Inputs.cs](../../tools/plugin-toolkit/helper/Helper/Inputs.cs)     |
| Reading the registered steps | [steps.ts](../../tools/plugin-toolkit/src/core/steps.ts)                                                                                     |
| Images and configuration     | [StepExtras.tsx](../../tools/plugin-toolkit/src/ui/components/StepExtras.tsx), [code.ts](../../tools/plugin-toolkit/src/core/code.ts)        |
| Tests                        | [StepTests.cs](../../tools/plugin-toolkit/helper/Tests/StepTests.cs), [images.test.tsx](../../tools/plugin-toolkit/tests/ui/images.test.tsx) |
