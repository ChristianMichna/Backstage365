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
  and gives them their names back, so that the user sees plain variables.
- **An `await` ends nothing.** The method returns, and later the runtime calls it again, possibly on another thread. For the user it is still the same call. The
  weaver adds a field to the state machine of an async method that keeps how its beginning was noted, and before it waits, the code says so. Then the recorder
  keeps its variables and, when it goes on, notes that beginning a second time. Only what has waited goes on as the same call: behind a `yield return`, an async
  iterator begins a new one, like any iterator.
- **Types that live only on the stack.** A `ref struct`, such as a `Span` or a `Utf8JsonReader`, cannot become an object, and a build that tries is refused as
  invalid. The weaver looks the type up, in the build or in the process where a file of the environment has it, and leaves such variables out.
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

Every call of a method gets a number, its frame. The helper also notes the frame that has made it. The order alone would not do: when a line calls two methods, or
a lambda runs once per row, the second call follows the first, but is not made by it.

```mermaid
flowchart LR
    dataverse["Dataverse"] --> ctor["1 Constructor<br/>is over"]
    dataverse --> execute["2 Execute<br/>line 16"]
    execute --> run["3 Run<br/>line 15"]
    run --> read["4 ReadLimit<br/>is over"]
    run --> log["5 Log<br/>line 40, in view"]
```

At line 40 the open calls are 5, 3 and 2, each with the last line it has come to. The ways follow them:

| Way             | Leads to                                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| Next line, back | the next or last line of the same method or of one that is open around it, so other calls are passed over |
| Step in         | the very next line, but only when it stands in a method this one has called and that begins there         |
| Step out        | the next line of a method that is open around it                                                          |

When none of them has a line left, "Next line" goes to the very next one, such as from the constructor to `Execute`.

What stays difficult:

- **A method that has waited** can run beside its caller, such as when that one starts two calls and then waits for both. The beginning that is noted a second
  time tells the window that it has waited, and then "Next line" goes on in it as long as it has lines, like Visual Studio. Its caller may even have returned by
  then, such as one that hands on the task without waiting. The open calls then show the caller at the last line it has run. In the part that a long run leaves
  out, the second time can get lost, and then "Next line" treats the method like any other.
- **After a `yield return`** a method goes on as a new call, and nothing in the recording says that it is the same one. So "Next line" leaves the method there, as in
  Visual Studio, where it goes back to the loop that asks for the values. The arrow keys and the slider go through the rest of it. **Helpers before version
  1.0.0.17** do the same after an `await`.
- **A long run has a part that is left out.** Who has called a method may stand in there, and where its caller was by then. So the open calls end there.
- **After an exception** the method that was running may be over, and nothing says so before the next line of a method around it. Code outside the build can catch the
  exception and call a method again, like a library that retries. The helper then notes no caller rather than a wrong one, and the open calls end there. That also
  holds for what a `finally` block calls while the exception is on its way. An exception filter runs while the method that has thrown is still open, so what it
  calls is noted for the method of the filter.
- **Helpers before version 1.0.0.14** do not note who has called. Then every earlier call counts as open, which is right most of the time, and the window shows no open calls.

A breakpoint is only a mark: the window opens a run at the first time one of them was reached, and jumps between them. The build may spell the path of a file in
another way than the disk (`c:\source`, `C:\Source`), so paths are compared without upper and lower case.

It also keeps the code of its file from when it was set. For every run that code is compared with the code of the run, so the mark stays at its statement when lines
above it come or go. When the statement itself was changed, the mark goes where it stood between the lines around it, and when it was deleted, there is no mark. While
the file is newer than the build, the mark keeps its number, because the recorded lines are still the old ones.

### The values beside the code

A line in a loop has many times, and those of different rounds do not fit together: below the line in view, the values of the round before would look like current
ones. So every line shows its time in the same round, also when that comes only after the line in view. In this loop, the line in view is 12 in the second round:

| Line | Rounds it has run in | Beside it stands |
| ---- | -------------------- | ---------------- |
| 11   | 1, 2                 | the second time  |
| 12   | 1, 2                 | the second time  |
| 13   | 1                    | nothing          |
| 14   | 1, 2                 | the second time  |

The recording knows no loops, so the window reads from the code where they are. The recording says where a round begins: when the method comes into the loop,
and whenever it goes back to the head of it or to the line at which it came in. The head is the first of the lines it goes back to, which need not be the first
line of the loop: a `do` runs none, and `while (true)` runs for the first time after the first round. In a Release build, a `continue` can even leave that line
out. A round ends with the next one, and the last one where the method goes on behind the loop. The lines of a loop come from the code, because a round that
leaves it by `break`, `return` or an exception can go on further down than all rounds before it. What a `goto` goes back over counts as a loop as well. A loop
that never goes back counts as none.

In the same way a method shows the values of the call in view, not of another one. A lambda is a method of its own: it has the loops in its own code, and what
it does belongs to the round in which it runs and to the call of the method it stands in. The callers in the recording say which call that is: the nearest one
of that method. For a lambda that a method hands on to a call of itself, that is the wrong one. Nobody knows the call of a lambda that runs only when its method
is over, such as that of a LINQ query the method returns, nor where the callers are missing, after an exception or from an older helper. Then the line shows the
time that is the closest, which can be one of another call. Behind a loop, and in a method or a local function that is not open, every line shows its last time.

When a call stops at the same line several times in a row, that is one time. So two rounds that run only one line are one.

A method with a `yield return`, and with an older helper one with an `await`, goes on as a new call, so nobody can tell its calls and the rounds between them
apart. The window treats every method with an `await` like this, also with a new helper, because a recording of an older one looks the same here. There every
line shows the time that is the closest to the line in view: the last one before it, which can be one of the round before, or else the first one after it.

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
| The rounds of a loop     | [passes.ts](../../tools/plugin-toolkit/src/core/passes.ts), [code.ts](../../tools/plugin-toolkit/src/core/code.ts)                                                                                                        |
| Reading it in the window | [recording.ts](../../tools/plugin-toolkit/src/core/recording.ts)                                                                                                                                                          |
