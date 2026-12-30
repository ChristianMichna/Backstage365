# Protocol

What the window and the helper say to each other. The helper in an environment can be older or newer than the window, so a change here needs more care than one
inside either of them.

## One door

The helper has a single Custom API, `plugkit_Run`, with one text in (`Request`) and one text out (`Answer`). Whatever the helper learns goes into that text. The
definition in Dataverse never has to change.

```mermaid
flowchart TB
    o["Request<br/>JSON, zipped, Base64"] --> h["Helper"]
    h --> b2["Answer<br/>JSON, zipped, Base64 with - and _<br/>in place of + and /"]
    b2 -- "run as a trial" --> e["Error text<br/>PTK1:…"]
    b2 -- "everything else" --> out["Answer"]
```

| `do`       | What it does                                                | Answers with                          | Rolled back        |
| ---------- | ----------------------------------------------------------- | ------------------------------------- | ------------------ |
| `describe` | Loads a build                                               | Name, version, classes, missing files | nothing to do      |
| `names`    | Finds tables and columns in the code                        | Names with method, file and line      | nothing to do      |
| `run`      | Runs a class                                                | The recording                         | unless `keep`      |
| `listen`   | Registers the step that hears [real clicks](real-clicks.md) | nothing                               | no, it has to stay |

Every request names the version of the helper it is meant for (`helper`), and a helper with another one answers `PTK1-VERSION:` and its own.

## A request to run

| Field                                 | What it holds                                                                                       |
| ------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `assembly`, `symbols`, `dependencies` | DLL, PDB and other files of the build, in Base64                                                    |
| `className`, `message`                | What runs, and under which message                                                                  |
| `inputs`                              | Name, type and value. Types are those of Custom API parameters. A record has its columns in `items` |
| `step`                                | Message, table, stage, mode, configuration, user and images. Missing for a Custom API               |
| `call`                                | A real call as Dataverse has recorded it. Message and inputs are in there then                      |
| `keep`                                | `true` keeps the data, unless it is a step or ends with an error                                    |

The secure configuration is not among them. The helper reads it itself, so that it is in no request.

## The recording

| Field               | What it holds                                                                         |
| ------------------- | ------------------------------------------------------------------------------------- |
| `durationMs`        | How long the plug-in ran                                                              |
| `newId`             | The id a step on Create has got for its record. Missing when the user has chosen one  |
| `outputs`, `target` | Output parameters, and the columns of `Target` a step has changed before saving       |
| `error`             | Type, message, and the event where it began                                           |
| `methods`           | Name, file and lines of every recorded method. Events name a method by its place here |
| `events`            | Everything that happened, in order                                                    |

An event is a list whose first entry is its kind. That keeps thousands of them small:

| Event                                                                   | Meaning                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `["e", frame, method, caller]`                                          | A method begins. The frame is this one call, the caller the frame that has made it, or 0. It is missing [after an exception](recording.md#going-through-it-afterwards), when that one may be over, and from a helper before 1.0.0.14. The same event comes again when an async method goes on after it has waited |
| `["l", frame, line, ms]`                                                | This line is next                                                                                                                                                                                                                                                                                                 |
| `["v", frame, name, type, text]`                                        | A variable has a new value                                                                                                                                                                                                                                                                                        |
| `["c", frame, message, table, request, answer, error, start, duration]` | A call to Dataverse                                                                                                                                                                                                                                                                                               |
| `["t", frame, text]`                                                    | A trace                                                                                                                                                                                                                                                                                                           |
| `["x", frame, type, message]`                                           | An exception, also one the code catches                                                                                                                                                                                                                                                                           |
| `["skip", count]`                                                       | So many events are left out here                                                                                                                                                                                                                                                                                  |
| `["novalues"]`                                                          | From here on variables are not read any more                                                                                                                                                                                                                                                                      |

The window makes steps of these. A variable belongs to a line when its event comes after that line and before the next one of the same frame:

```mermaid
sequenceDiagram
    participant E as Events
    participant S as What the window shows
    E->>S: l, frame 1, line 14
    Note over S: step at line 14
    E->>S: v, frame 1, value = null
    Note over S: beside line 14: null
    E->>S: l, frame 1, line 15
    Note over S: next step
    E->>S: e, frame 2, ReadLimit, called by 1
    E->>S: l, frame 2, line 33
    Note over S: inside of ReadLimit
```

## When either side changes

```mermaid
flowchart TB
    c{"What changes?"} --> h["The helper"] --> v["Raise the last number of HelperVersion"]
    v -- "the recording changes" --> demo["Write the demo recordings anew<br/>UPDATE_DEMO=1 dotnet test helper/Tests"]
    c --> w["Only the window"] --> old["Still has to work with<br/>every helper from OLDEST on"]
    v --> old
    old --> q{"Does something need<br/>the new helper?"}
    q -- yes --> say["Leave it out with an old one,<br/>and say in the window that a new one has it"]
    q -- "nothing works without it" --> raise["Raise OLDEST.<br/>That stops every user until they have updated"]
```

- **New fields are optional.** Either side ignores a field it does not know, and has to get along when one is missing.
- **Three things older helpers lack are not mentioned in the window.** The page of a query came with 1.0.0.15, the table of a query that goes through
  `Execute`, such as one of LINQ, with 1.0.0.16, and that an async method stays one call with 1.0.0.17. An older recording does not tell that anything is missing,
  so the hint would have to stand at every query and every `await`.
- **The first number of the version is the protocol.** A helper with another one is not asked at all.
- After an update some servers still answer with the old helper. The window tries up to eight times with a pause of 1.5 seconds.

## In the code

| What                    | Where                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Everything that is said | [Contract.cs](../../tools/plugin-toolkit/helper/Helper/Contract.cs)                                                                   |
| Packing                 | [wire.ts](../../tools/plugin-toolkit/src/core/wire.ts)                                                                                |
| Asking and versions     | [helper.ts](../../tools/plugin-toolkit/src/core/helper.ts), [RunApi.cs](../../tools/plugin-toolkit/helper/Helper/RunApi.cs)           |
| Kinds of events         | [Recorder.cs](../../tools/plugin-toolkit/helper/Helper/Recorder.cs), [recording.ts](../../tools/plugin-toolkit/src/core/recording.ts) |
| Version of the helper   | [Directory.Build.props](../../tools/plugin-toolkit/helper/Directory.Build.props)                                                      |
