using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Client;
using Microsoft.Xrm.Sdk.Query;

namespace Contoso.Sales
{
    /// <summary>One small plug-in for each kind of code a recording has to get right.</summary>
    public class CodeShapes : PluginBase
    {
        readonly string unsecure;

        public CodeShapes(string unsecure, string secure) { this.unsecure = unsecure ?? secure ?? "none"; }

        protected override void Run(IPluginExecutionContext context, IOrganizationService service, ITracingService trace)
        {
            var shape = (string)context.InputParameters["Shape"];
            object answer;
            switch (shape)
            {
                case "lambda": answer = Lambda(3); break;
                case "async": answer = Twice(21).GetAwaiter().GetResult(); break;
                case "iterator": answer = Squares(3).Sum(); break;
                case "generic": answer = First(new[] { 7, 8 }); break;
                case "caught": answer = Caught("no number"); break;
                case "loop": answer = Loop(20000); break;
                case "endless": answer = Endless(); break;
                case "endlesscalls": answer = EndlessCalls(); break;
                case "dependency": answer = Pricing.Discount.For(2000m); break;
                case "chatty": answer = Chatty(trace); break;
                case "noise": answer = Noise(trace); break;
                case "local": answer = Local(3); break;
                case "earlybound": answer = EarlyBound(service, (EntityReference)context.InputParameters["Target"]); break;
                case "ownerror": answer = OwnError(5); break;
                case "collection": answer = Collection(); break;
                case "lazy": answer = Lazy(); break;
                case "friend": answer = Pricing.Friends.Price(100m); break;
                case "in": answer = ((IPriced)new Priced()).Total(9m); break;
                case "words": answer = Words().GetAwaiter().GetResult(); break;
                case "chain": answer = Post(4).GetAwaiter().GetResult(); break;
                case "patient": answer = Patient().GetAwaiter().GetResult(); break;
                case "stream": answer = Streamed().GetAwaiter().GetResult(); break;
                case "filter": answer = Filtered(); break;
                case "filtercall": answer = FilteredByCall(); break;
                case "retried": answer = Retried(); break;
                case "retriedfilter": answer = RetriedAfterFilter(); break;
                case "late": answer = Late(); break;
                case "attribute": answer = Newtonsoft.Json.JsonConvert.SerializeObject(new Approval { Level = Level.High }); break;
                case "defaults": answer = Defaults(); break;
                case "sets": answer = Sets(service); break;
                case "pages": answer = Pages(service); break;
                case "latecrash": answer = LateRule.Limit(); break;
                case "yield": answer = string.Join("|", Lengths(new List<string> { "a", "bb" })); break;
                case "wrapped": answer = Wrapped(); break;
                case "long": answer = Long(); break;
                case "ref": answer = ByReference(); break;
                case "stack": answer = OnTheStack(); break;
                case "inputs": answer = string.Join("|", context.InputParameters.Select(pair => pair.Key + ":" + pair.Value?.GetType().Name)); break;
                default: throw new InvalidPluginExecutionException("Unknown shape " + shape + ", " + unsecure);
            }
            context.OutputParameters["Answer"] = Convert.ToString(answer, System.Globalization.CultureInfo.InvariantCulture);
        }

        static int Lambda(int factor)
        {
            var offset = 10;
            var numbers = new List<int> { 1, 2 };
            return numbers.Select(number =>
            {
                var product = number * factor;
                return product + offset;
            }).Sum();
        }

        static int Local(int factor)
        {
            var offset = 10;
            int Add(int number)
            {
                return number * factor + offset;
            }
            var sum = Add(1) + Add(2);
            return sum;
        }

        static string EarlyBound(IOrganizationService service, EntityReference target)
        {
            var account = (Account)service.Retrieve(target.LogicalName, target.Id, new ColumnSet("name"));
            account.Name = account.Name + "!";
            var changed = new Account { Id = account.Id, Name = account.Name };
            return changed.Name;
        }

        static int OwnError(int limit)
        {
            try
            {
                throw new LimitExceeded(limit);
            }
            catch (LimitExceeded problem)
            {
                var length = problem.Message.Length;
                return length;
            }
        }

        static int Collection()
        {
            var basket = new Basket();
            var count = basket.Count;
            return count + basket.Asked;
        }

        static int Lazy()
        {
            var asked = 0;
            var record = new Entity("account") { ["name"] = "Contoso", ["revenue"] = 5 };
            var texts = record.Attributes.Where(pair =>
            {
                asked++;
                return pair.Value is string;
            });
            var found = texts.Count();
            return asked + found;
        }

