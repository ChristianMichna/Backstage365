#nullable enable
using System.Reflection;
using Xunit;

// One test measures the memory of the whole process.
[assembly: CollectionBehavior(DisableTestParallelization = true)]

namespace PluginToolkit.Tests;

public class RunTests
{
    static RunTests() => Assemblies.Install();

    static Assembly Sales(List<Method> methods) => Assemblies.Load(Convert.FromBase64String(Sandbox.File("Contoso.Sales.dll")), Convert.FromBase64String(Sandbox.File("Contoso.Sales.pdb")), [], methods);

    static Recorded Shape(string shape, string configuration = "Debug", bool symbols = true)
    {
        var request = Sandbox.Run("CodeShapes", new Input { Name = "Shape", Type = "String", Value = shape }, new Input { Name = "Target", Type = "EntityReference", Table = "account", Value = Sandbox.Account.ToString() });
        request.Assembly = Sandbox.File("Contoso.Sales.dll", configuration);
        request.Symbols = symbols ? Sandbox.File("Contoso.Sales.pdb", configuration) : null!;
        return new Sandbox().Record(request);
    }

    /// <summary>Right after an update Dataverse can have the same version of the helper twice in one process.</summary>
    [Fact]
    public void Records_the_lines_also_when_the_helper_is_loaded_a_second_time()
    {
        var helper = typeof(RunTests).Assembly;
        var second = Assembly.Load(File.ReadAllBytes(helper.Location));
        Assert.All([helper, second, helper], each => Assert.NotEqual(0, each.GetType(typeof(RunTests).FullName!)!.GetMethod(nameof(LinesOfARun))!.Invoke(null, null)));
    }

    public static int LinesOfARun() => Shape("local").Events("l").Count();

    [Fact]
    public void Lists_the_plugin_classes_of_a_build()
    {
        var (rolledBack, text) = new Sandbox().Send(new Request { Do = "describe", Assembly = Sandbox.File("Contoso.Sales.dll"), Dependencies = [Sandbox.File("Contoso.Pricing.dll"), Sandbox.File("Microsoft.Bcl.AsyncInterfaces.dll")] });
        var build = Sandbox.Read<Description>(text);
        Assert.False(rolledBack);
        Assert.Equal(["Contoso.Sales.ApproveOpportunity", "Contoso.Sales.CleanPhone", "Contoso.Sales.CodeShapes", "Contoso.Sales.Names", "Contoso.Sales.PlanVisit", "Contoso.Sales.WatchAccount"], build.Classes);
        Assert.Equal(("Contoso.Sales", "1.5.0.0"), (build.Assembly, build.Version));
        Assert.Empty(build.Missing);
    }

    [Fact]
    public void Refuses_a_tool_that_counts_on_another_version()
    {
        var request = Sandbox.Run("ApproveOpportunity", Sandbox.Target);
        request.Helper = "0.9.0.0";
        var (rolledBack, text) = new Sandbox().Send(request);
        Assert.Equal((true, "PTK1-VERSION:" + Sandbox.Version), (rolledBack, text));
    }

    [Fact]
    public void Names_the_assemblies_a_build_needs_and_did_not_bring()
    {
        var (_, text) = new Sandbox().Send(new Request { Do = "describe", Assembly = Sandbox.File("Contoso.Sales.dll") });
        Assert.Equal(["Contoso.Pricing", "Microsoft.Bcl.AsyncInterfaces"], Sandbox.Read<Description>(text).Missing);
    }

    [Fact]
    public void Runs_the_plugin_with_the_services_of_the_call_and_returns_its_answer()
    {
        var sandbox = new Sandbox().WithValue(80000);
        var run = sandbox.Record(Sandbox.Run("ApproveOpportunity", Sandbox.Target));
        Assert.Null(run.Error);
        Assert.Equal("2", run.Output("ApprovalCount"));
        Assert.Equal(["Approval 1: Framework 2027", "Approval 2: Framework 2027"], sandbox.Created.Select(row => row["subject"]));
        Assert.Equal(["2 approvals"], run.Events("t").Select(entry => entry[2]));
    }

