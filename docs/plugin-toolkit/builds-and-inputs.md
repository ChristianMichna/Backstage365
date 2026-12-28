# Builds and inputs

**The problem.** A developer has a folder with a solution in it, perhaps ten projects, several configurations, tests, and libraries. The environment knows the
plug-ins by their registration. The tool has to bring both together without asking twenty questions.

**The idea.** Ask for the folder only. Everything else is found out: by reading the project files, by looking which DLL is the newest, and by asking the
environment what calls the classes in it.

## From the folder to the build

```mermaid
flowchart TB
    f["Folder the user has chosen"] --> p["Project files up to 5 folders down<br/>not in bin, obj, packages …"]
    p --> s{"Has the SDK of Dataverse,<br/>itself or through a project it refers to,<br/>and is no test project?"}
    s -- "one or more" --> list["These projects"]
    s -- "none" --> all["All projects,<br/>the user can still choose"]
    list & all --> dll["Newest DLL with the name of the project<br/>up to 4 folders below its bin folder"]
    dll --> d["Helper: describe<br/>which classes, what is missing?"]
    d --> more{"Is a missing file<br/>beside the DLL?"}
    more -- "yes, send it too" --> d
    more -- no --> known["Build with classes and dependencies"]
```

- **The time of the DLL decides, not its configuration.** Debug or Release does not matter, what was built last is what the developer means.
- **The helper names what is missing.** The window sends only the DLL at first. The helper answers which assemblies neither the build nor the sandbox has, and
  the window sends those that lie beside the DLL. That goes on until nothing new comes. So a build with a hundred files next to it only sends what it needs.
- **Newer sources are noticed.** When a source file was changed after the build, the window names it, because then the lines on the screen are not the lines
  that ran.

## What can run

| Kind                | How the tool knows it                               | Inputs                                                          |
| ------------------- | --------------------------------------------------- | --------------------------------------------------------------- |
| Custom API          | `customapis` with a plug-in type of this assembly   | Its parameters, with type, table and whether they are required  |
| Step                | `sdkmessageprocessingsteps` of this assembly        | A record and what changes, or the parameters of another message |
| Class nothing calls | It is in the build, and neither of the two names it | The user says which message, table and stage it is meant for    |

The steps come with everything that makes a difference: stage, filter, configuration, the user it runs as, and its images. When Dataverse would not call the
step for the entered change, because none of its filter columns is in it, the window says so and runs it all the same.

## Inputs that mean what they say

What the user types is a text. What the plug-in gets is an `EntityReference`, a `Money` or a `DateTime`. In between stands one form that is the same in every
language and time zone:

| Typed by the user                   | Sent to the helper       | Why                                                                                     |
| ----------------------------------- | ------------------------ | --------------------------------------------------------------------------------------- |
| `1234,5` or `1234.5`                | `1234.5`                 | Both ways of writing are common                                                         |
| `1.234`                             | nothing, the window asks | A thousand in one country, a fraction in another. Guessing would be wrong half the time |
| a day and a time                    | the same moment in UTC   | A column without a time zone gets exactly what was typed                                |
| a record from the search            | its id and its table     |                                                                                         |
| an empty field that is not required | not sent at all          | Like a call that leaves the parameter out                                               |

In a change of a record, an empty column is something else: it is sent as empty, because emptying a column is a change. The window shows the values the record
has. A click takes a column into the change, and only those are sent.

An AI writes the same inputs as JSON. There the tool is stricter: a date needs a time zone, and an unknown name is an error that says which ones there are, or
which one is similar. A program can write one exact form, and a wrong name would otherwise test something else without anybody noticing.

## Saved inputs

Inputs can be kept, with the result if it should be the same after every build. They are found again although things have changed:

```mermaid
flowchart TB
    c["Saved inputs"] --> a{"What are they for?"}
    a -- "Custom API" --> api{"The same one, or the<br/>only one of this class?"}
    a -- step --> st{"The same step, or one of this class<br/>with the same message, table and stage?"}
    a -- "class nothing calls" --> cl["As it was described, or with the<br/>one step the class has got since"]
    api & st -- no --> gone["Shown as gone"]
    api & st -- yes --> fit{"Do the inputs still fit?"}
    cl --> fit
    fit -- no --> tell["Says so and does not run"]
    fit -- yes --> run["Run"] --> cmp["Compare with what was expected"]
```

They belong to one environment and one assembly, because records have other ids elsewhere. How a result is compared, although ids and dates are new in each
run, is on the page [Comparing and checking](comparing.md#comparing-two-runs). When the recording is
known to lack something the code has written, such as the end of a long text, the window says that it is not compared.

## Limits

- Lists of records (`EntityCollection`) cannot be entered. A step on `CreateMultiple` or `UpdateMultiple` therefore needs a [real click](real-clicks.md).
- A step for every table cannot be run with entered inputs in the window. An AI can do it, and a real click.
- Files and choices with several values cannot be entered as a changed column.
- A project whose DLL has a name that is put together from variables is looked for under the name of the project file.

## In the code

| What                | Where                                                                                                                                                                                                                                           |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Projects and builds | [build.ts](../../tools/plugin-toolkit/src/core/build.ts)                                                                                                                                                                                        |
| Custom APIs, steps  | [customApis.ts](../../tools/plugin-toolkit/src/core/customApis.ts), [steps.ts](../../tools/plugin-toolkit/src/core/steps.ts)                                                                                                                    |
| Inputs of a person  | [inputs.ts](../../tools/plugin-toolkit/src/core/inputs.ts), [change.ts](../../tools/plugin-toolkit/src/core/change.ts)                                                                                                                          |
| Inputs of an AI     | [readInputs.ts](../../tools/plugin-toolkit/src/core/agent/readInputs.ts), [readTrigger.ts](../../tools/plugin-toolkit/src/core/agent/readTrigger.ts)                                                                                            |
| Saved inputs        | [cases.ts](../../tools/plugin-toolkit/src/core/cases.ts)                                                                                                                                                                                        |
| Tests               | [workspace.test.ts](../../tools/plugin-toolkit/tests/integration/workspace.test.ts), [inputs.test.ts](../../tools/plugin-toolkit/tests/integration/inputs.test.ts), [cases.test.ts](../../tools/plugin-toolkit/tests/integration/cases.test.ts) |
