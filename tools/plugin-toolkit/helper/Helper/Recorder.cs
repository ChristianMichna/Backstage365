using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Runtime.ExceptionServices;
using System.Threading;
using Microsoft.Xrm.Sdk;

namespace PluginToolkit
{
    /// <summary>
    /// Writes down one run. An event is a list that starts with its kind. A frame is one call of a method, 0 where no code of the
    /// build is running. Times are in ms.
    /// <code>
    /// "e", frame, method, caller                                       a method begins, called by the code of another frame. Without a caller where that one may be over
    ///                                                                  The same again for an async method that goes on after it has waited
    /// "l", frame, line, time                                           a line is next
    /// "v", frame, name, type, text                                     a variable has a new value
    /// "c", frame, message, table, request, answer, error, start, duration   a call of the environment
    /// "t", frame, text                                                 a trace
    /// "x", frame, type, message                                        an exception is thrown
    /// "skip", count                                                    so many events are left out here, what stays of them follows
    /// "novalues"                                                       from here on variables are not read any more
    /// </code>
    /// </summary>
    public sealed class Recorder
    {
        static readonly AsyncLocal<Recorder> Active = new AsyncLocal<Recorder>();
        /// <summary>Set while the recorder itself works on this thread, whose own exceptions are nobody's business.</summary>
        [ThreadStatic] static bool busy;

        /// <summary>The run on this thread or in this chain of tasks. Null when woven code runs on after its run has ended.</summary>
        internal static Recorder Current => !busy && Active.Value is Recorder recorder && !recorder.ended ? recorder : null;

        /// <summary>Dataverse stops a call after two minutes and would throw the recording away. An endless loop ends here instead.</summary>
        internal static readonly TimeSpan Longest = TimeSpan.FromSeconds(100);
        static readonly TimeSpan LongestReading = TimeSpan.FromSeconds(20);

        readonly EventLog log = new EventLog();
        readonly Stopwatch clock = new Stopwatch();
        readonly Stopwatch reading = new Stopwatch();
        /// <summary>
        /// The frames each thread is in, the last one on top. A later frame has a higher number. A method that goes on after it has waited keeps its old one, so
        /// it can lie above a higher one, such as that of the method that has completed the awaited task. It returns before the one below runs on, so
        /// <see cref="EndCallsOf"/> can still go by the number.
        /// </summary>
        readonly ThreadLocal<Stack<Open>> open = new ThreadLocal<Stack<Open>>(() => new Stack<Open>());
        /// <summary>The frames that have returned to wait, and have not gone on yet.</summary>
        readonly HashSet<int> waiting = new HashSet<int>();
        /// <summary>The values of the variables in each open frame.</summary>
        readonly Dictionary<int, Dictionary<string, string>> last = new Dictionary<int, Dictionary<string, string>>();
        readonly ConditionalWeakTable<Exception, object[]> thrown = new ConditionalWeakTable<Exception, object[]>();
        readonly List<Method> methods;
        readonly TimeSpan longest;
        volatile bool ended;
        /// <summary>The error of a run that was stopped, even when the code has made nothing of it.</summary>
        volatile Exception stopped;
        int frames;

        internal Recorder(List<Method> methods, TimeSpan? longest = null)
        {
            this.methods = methods;
            this.longest = longest ?? Longest;
        }

        /// <summary>Stands in no recording, because an AI may read it.</summary>
        internal string Secret { get; set; }

        internal IDisposable Start()
        {
            Active.Value = this;
            AppDomain.CurrentDomain.FirstChanceException += Thrown;
            clock.Start();
            return new Stop(this);
        }

        internal Recording Finish(ParameterCollection outputs, Exception error, List<Output> target = null)
        {
            var hidden = new SecretText(Secret);
            lock (log)
            {
                error = stopped ?? error;
                var events = log.Take();
                foreach (var entry in events) hidden.Hide(entry);
                return new Recording
                {
                    DurationMs = clock.ElapsedMilliseconds,
                    Outputs = outputs.Select(output => new Output { Name = output.Key, Type = TypeName.Of(output.Value?.GetType()), Text = hidden.Hide(Quietly(() => ValueText.Of(output.Value, ValueText.Long))) }).ToList(),
                    Target = target?.Select(column => new Output { Name = column.Name, Type = column.Type, Text = hidden.Hide(column.Text) }).ToList() ?? new List<Output>(),
                    Error = error == null ? null : new Failure { Type = error.GetType().FullName, Message = hidden.Hide(Quietly(() => ValueText.Cut(error.Message, ValueText.Long))), At = PlaceOf(error, events) },
                    Methods = methods,
                    Events = events,
                };
            }
        }