    [Fact]
    public void Rolls_back_unless_the_data_shall_stay()
    {
        var request = Sandbox.Run("ApproveOpportunity", Sandbox.Target);
        Assert.True(new Sandbox().WithValue(1).Send(request).RolledBack);
        request.Keep = true;
        Assert.False(new Sandbox().WithValue(1).Send(request).RolledBack);
        // The plug-in fails, and then Dataverse would not have kept anything either.
        Assert.True(new Sandbox().Send(request).RolledBack);
    }

    [Fact]
    public void An_answer_in_an_error_has_no_readable_data_for_logs_on_the_way()
    {
        Assert.Matches("^PTK1:[A-Za-z0-9_-]+$", new Sandbox().Send(Sandbox.Run("ApproveOpportunity", Sandbox.Target)).Text);
    }

    [Fact]
    public void Shows_the_line_of_a_crash_behind_the_error_the_base_class_makes_of_it()
    {
        var run = new Sandbox().Record(Sandbox.Run("ApproveOpportunity", Sandbox.Target));
        Assert.StartsWith("The operation failed", run.Error);
        Assert.Equal("System.NullReferenceException", run.Raw.Events[run.Raw.Error.At][2]);
        Assert.Equal(16, run.CrashLine);
        Assert.Equal([10, 11, 14, 15, 16], run.Lines("ApproveOpportunity.Run").Where(line => line > 9));
        Assert.Equal(["null"], run.Values("ApproveOpportunity.Run", "value"));
        Assert.Equal(["50000"], run.Values("ApproveOpportunity.Run", "limit"));
        Assert.EndsWith("ApproveOpportunity.cs", run.Raw.Methods.Single(method => method.Name == "ApproveOpportunity.Run").File);
    }

    [Fact]
    public void Names_the_services_the_way_the_code_does()
    {
        var run = new Sandbox().Record(Sandbox.Run("ApproveOpportunity", Sandbox.Target));
        Assert.Equal(["IOrganizationService"], run.Values("ApproveOpportunity.Run", "service"));
        Assert.Equal(["ITracingService"], run.Values("ApproveOpportunity.Run", "trace"));
        Assert.Equal([$"message: con_ApproveOpportunity\nstage: 30\ndepth: 1\ninputs:\n  Target: opportunity {Sandbox.Opportunity}"], run.Values("ApproveOpportunity.Run", "context"));
        Assert.DoesNotContain(run.Events("v"), entry => ((string)entry[3]).StartsWith("Run"));
    }

    [Fact]
    public void Writes_down_what_was_asked_and_answered()
    {
        var calls = new Sandbox().Record(Sandbox.Run("ApproveOpportunity", Sandbox.Target)).Events("c").ToList();
        Assert.Equal([("Retrieve", "opportunity"), ("RetrieveMultiple", "con_setting")], calls.Select(call => ((string)call[2], (string)call[3])));
        Assert.Equal($"id: {Sandbox.Opportunity}\ncolumns: name, estimatedvalue, ownerid", calls[0][4]);
        Assert.Contains("ownerid: systemuser 11111111-0000-4000-8000-000000000001 (Anna Berger)", (string)calls[0][5]);
        Assert.Equal("con_setting\n  columns: con_value\n  and\n    con_name Equal \"ApprovalLimit\"", calls[1][4]);
    }

    [Fact]
    public void A_refused_call_is_the_reason_of_the_crash()
    {
        var target = Sandbox.Target;
        target.Value = "00000000-0000-4000-8000-000000000000";
        var run = new Sandbox().Record(Sandbox.Run("ApproveOpportunity", target));
        Assert.Contains("Does Not Exist", (string)run.Events("c").Single()[6]);
        Assert.Equal(11, run.CrashLine);
    }

    [Theory]
    [InlineData("lambda", "29")]
    [InlineData("local", "29")]
    [InlineData("async", "42")]
    [InlineData("iterator", "14")]
    [InlineData("generic", "7")]
    [InlineData("caught", "1")]
    [InlineData("dependency", "0.1")]
    [InlineData("friend", "75.00")]
    [InlineData("ref", "3")]
    [InlineData("stack", "5")]
    [InlineData("in", "18")]
    [InlineData("words", "5")]
    [InlineData("chain", "5")]
    [InlineData("patient", "3007")]
    [InlineData("stream", "3")]
    [InlineData("filter", "4")]
    [InlineData("yield", "1|2")]
    [InlineData("wrapped", "1")]
    [InlineData("attribute", "{\"Level\":\"High\"}")]
    [InlineData("defaults", "Like|Friday|Up|None|Friday")]
    [InlineData("sets", "4")]
    [InlineData("earlybound", "Contoso!")]
    [InlineData("ownerror", "11")]
    [InlineData("collection", "4")]
    [InlineData("lazy", "3")]
    public void Recording_does_not_change_what_the_code_does(string shape, string answer)
    {
        Assert.Equal($"\"{answer}\"", Shape(shape, symbols: false).Output("Answer"));
        foreach (var run in new[] { Shape(shape), Shape(shape, "Release") })
        {
            Assert.Equal($"\"{answer}\"", run.Output("Answer"));
            Assert.NotEmpty(run.Events("l"));
        }
    }

