# Recording

**The problem.** Nobody can attach a debugger to the sandbox of Dataverse. A trace shows only what somebody has thought of writing.

**The idea.** The helper has the build in its hands before it runs. So it rewrites it: before every line that the PDB knows, it puts a call that notes the line
and the variables. Afterwards the window can go through the run line by line, forwards and backwards, although the code is long over.

```mermaid
flowchart TB
    dll["DLL and PDB<br/>of the user"] --> weaver["Weaver<br/>reads the IL with Mono.Cecil"]
    weaver --> woven["The same code<br/>with calls of the recorder"]
    woven -- "runs" --> probe["Probe<br/>Enter, Value, Line, Leave"]
    probe --> rec["Recorder"]
    svc["Services given to the code<br/>every call to Dataverse goes through here"] --> rec
    trace["Tracing service"] --> rec
    ex["First-chance exceptions<br/>also those the code catches"] --> rec
    rec --> log["Event log"] --> answer["Recording"]
```

What this makes of a method, written as C#:

```csharp
// What the developer wrote            // What runs
int Rate(Entity account)               int Rate(Entity account)
{                                      {
                                           var frame = Probe.Enter(17);
                                           Probe.Value(frame, "account", account); Probe.Line(frame, 42);
    var rate = 5;                          var rate = 5;
                                           Probe.Value(frame, "rate", rate); Probe.Line(frame, 43);
                                           Probe.Leave(frame);
    return rate;                           return rate;
}                                      }
```

Before each line the probe hands over the local variables. Plain parameters are handed over only when the method begins, so one the code sets anew still shows
its first value. Those of async methods and iterators, and those a lambda uses, are fields of a compiler-made class and are read before each line. Outside a run
the calls do nothing.

## What makes it hard

- **Jumps.** A branch or an exception handler that led to a line has to lead to the calls before it now. Otherwise a loop would be recorded only once.
- **Lambdas, iterators and async methods.** The compiler moves their variables into classes and fields with names like `<rate>5__2`. The weaver finds them there
  and gives them their names back, so that the user sees plain variables. After an `await` a method goes on as a new call, possibly on another thread.
- **Variables without a value.** Before a variable is written, its memory holds something old. The weaver knows from the order of the code which ones have been
  written and leaves the others out. It does not follow branches, so in the second branch of an `if` a variable can still show as 0 or null, like in Visual
  Studio.
- **Several runs in one process.** The recorder belongs to the chain of tasks of its run (`AsyncLocal`), so two developers at the same time do not mix.

## Too much to keep

An endless loop makes millions of events, and everything has to fit into one error text. The log keeps the beginning, the end, and what matters in between:

```mermaid
flowchart LR
    first["First 5,000 events<br/>complete"] --> middle["In between<br/>up to 6,000 calls, traces<br/>and exceptions, no lines"] --> last["Last 2,000 events<br/>complete"]
    middle -. "what the last ones need:<br/>open methods and current values" .-> last
```

A variable is noted only when it has changed. Reading them may take 20 seconds in total, after that everything else is still recorded.

## Going through it afterwards

**The problem.** A debugger stops the code. In the sandbox nothing can stop: the call has to end within two minutes, and its transaction holds locks all that
time. Running the code on the developer's computer instead would need a program there, and would no longer be the real thing.

**The idea.** The recording already knows every line and every value. So the window does not stop the code, it only moves a mark through the recording. That
also works backwards.

Every call of a method gets a number, its frame, and a later call always has a higher one. That alone is enough for three ways:

| Way       | Leads to                                                                                   |
| --------- | ------------------------------------------------------------------------------------------ |
| Next line | the next step whose frame is not higher, so a method the line calls is passed over at once |
| Step in   | the very next step, but only when its frame is higher                                      |
| Step out  | the next step whose frame is lower                                                         |

For the open calls that is not enough. When a line calls two methods, one after the other, the second has a higher number than the first, but is not called by
it. So the helper notes with every call the frame that has made it (since version 1.0.0.13, for older ones the window leaves the open calls out):

```mermaid
flowchart LR
    execute["1 Execute<br/>line 16"] -- "called by 1" --> run["2 Run<br/>line 15"]
    run -- "called by 2" --> read["3 ReadLimit<br/>is over"]
    run -- "called by 2" --> log["4 Log<br/>line 40, in view"]
```

At line 40 the window goes back from 4 to 2 to 1, and shows the last line each of them has come to before. What stands before the part that is left out of a
long run could be wrong by then, so there the way back ends.

A breakpoint is only a mark: the window opens a run at the first time one of them was reached, and jumps between them. The build may spell the path of a file in
another way than the disk (`c:\source`, `C:\Source`), so paths are compared without upper and lower case.

## What must not break

- **Recording never changes what the code does.** Of the user's own types the recorder reads fields and never properties, because a property can run code. It
  walks through no sequence that is not there yet, because asking a lazy query runs it. Even reading a field avoids reflection, which would run the static
  fields of the class too early.
- **The recorder's own exceptions are not those of the code.** While it works, it ignores itself.
- **The secure configuration is masked**, because an AI may read recordings. Every value goes through a filter. Two things can still show: a part of the secret
  that the code takes out, and a configuration of fewer than four characters, such as `1` or `yes`.
- A build without a PDB still runs, but without lines and variables, and nothing can end an endless loop.

## In the code

| What                     | Where                                                                                                                                                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rewriting the build      | [Weaver.cs](../../tools/plugin-toolkit/helper/Helper/Weaver.cs), [MethodWeaver.cs](../../tools/plugin-toolkit/helper/Helper/MethodWeaver.cs)                                                                              |
| What the woven calls do  | [Probe.cs](../../tools/plugin-toolkit/helper/Helper/Probe.cs), [Recorder.cs](../../tools/plugin-toolkit/helper/Helper/Recorder.cs)                                                                                        |
| What stays of a long run | [EventLog.cs](../../tools/plugin-toolkit/helper/Helper/EventLog.cs)                                                                                                                                                       |
| Values as text           | [ValueText.cs](../../tools/plugin-toolkit/helper/Helper/ValueText.cs), [FieldReader.cs](../../tools/plugin-toolkit/helper/Helper/FieldReader.cs), [SecretText.cs](../../tools/plugin-toolkit/helper/Helper/SecretText.cs) |
| Calls of the environment | [RunServices.cs](../../tools/plugin-toolkit/helper/Helper/RunServices.cs)                                                                                                                                                 |
| Going through it         | [walk.ts](../../tools/plugin-toolkit/src/core/walk.ts), [WalkBar.tsx](../../tools/plugin-toolkit/src/ui/components/WalkBar.tsx)                                                                                           |
| Reading it in the window | [recording.ts](../../tools/plugin-toolkit/src/core/recording.ts)                                                                                                                                                          |