        /// <summary>The frame this thread is in.</summary>
        int Inside => open.Value.Count == 0 ? 0 : open.Value.Peek().Frame;

        internal int Enter(int method)
        {
            lock (log) return (int)Begin(method)[1];
        }

        /// <param name="begun">What has noted the beginning of the call, when the method runs again. Only after it has waited it is still the same call.</param>
        internal int Resume(int method, ref object begun)
        {
            lock (log)
            {
                if (begun is object[] entry && waiting.Remove((int)entry[1]))
                {
                    // Noted again, which tells the window that the method has waited here.
                    log.Add(entry);
                    open.Value.Push(new Open { Frame = (int)entry[1] });
                }
                else begun = entry = Begin(method);
                return (int)entry[1];
            }
        }

        /// <returns>What notes it.</returns>
        object[] Begin(int method)
        {
            var inside = open.Value;
            var entry = inside.Count > 0 && inside.Peek().MayBeOver ? new object[] { "e", ++frames, method } : new object[] { "e", ++frames, method, Inside };
            log.Add(entry);
            last[frames] = new Dictionary<string, string>();
            inside.Push(new Open { Frame = frames });
            return entry;
        }

        /// <summary>The method is about to return without being over.</summary>
        internal void Waits(int frame)
        {
            lock (log)
            {
                EndCallsOf(frame);
                if (open.Value.Count == 0 || Inside != frame) return;
                open.Value.Peek().IsWaiting = true;
                waiting.Add(frame);
            }
        }

        internal void Leave(int frame)
        {
            lock (log)
            {
                EndCallsOf(frame);
                if (open.Value.Count > 0 && Inside == frame) End();
            }
        }

        /// <summary>All that a frame has called is over. A call that an exception has ended does not say so itself.</summary>
        /// <returns>Whether an exception may have ended one of them.</returns>
        bool EndCallsOf(int frame)
        {
            var inside = open.Value;
            var mayHaveThrown = false;
            while (inside.Count > 0 && (inside.Peek().IsFilter || inside.Peek().Frame > frame)) mayHaveThrown |= End().MayBeOver;
            return mayHaveThrown;
        }

        /// <summary>The last frame of this thread is over.</summary>
        Open End()
        {
            var over = open.Value.Pop();
            // A filter is no call of its own, and what waits goes on later.
            if (over.IsFilter || over.IsWaiting) return over;
            last.Remove(over.Frame);
            log.End(over.Frame);
            return over;
        }

        internal void Line(int frame, int line)
        {
            StopInTime();
            lock (log)
            {
                EndCallsOf(frame);
                if (open.Value.Count > 0) open.Value.Peek().MayBeOver = false;
                AddLine(frame, line);
            }
        }

        internal void Finally(int frame, int line)
        {
            StopInTime();
            lock (log)
            {
                if (EndCallsOf(frame) && open.Value.Count > 0) open.Value.Peek().MayBeOver = true;
                AddLine(frame, line);
            }
        }

        internal void Filter(int frame, int line)
        {
            StopInTime();
            lock (log)
            {
                open.Value.Push(new Open { Frame = frame, IsFilter = true });
                AddLine(frame, line);
            }
        }

        internal void EndFilter(int frame)
        {
            lock (log)
                while (open.Value.Any(each => each.IsFilter && each.Frame == frame)) End();
        }

        void AddLine(int frame, int line) => log.Add(new object[] { "l", frame, line, clock.ElapsedMilliseconds });

        void StopInTime()
        {
            if (stopped == null && clock.Elapsed > longest) stopped = new TimeoutException("The run was stopped because it took too long. Dataverse allows two minutes.");
            if (stopped != null) throw stopped;
        }

        internal void Value(int frame, string name, object value, Type type)
        {
            if (reading.Elapsed > LongestReading) return;
            // A service of the recorder stands in for several of the SDK. The code knows which one it has.
            var isStandIn = value is RunServices || value is RunService;
            lock (log)
            {
                if (!last.TryGetValue(frame, out var known)) return;
                reading.Start();
                var text = isStandIn ? TypeName.Of(type) : Quietly(() => ValueText.Of(value, ValueText.Short));
                reading.Stop();
                if (!known.TryGetValue(name, out var before) || before != text)
                {
                    known[name] = text;
                    log.Add(new object[] { "v", frame, name, TypeName.Of(isStandIn || value == null ? type : value.GetType()), text });
                }
                if (reading.Elapsed > LongestReading) log.Add(new object[] { "novalues" });
            }
        }