    /// <summary>A query of LINQ and a RetrieveMultipleRequest go through Execute, and are still queries of a table.</summary>
    [Fact]
    public void Names_the_table_of_a_query_that_goes_through_Execute() => Assert.All(Shape("pages").Events("c"), call => Assert.Equal("con_setting", call[3]));

    /// <summary>A file the environment has is not sent along, and it can have such a type too, as System.Text.Json has its reader.</summary>
    [Fact]
    public void Leaves_out_a_ref_struct_of_a_file_the_environment_has()
    {
        var pricing = new Lazy<Assembly>(() => Assembly.Load(Convert.FromBase64String(Sandbox.File("Contoso.Pricing.dll"))));
        Assembly? OfTheEnvironment(object? _, ResolveEventArgs wanted) => new AssemblyName(wanted.Name).Name == "Contoso.Pricing" ? pricing.Value : null;
        AppDomain.CurrentDomain.AssemblyResolve += OfTheEnvironment;
        try
        {
            var request = Sandbox.Run("CodeShapes", new Input { Name = "Shape", Type = "String", Value = "stack" });
            request.Dependencies = [Sandbox.File("Newtonsoft.Json.dll")];
            Assert.Equal("\"5\"", new Sandbox().Record(request).Output("Answer"));
        }
        finally { AppDomain.CurrentDomain.AssemblyResolve -= OfTheEnvironment; }
    }

    [Fact]
    public void Shows_early_bound_records_and_own_exceptions_by_what_the_sdk_has_stored()
    {
        string Contoso(string name) => $"account {Sandbox.Account}\n  name: \"{name}\"\n  accountid: {Sandbox.Account}";
        Assert.Equal([Contoso("Contoso"), Contoso("Contoso!")], Shape("earlybound").Values("CodeShapes.EarlyBound", "account"));
        Assert.Equal(["LimitExceeded\n  limit: 5"], Shape("ownerror").Values("CodeShapes.OwnError", "problem"));
        Assert.Equal(["Basket\n  items: [3]\n    1\n    2\n    3\n  asked: 0", "Basket\n  items: [3]\n    1\n    2\n    3\n  asked: 1"], Shape("collection").Values("CodeShapes.Collection", "basket"));
    }

    [Theory]
    [InlineData("local", "CodeShapes.Local < CodeShapes.Local < CodeShapes.Run < PluginBase.Execute", 2)]
    [InlineData("lambda", "CodeShapes.Lambda < CodeShapes.Lambda < CodeShapes.Run < PluginBase.Execute", 2)]
    [InlineData("filter", "CodeShapes.Cleaned < CodeShapes.Filtered < CodeShapes.Run < PluginBase.Execute", 1)]
    [InlineData("filtercall", "CodeShapes.IsLeft < CodeShapes.FilteredByCall < CodeShapes.Run < PluginBase.Execute", 1)]
    public void Knows_which_method_has_called_another_also_when_one_line_calls_several(string shape, string calls, int times)
    {
        var run = Shape(shape);
        Assert.Equal(times, run.Events("e").Select(entry => string.Join(" < ", run.Callers(Convert.ToInt32(entry[1])))).Count(each => each == calls));
    }