        static async Task<int> Twice(int input)
        {
            var before = input;
            await Task.Delay(5).ConfigureAwait(false);
            var doubled = before * 2;
            return doubled;
        }

        static async Task<int> Post(int amount)
        {
            var sent = await Send(amount).ConfigureAwait(false);
            // It goes on on another thread, from which it still calls, throws and returns as the same call.
            var stamped = Stamped(sent);
            try { throw new InvalidOperationException("after waiting"); }
            catch (InvalidOperationException) { return stamped; }
        }

        static int Stamped(int sent) => sent + 1;

        static async Task<T> Send<T>(T parcel)
        {
            // Long enough that the caller has to wait as well.
            await Task.Delay(50).ConfigureAwait(false);
            return parcel;
        }

        /// <summary>A variable that is set in the part of a long run that is left out, and read after waiting.</summary>
        static async Task<int> Patient()
        {
            var total = 0;
            for (var i = 0; i < 3000; i++) total += i % 2;
            var kept = 7;
            await Task.Delay(5).ConfigureAwait(false);
            for (var i = 0; i < 3000; i++) total += i % 2;
            return total + kept;
        }

        static async Task<int> Streamed()
        {
            var sum = 0;
            await foreach (var each in Numbers()) sum += each;
            return sum;
        }

        static async IAsyncEnumerable<int> Numbers()
        {
            var number = 1;
            await Task.Delay(50).ConfigureAwait(false);
            yield return number;
            number = 2;
            yield return number;
        }

        static async Task<int> Words()
        {
            var length = 0;
            foreach (var word in new[] { "a", "bb" })
            {
                length += word.Length;
                await Task.Delay(5).ConfigureAwait(false);
                length += 1;
            }
            return length;
        }

        /// <summary>The filter runs before the finally block of the method that throws.</summary>
        static int Filtered()
        {
            try
            {
                return Cleaned();
            }
            catch (Exception problem) when (problem is FormatException)
            {
                return problem.Message.Length;
            }
        }

        static int Cleaned()
        {
            var left = 1;
            try
            {
                left = 2;
                throw new FormatException("left");
            }
            finally
            {
                left = 77;
                left = left + 1;
            }
        }

        static int FilteredByCall()
        {
            try
            {
                return Cleaned();
            }
            catch (FormatException problem) when (IsLeft(problem))
            {
                return problem.Message.Length;
            }
        }

        static bool IsLeft(Exception problem)
        {
            return problem.Message == "left";
        }

        static int Retried()
        {
            var round = 0;
            return Again(() => Tidy(++round));
        }

        static int Tidy(int round)
        {
            try
            {
                return Shaky(round);
            }
            finally
            {
                GC.KeepAlive(round);
            }
        }

        static int RetriedAfterFilter()
        {
            var round = 0;
            return Again(() => Picky(++round));
        }

        static int Picky(int round)
        {
            try
            {
                return Shaky(round);
            }
            catch (FormatException problem) when (IsLeft(problem))
            {
                return 0;
            }
        }

        static int Shaky(int round)
        {
            if (round == 1) throw new FormatException("busy");
            return round;
        }

#line hidden
        /// <summary>Like a library that tries again: a recording shows nothing of it.</summary>
        static int Again(Func<int> work)
        {
            try { return work(); }
            catch (FormatException) { return work(); }
        }
#line default

        /// <summary>The value of a static field may come later than the first look at the object.</summary>
        static string Late()
        {
            LateRule.Order = "";
            var order = new LateOrder();
            order.Use();
            return LateRule.Order;
        }

        static IEnumerable<int> Lengths(List<string> words)
        {
            foreach (var word in words)
            {
                var length = word.Length;
                yield return length;
                GC.KeepAlive(words);
            }
        }

        static int Wrapped()
        {
            var basket = new Basket();
            var view = new System.Collections.ObjectModel.ReadOnlyCollection<int>(basket);
            var names = new List<string> { "a" }.AsReadOnly();
            return basket.Asked + names.Count;
        }

        static string Defaults(ConditionOperator condition = ConditionOperator.Like, DayOfWeek day = DayOfWeek.Friday, Pricing.Rounding rounding = Pricing.Rounding.Up)
        {
            const Pricing.Rounding none = Pricing.Rounding.None;
            return condition + "|" + day + "|" + rounding + "|" + none + "|" + ((HandledByAttribute)Attribute.GetCustomAttribute(typeof(Approval), typeof(HandledByAttribute))).Day;
        }