        internal void Trace(string text)
        {
            Add(new object[] { "t", Inside, ValueText.Cut(text ?? "", ValueText.Long) });
        }

        /// <summary>Services still work after the run, for a task that goes on.</summary>
        void Add(object[] entry)
        {
            lock (log)
                if (!ended) log.Add(entry);
        }

        internal T Call<T>(string message, string table, object request, Func<T> work)
        {
            // The plug-in may change the record later, so it is read before.
            var sent = Quietly(() => ValueText.Of(request, ValueText.Long));
            var inside = Inside;
            var start = clock.ElapsedMilliseconds;
            string answer = null, error = null;
            try
            {
                var result = work();
                answer = result == null ? null : Quietly(() => ValueText.Of(result, ValueText.Long));
                return result;
            }
            catch (Exception refused)
            {
                error = Quietly(() => refused.Message);
                throw;
            }
            finally
            {
                Add(new object[] { "c", inside, message, table, sent, answer, error, start, clock.ElapsedMilliseconds - start });
            }
        }

        /// <summary>For a recording that is too large: the calls in short and the end of the run, where a crash is.</summary>
        internal static List<object[]> Shorten(List<object[]> events, Failure error, int length)
        {
            const int tail = 1500;
            var from = events.Count - tail;
            var cause = error != null && error.At >= 0 ? events[error.At] : null;
            var gaps = events.Where(entry => (string)entry[0] == "skip").ToList();
            var kept = events.Where(entry => (string)entry[0] != "skip").Where((entry, index) => index >= from || !EventLog.IsStep(entry) || (string)entry[0] == "e").ToList();
            var skipped = gaps.Sum(gap => (int)gap[1]) + events.Count - gaps.Count - kept.Count;
            foreach (var entry in kept)
                for (var i = 1; i < entry.Length; i++)
                    if (entry[i] is string text) entry[i] = ValueText.Cut(text, length);
            if (skipped > 0) kept.Insert(Math.Max(0, kept.Count - tail), new object[] { "skip", skipped });
            if (cause != null) error.At = kept.IndexOf(cause);
            return kept;
        }

        void Thrown(object sender, FirstChanceExceptionEventArgs args)
        {
            if (Current != this) return;
            lock (log)
            {
                if (open.Value.Count > 0) open.Value.Peek().MayBeOver = true;
                // Thrown again on its way up, it is still the same one.
                if (thrown.TryGetValue(args.Exception, out _)) return;
                var entry = new object[] { "x", Inside, args.Exception.GetType().FullName, Quietly(() => ValueText.Cut(ValueText.MessageOf(args.Exception) ?? "", ValueText.Long)) };
                thrown.Add(args.Exception, entry);
                log.Add(entry);
            }
        }

        /// <summary>The first exception behind an error. Plug-ins often catch it and throw another one.</summary>
        int PlaceOf(Exception error, List<object[]> events)
        {
            var chain = new List<Exception>();
            for (var next = error; next != null; next = next.InnerException) chain.Add(next);
            chain.Reverse();
            foreach (var next in chain)
                if (thrown.TryGetValue(next, out var entry)) return events.IndexOf(entry);
            return -1;
        }

        internal static string Quietly(Func<string> work)
        {
            var before = busy;
            busy = true;
            try { return work(); }
            catch (Exception problem) { return "(" + problem.GetType().Name + ")"; }
            finally { busy = before; }
        }

        /// <summary>A frame on the stack of a thread.</summary>
        sealed class Open
        {
            public int Frame;
            /// <summary>
            /// The exception filter of a frame further down. It runs before the finally blocks of the frames the exception comes from, so those are
            /// not over yet, but what the filter calls is called by its own frame.
            /// </summary>
            public bool IsFilter;
            /// <summary>It returns without being over, to go on later.</summary>
            public bool IsWaiting;
            /// <summary>An exception was thrown since its last line. It may have left the frame, or code outside the build has caught it.</summary>
            public bool MayBeOver;
        }

        sealed class Stop : IDisposable
        {
            readonly Recorder recorder;
            public Stop(Recorder recorder) { this.recorder = recorder; }
            public void Dispose()
            {
                recorder.ended = true;
                recorder.clock.Stop();
                AppDomain.CurrentDomain.FirstChanceException -= recorder.Thrown;
                Active.Value = null;
            }
        }
    }
}