    /// <summary>The first try has ended with an exception, and nothing says so before the second one begins.</summary>
    [Theory]
    [InlineData("retried", "CodeShapes.Tidy < CodeShapes.Retried")]
    [InlineData("retriedfilter", "CodeShapes.Picky < CodeShapes.RetriedAfterFilter")]
    public void Names_no_caller_that_may_be_over(string shape, string calls)
    {
        var run = Shape(shape);
        Assert.Null(run.Error);
        var inner = calls.Split(" < ")[0];
        var outer = calls.Split(" < ")[1];
        Assert.Equal([$"{calls} < {outer} < CodeShapes.Run < PluginBase.Execute", $"{calls} < ?"], run.Events("e").Select(entry => string.Join(" < ", run.Callers(Convert.ToInt32(entry[1])))).Where(each => each.StartsWith(inner, StringComparison.Ordinal)));
    }

    [Fact]
    public void Shows_the_variables_a_lambda_shares_with_its_method()
    {
        var run = Shape("lambda");
        Assert.All(run.Values("CodeShapes.Lambda", "offset"), offset => Assert.Equal("10", offset));
        Assert.Contains("3", run.Values("CodeShapes.Lambda", "factor"));
        Assert.Equal(["3", "6"], run.Values("CodeShapes.Lambda", "product"));
        Assert.Equal(["1", "2"], run.Values("CodeShapes.Lambda", "number"));
    }

    [Fact]
    public void Shows_the_variables_of_async_methods_and_iterators()
    {
        // Not the zero they have before the code writes to them.
        Assert.Equal(["42"], Shape("async").Values("CodeShapes.Twice", "doubled"));
        Assert.Equal(["21"], Shape("async").Values("CodeShapes.Twice", "before").Distinct());
        Assert.Equal(["1", "4", "9"], Shape("iterator").Values("CodeShapes.Squares", "square").Distinct());
    }

    [Theory]
    [InlineData("Debug")]
    // Here the state machine is a struct, which is boxed when it waits for the first time.
    [InlineData("Release")]
    public void Keeps_an_async_method_one_call_also_after_it_has_waited(string configuration)
    {
        var run = Shape("chain", configuration);
        foreach (var method in new[] { "CodeShapes.Post", "CodeShapes.Send" })
        {
            var frame = Assert.Single(run.Frames(method));
            // Noted a second time, with the same caller. By that the window knows that it has waited.
            var begun = run.Events("e").Where(entry => Convert.ToInt32(entry[1]) == frame).ToList();
            Assert.Equal(2, begun.Count);
            Assert.Equal(begun[0], begun[1]);
        }
        var send = Assert.Single(run.Frames("CodeShapes.Send"));
        Assert.Equal(["CodeShapes.Send", "CodeShapes.Post", "CodeShapes.Run", "PluginBase.Execute"], run.Callers(send));
        // What it does after waiting belongs to it as well.
        var post = Assert.Single(run.Frames("CodeShapes.Post"));
        Assert.Equal(["CodeShapes.Stamped", "CodeShapes.Post", "CodeShapes.Run", "PluginBase.Execute"], run.Callers(Assert.Single(run.Frames("CodeShapes.Stamped"))));
        Assert.Equal(post, Convert.ToInt32(Assert.Single(run.Events("x"))[1]));
        // Known since before it has waited, so it is not noted as changed again.
        Assert.Equal(["4"], run.Values("CodeShapes.Send", "parcel"));
    }

    /// <summary>Its "await" ends nothing either, but behind a "yield return" it goes on only when asked, like any iterator.</summary>
    [Fact]
    public void Goes_on_behind_a_yield_return_of_an_async_iterator_as_a_new_call()
    {
        var run = Shape("stream");
        var frames = run.Frames("CodeShapes.Numbers");
        // Up to the first value, from there to the second and from there to the end. Only the first of them has waited.
        Assert.Equal(3, frames.Count);
        Assert.Equal(4, run.Events("e").Count(entry => frames.Contains(Convert.ToInt32(entry[1]))));
        Assert.Contains("2", run.Values("CodeShapes.Numbers", "number"));
    }

    [Fact]
    public async Task Shortening_keeps_that_a_method_has_waited()
    {
        var methods = new List<Method>();
        var build = Sales(methods);
        var recorder = new Recorder(methods);
        var post = build.GetType("Contoso.Sales.CodeShapes")!.GetMethod("Post", BindingFlags.NonPublic | BindingFlags.Static)!;
        using (recorder.Start()) Assert.Equal(5, await (Task<int>)post.Invoke(null, [4])!);
        var events = recorder.Finish(new Microsoft.Xrm.Sdk.ParameterCollection(), null).Events;

        Assert.Equal(events.Count, Recorder.Shorten(events, null, 100).Count);
    }