        /// <summary>Between the first and the last steps of a long run, a trace still says which method it is from.</summary>
        static int Chatty(ITracingService trace)
        {
            var rounds = 0;
            while (rounds < 2500) rounds = Say(trace, rounds);
            return rounds;
        }

        static int Say(ITracingService trace, int round)
        {
            trace.Trace("round {0}", round);
            return round + 1;
        }

        static int Sets(IOrganizationService service)
        {
            var names = new HashSet<string> { "a" };
            var pair = (Level: 2, Name: "b");
            var query = new QueryByAttribute("con_setting") { ColumnSet = new ColumnSet("con_value") };
            query.AddAttributeValue("con_name", "ApprovalLimit");
            var found = service.RetrieveMultiple(query).Entities.Count;
            return names.Count + pair.Level + found;
        }

        static int Pages(IOrganizationService service)
        {
            var found = 0;
            var query = new QueryExpression("con_setting") { PageInfo = new PagingInfo { PageNumber = 1, Count = 50 } };
            found += service.RetrieveMultiple(query).Entities.Count;
            query.PageInfo.PageNumber++;
            query.PageInfo.PagingCookie = "<cookie page=\"1\"/>";
            found += service.RetrieveMultiple(query).Entities.Count;
            var simple = new QueryByAttribute("con_setting") { PageInfo = new PagingInfo { PageNumber = 3 } };
            found += service.RetrieveMultiple(simple).Entities.Count;
            simple.PageInfo = new PagingInfo { Count = 10 };
            found += service.RetrieveMultiple(simple).Entities.Count;
            return found + new OrganizationServiceContext(service).CreateQuery("con_setting").ToList().Count;
        }

        static int Long()
        {
            var text = new string('x', 50000);
            return text.Length;
        }

        static IEnumerable<int> Squares(int count)
        {
            for (var i = 1; i <= count; i++)
            {
                var square = i * i;
                yield return square;
            }
        }

        static T First<T>(IEnumerable<T> items)
        {
            var first = items.First();
            return first;
        }

        static int Caught(string text)
        {
            var result = -1;
            try
            {
                result = int.Parse(text);
            }
            catch (FormatException)
            {
                result = 0;
            }
            finally
            {
                result += 1;
            }
            return result;
        }

        static int Loop(int rounds)
        {
            var sum = 0;
            for (var i = 0; i < rounds; i++)
            {
                sum += i % 7;
            }
            var done = sum;
            return done;
        }

        static int Endless()
        {
            var rounds = 0;
            while (rounds >= 0)
            {
                rounds = rounds % 1000 + 1;
            }
            return rounds;
        }

        /// <summary>Every round calls a method, throws and catches.</summary>
        static int EndlessCalls()
        {
            var rounds = 0;
            while (rounds >= 0)
            {
                try
                {
                    rounds = Next(rounds);
                }
                catch (FormatException)
                {
                    rounds = 1;
                }
            }
            return rounds;
        }

        /// <summary>A task swallows the exception that stops the run, and no line of the build notices.</summary>
        public static void Swallowed() => Task.Run(() => Endless()).ContinueWith(ended => ended.Exception).Wait();

        static int Next(int rounds)
        {
            var next = rounds + 1;
            if (next % 100 == 0) throw new FormatException();
            return next;
        }

        /// <summary>Traces much that cannot be packed, and crashes at the end.</summary>
        static int Noise(ITracingService trace)
        {
            var bytes = new byte[7000];
            var random = new Random(1);
            for (var i = 0; i < 1000; i++)
            {
                random.NextBytes(bytes);
                trace.Trace(Convert.ToBase64String(bytes));
            }
            string nothing = null;
            return nothing.Length;
        }

        ref struct Held<T> { public T Value; }

        /// <summary>Types that live on the stack only, one of this build and one of another file, as a JSON reader is.</summary>
        static int OnTheStack()
        {
            var held = new Held<int> { Value = 2 };
            var tally = new Pricing.Tally { Count = 3 };
            return held.Value + tally.Count;
        }

        static int ByReference()
        {
            var number = 1;
            Raise(ref number, out var before);
            return number + before;
        }

        static void Raise(ref int number, out int before)
        {
            before = number;
            number += 1;
        }
    }
}