    [Fact]
    public void Keeps_what_a_long_run_needs_of_a_method_that_has_waited()
    {
        var run = Shape("patient");
        Assert.NotEmpty(run.Events("skip"));
        Assert.Equal(["7"], run.Values("CodeShapes.Patient", "kept"));
    }

    /// <summary>When the runtime sets static fields differs between .NET Framework and this one, so there is no fixed answer here.</summary>
    [Theory]
    [InlineData("Debug")]
    [InlineData("Release")]
    public void Looking_at_an_object_does_not_run_the_static_fields_of_its_class(string configuration) =>
        Assert.Equal(Shape("late", configuration, false).Output("Answer"), Shape("late", configuration).Output("Answer"));

    [Fact]
    public void Shows_the_line_of_a_crash_in_a_static_field()
    {
        var run = Shape("latecrash");
        Assert.Equal("System.FormatException", run.Raw.Events[run.Raw.Error.At][2]);
        Assert.Contains(run.CrashLine, run.Lines("Late.Read"));
    }

    [Fact]
    public void Leaves_out_a_variable_that_a_state_machine_has_lost_while_it_waited()
    {
        Assert.Equal(["\"a\"", "\"bb\""], Shape("words", "Release").Values("CodeShapes.Words", "word"));
        Assert.Equal(["1", "2"], Shape("yield", "Release").Values("CodeShapes.Lengths", "length"));
    }

    [Fact]
    public void Shows_sets_pairs_and_simple_queries()
    {
        var run = Shape("sets");
        Assert.Equal(["[1]\n  \"a\""], run.Values("CodeShapes.Sets", "names"));
        Assert.Equal(["(2, \"b\")"], run.Values("CodeShapes.Sets", "pair"));
        Assert.Equal("con_setting\n  columns: con_value\n  con_name: \"ApprovalLimit\"", run.Events("c").Single()[4]);
    }

    [Fact]
    public void Shows_which_page_a_query_asks_for()
    {
        var requests = Shape("pages").Events("c").Select(call => call[4]);
        Assert.Equal(
            [
                "con_setting\n  columns: \n  page: 1, 50 per page",
                "con_setting\n  columns: \n  page: 2, 50 per page\n  paging cookie: <cookie page=\"1\"/>",
                "con_setting\n  columns: null\n  page: 3",
                "con_setting\n  columns: null\n  page: 10 per page",
                "Query: con_setting\n    columns: *",
            ],
            requests);
    }

    [Fact]
    public void Looks_into_a_read_only_list_and_cuts_a_long_text()
    {
        Assert.Equal(["[1]\n  \"a\""], Shape("wrapped").Values("CodeShapes.Wrapped", "names"));
        Assert.Equal("\"" + new string('x', 999) + "…", Shape("long").Values("CodeShapes.Long", "text").Single());
    }

    [Fact]
    public void Shows_the_variables_of_a_finally_block_that_runs_after_the_filter_of_a_caller()
    {
        var run = Shape("filter");
        Assert.Equal(["1", "2", "77", "78"], run.Values("CodeShapes.Cleaned", "left"));
    }

    [Fact]
    public void Follows_an_exception_the_code_has_caught_itself()
    {
        var run = Shape("caught");
        Assert.Null(run.Error);
        Assert.Contains("System.FormatException", run.Events("x").Select(entry => entry[2]));
        Assert.Equal(["-1", "0", "1"], run.Values("CodeShapes.Caught", "result"));
    }

    [Fact]
    public void Keeps_the_start_and_the_end_of_a_long_loop()
    {
        var run = Shape("loop");
        Assert.InRange(run.Raw.Events.Count, 7000, 7100);
        Assert.True((int)run.Events("skip").Single()[1] > 10000);
        var last = run.Values("CodeShapes.Loop", "done");
        Assert.Equal(run.Output("Answer"), $"\"{last[^1]}\"");
    }

    [Fact]
    public void Says_of_every_call_and_trace_which_method_it_is_from()
    {
        var run = Shape("chatty");
        Assert.Single(run.Events("skip"));
        Assert.Equal(2500, run.Events("t").Count());
        // Whoever reads it must not take the last line before the gap for the one that has written them.
        var gap = run.Raw.Events.FindIndex(entry => (string)entry[0] == "skip");
        Assert.Equal(EventLog.First, gap);
        var begun = run.Events("e").Select(entry => entry[1]).ToList();
        Assert.Equal(begun.Distinct().Count(), begun.Count);
        Assert.Subset(begun.ToHashSet(), run.Events("t").Select(entry => entry[1]).ToHashSet());
    }

    /// <summary>Methods that begin and end anywhere in a long run, and some that go on until its end.</summary>
    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    public void A_long_run_counts_what_it_leaves_out_and_repeats_nothing(int seed)
    {
        var random = new Random(seed);
        var log = new EventLog();
        var running = new List<int>();
        var added = 0;
        void Add(params object[] entry) { log.Add(entry); added++; }
        for (var frame = 1; added < 30_000; frame++)
        {
            Add("e", frame, 0);
            running.Add(frame);
            for (var times = random.Next(40); times > 0; times--)
            {
                var one = running[random.Next(running.Count)];
                if (random.Next(5) == 0) Add("t", one, "text");
                else if (random.Next(3) == 0) Add("v", one, "x" + random.Next(3), "int", "1");
                else Add("l", one, times, 0);
            }
            if (running.Count > 20) { log.End(running[10]); running.RemoveAt(10); }
        }
        var taken = log.Take();
        var skipped = (int)taken.Single(entry => (string)entry[0] == "skip")[1];
        Assert.Equal(added, taken.Count - 1 + skipped);
        Assert.Equal(taken.Count, taken.Distinct().Count());
        var begun = taken.Where(entry => (string)entry[0] == "e").Select(entry => entry[1]).ToHashSet();
        Assert.All(taken.Where(entry => (string)entry[0] is "t" or "l"), entry => Assert.Contains(entry[1], begun));
    }

    [Fact]
    public void Shortens_a_recording_dataverse_would_not_let_through_but_keeps_the_crash()
    {
        var (_, text) = new Sandbox().Send(Sandbox.Run("CodeShapes", new Input { Name = "Shape", Type = "String", Value = "noise" }));
        Assert.InRange(text.Length, 1, 4_000_000);
        var run = new Recorded(Sandbox.Read<Recording>(text));
        Assert.Equal(1001, run.Events("t").Count());
        Assert.Equal("System.NullReferenceException", run.Raw.Events[run.Raw.Error.At][2]);
        Assert.Contains("null", run.Values("CodeShapes.Noise", "nothing"));
    }

    [Theory]
    [InlineData("Endless")]
    [InlineData("EndlessCalls")]
    // The run is over although the code has made nothing of the exception. Its data must not stay.
    [InlineData("Swallowed")]
    public void Ends_an_endless_loop_and_keeps_the_recording(string method)
    {
        var methods = new List<Method>();
        var build = Sales(methods);
        var recorder = new Recorder(methods, TimeSpan.FromSeconds(3));
        var endless = build.GetType("Contoso.Sales.CodeShapes")!.GetMethod(method, BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Static)!;
        Exception? error = null;
        var before = GC.GetTotalMemory(true);
        using (recorder.Start())
        {
            try { endless.Invoke(null, null); }
            catch (Exception stopped) { error = stopped.InnerException; }
        }
        // Dataverse stops a sandbox that takes too much memory, and the recording would be lost.
        Assert.InRange(GC.GetTotalMemory(true) - before, long.MinValue, 40_000_000);
        var run = new Recorded(recorder.Finish([], error));
        Assert.Equal("System.TimeoutException", run.Raw.Error.Type);
        Assert.NotEmpty(run.Lines("CodeShapes." + (method == "Swallowed" ? "Endless" : method)));
        var begun = run.Events("e").Select(entry => entry[1]).ToHashSet();
        Assert.All(run.Events("l"), line => Assert.Contains(line[1], begun));
    }

    [Fact]
    public async Task Code_that_runs_on_after_the_run_is_not_recorded()
    {
        var methods = new List<Method>();
        var build = Sales(methods);
        var recorder = new Recorder(methods);
        var goOn = new TaskCompletionSource();
        Task<object?> late;
        using (recorder.Start())
            late = Task.Run(async () =>
            {
                await goOn.Task;
                return build.GetType("Contoso.Sales.CodeShapes")!.GetMethod("Lambda", BindingFlags.NonPublic | BindingFlags.Static)!.Invoke(null, [3]);
            });
        goOn.SetResult();
        Assert.Equal(29, await late);
        Assert.Empty(recorder.Finish([], null).Events);
    }

    [Fact]
    public void Reads_the_old_pdb_format_of_windows()
    {
        var path = typeof(RunTests).Assembly.GetCustomAttributes<AssemblyMetadataAttribute>().Single(entry => entry.Key == "Polly").Value;
        var methods = new List<Method>();
        var polly = Assemblies.Load(File.ReadAllBytes(path + ".dll"), File.ReadAllBytes(path + ".pdb"), [], methods);
        var recorder = new Recorder(methods);
        var tries = 0;
        using (recorder.Start())
        {
            var handle = polly.GetType("Polly.Policy")!.GetMethods().Single(method => method.Name == "Handle" && method.GetParameters().Length == 0).MakeGenericMethod(typeof(FormatException)).Invoke(null, null);
            var retry = polly.GetTypes().SelectMany(type => type.GetMethods()).First(method => method.Name == "Retry" && !method.IsGenericMethod && method.GetParameters().Length == 2 && method.GetParameters()[1].ParameterType == typeof(int));
            var policy = retry.Invoke(null, [handle, 3])!;
            policy.GetType().GetMethod("Execute", [typeof(Action)])!.Invoke(policy, [() => { if (++tries < 3) throw new FormatException(); }]);
        }
        Assert.Equal(3, tries);
        Assert.NotEmpty(new Recorded(recorder.Finish([], null)).Lines("RetryEngine.Implementation"));
    }

    [Fact]
    public void Runs_without_a_pdb_and_then_shows_only_the_calls()
    {
        var request = Sandbox.Run("ApproveOpportunity", Sandbox.Target);
        request.Symbols = null!;
        var run = new Sandbox().WithValue(1).Record(request);
        Assert.Equal("1", run.Output("ApprovalCount"));
        Assert.Empty(run.Events("l"));
        Assert.Equal(3, run.Events("c").Count());
    }

    [Fact]
    public void Gives_the_plugin_every_type_of_input_as_the_sdk_has_it()
    {
        Input Plain(string type, string value) => new() { Name = type, Type = type, Value = value };
        var run = new Sandbox().Record(Sandbox.Run("CodeShapes",
            Plain("String", "a"), Plain("Boolean", "true"), Plain("DateTime", "2026-12-31T10:00:00Z"), Plain("Decimal", "1.5"), Plain("Float", "1.5"), Plain("Integer", "3"),
            Plain("Money", "9.99"), Plain("Picklist", "100000001"), Plain("Guid", Sandbox.Opportunity.ToString()), Sandbox.Target,
            new Input { Name = "Record", Type = "Entity", Table = "account", Items = [new Input { Name = "name", Type = "String", Value = "Contoso" }] },
            new Input { Name = "Texts", Type = "StringArray", Items = [Plain("String", "a")] },
            new Input { Name = "Shape", Type = "String", Value = "inputs" }));
        Assert.Equal("\"String:String|Boolean:Boolean|DateTime:DateTime|Decimal:Decimal|Float:Double|Integer:Int32|Money:Money|Picklist:OptionSetValue|Guid:Guid|Target:EntityReference|Record:Entity|Texts:String[]|Shape:String\"", run.Output("Answer"));
    }

    [Theory]
    [InlineData("Decimal", "1,5")]
    [InlineData("Float", "1,5")]
    [InlineData("Money", "1,5")]
    [InlineData("Integer", "99999999999")]
    [InlineData("Guid", "x")]
    public void Says_which_input_has_a_wrong_value_without_showing_it_to_logs(string type, string value)
    {
        var (rolledBack, text) = new Sandbox().Send(Sandbox.Run("CodeShapes", new Input { Name = "Amount", Type = type, Value = value }));
        Assert.True(rolledBack);
        Assert.Equal($"The value of Amount is no {type}.", text);
    }

    [Fact]
    public void Says_that_a_pdb_is_from_another_build()
    {
        var request = Sandbox.Run("ApproveOpportunity", Sandbox.Target);
        request.Symbols = Sandbox.File("Contoso.Sales.pdb", "Release");
        Assert.Equal("The PDB does not belong to this DLL. Build the project again.", new Sandbox().Send(request).Text);
    }
}
