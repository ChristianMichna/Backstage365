using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using Mono.Cecil;
using Mono.Cecil.Cil;
using Mono.Cecil.Rocks;

namespace PluginToolkit
{
    /// <summary>
    /// Weaves one method. Everything the PDB says goes by the old offsets of the instructions, which stay on them until the
    /// build is written.
    /// </summary>
    sealed class MethodWeaver
    {
        readonly MethodDefinition method;
        readonly MethodBody body;
        readonly ProbeCalls probe;
        readonly RefStructs refStructs;
        readonly ILProcessor il;
        readonly VariableDefinition frame;
        readonly bool isStateMachine;
        /// <summary>The state machine of an async method: what waits goes on later, as the same call.</summary>
        readonly bool canWait;
        readonly List<ScopeDebugInformation> scopes;
        readonly List<StateMachineScope> stateScopes;
        /// <summary>The numbers of the variables, and where the code writes them.</summary>
        readonly ILookup<int, int> writes;
        readonly Dictionary<string, int> fieldWrites;
        /// <summary>Where the code notes the state of a state machine.</summary>
        readonly List<Instruction> states;
        readonly List<int> resumes;

        public MethodWeaver(MethodDefinition method, ProbeCalls probe, RefStructs refStructs)
        {
            this.method = method;
            this.probe = probe;
            this.refStructs = refStructs;
            body = method.Body;
            body.SimplifyMacros();
            il = body.GetILProcessor();
            frame = new VariableDefinition(method.Module.TypeSystem.Int32);
            isStateMachine = method.Name == "MoveNext" && IsOfCompiler(method.DeclaringType);
            // An async iterator hands a value to its caller and goes on only when asked, like any iterator.
            canWait = isStateMachine && Implements("IAsyncStateMachine") && !Implements("IAsyncEnumerator`1");
            scopes = method.DebugInformation.GetScopes().Where(scope => scope.HasVariables).ToList();
            stateScopes = method.CustomDebugInformations.OfType<StateMachineScopeDebugInformation>().SelectMany(found => found.Scopes).ToList();
            writes = body.Instructions.Where(instruction => instruction.OpCode == OpCodes.Stloc || instruction.OpCode == OpCodes.Ldloca)
                .ToLookup(instruction => ((VariableDefinition)instruction.Operand).Index, instruction => instruction.Offset);
            fieldWrites = FirstFieldWrites(method);
            states = isStateMachine
                ? body.Instructions.Where(instruction => instruction.OpCode == OpCodes.Stfld && ((FieldReference)instruction.Operand).Name == "<>1__state").ToList()
                : new List<Instruction>();
            resumes = Resumes(states);
        }

        bool Implements(string name) => method.DeclaringType.Interfaces.Any(each => each.InterfaceType.Name == name);

        /// <summary>Its own type, as its code refers to it.</summary>
        TypeReference Self => method.DeclaringType.HasGenericParameters
            ? method.DeclaringType.MakeGenericInstanceType(method.DeclaringType.GenericParameters.ToArray<TypeReference>())
            : (TypeReference)method.DeclaringType;

        /// <param name="number">The number of the method in the recording.</param>
        public void Weave(List<SequencePoint> lines, int number)
        {
            var starts = body.Instructions.ToDictionary(instruction => instruction.Offset);
            var first = body.Instructions[0];
            body.Variables.Add(frame);
            body.InitLocals = true;

            var moved = new Dictionary<Instruction, Instruction>();
            foreach (var point in lines.GroupBy(line => line.Offset).Select(same => same.First()))
                if (starts.TryGetValue(point.Offset, out var at)) moved[at] = Insert(BeforeLine(point), at);
            foreach (var end in body.Instructions.Where(instruction => instruction.OpCode == OpCodes.Ret || instruction.OpCode == OpCodes.Endfilter).ToList())
            {
                var leave = Insert(new[] { il.Create(OpCodes.Ldloc, frame), il.Create(OpCodes.Call, end.OpCode == OpCodes.Ret ? probe.Leave : probe.EndFilter) }, end);
                if (!moved.ContainsKey(end)) moved[end] = leave;
            }
            if (canWait)
                foreach (var note in states.Where(IsWaiting).ToList())
                {
                    il.InsertAfter(note, il.Create(OpCodes.Call, probe.Waits));
                    il.InsertAfter(note, il.Create(OpCodes.Ldloc, frame));
                }
            Redirect(moved);
            Insert(Begin(number), moved.TryGetValue(first, out var start) ? start : first);
            body.OptimizeMacros();
        }

        /// <returns>The first of the instructions.</returns>
        Instruction Insert(IEnumerable<Instruction> added, Instruction before)
        {
            var all = added.ToList();
            foreach (var instruction in all) il.InsertBefore(before, instruction);
            return all[0];
        }

        IEnumerable<Instruction> Begin(int number)
        {
            var begin = new List<Instruction> { il.Create(OpCodes.Ldc_I4, number) };
            if (canWait) begin.AddRange(new[] { il.Create(OpCodes.Ldarg, body.ThisParameter), il.Create(OpCodes.Ldflda, AddField()) });
            begin.Add(il.Create(OpCodes.Call, canWait ? probe.Resume : probe.Enter));
            begin.Add(il.Create(OpCodes.Stloc, frame));
            // The parameters of a state machine are fields of it.
            if (isStateMachine) return begin;
            var type = method.DeclaringType;
            if (method.HasThis && !method.IsConstructor && !IsOfCompiler(type) && !type.IsValueType && type.Fields.Any(field => !field.IsStatic))
                begin.AddRange(Value("this", il.Create(OpCodes.Ldarg, body.ThisParameter), type));
            foreach (var parameter in method.Parameters.Where(parameter => CanBox(parameter.ParameterType)))
                begin.AddRange(Value(parameter.Name, il.Create(OpCodes.Ldarg, parameter), parameter.ParameterType));
            return begin;
        }

        /// <summary>Where the state machine keeps which call it is, from one time it runs to the next.</summary>
        FieldReference AddField()
        {
            var field = new FieldDefinition("<>plugkit_call", FieldAttributes.Public, method.Module.TypeSystem.Object);
            method.DeclaringType.Fields.Add(field);
            return new FieldReference(field.Name, field.FieldType, Self);
        }

        IEnumerable<Instruction> BeforeLine(SequencePoint point)
        {
            var offset = point.Offset;
            var added = new List<Instruction>();
            var unset = string.Concat(fieldWrites.Where(field => field.Value >= offset || !IsInStateScope(field.Key, offset)).Select(field => field.Key));
            if (method.HasThis && (isStateMachine || IsHolder(method.DeclaringType))) added.AddRange(OwnFields(unset));
            foreach (var scope in scopes.Where(scope => scope.Start.Offset < offset && (scope.End.IsEndOfMethod || scope.End.Offset > offset)))
                foreach (var known in scope.Variables.Where(known => HasValue(known.Index, offset)))
                {
                    var variable = body.Variables[known.Index];
                    if (IsHolder(variable.VariableType)) added.AddRange(Hoisted(il.Create(OpCodes.Ldloc, variable), variable.VariableType, unset));
                    else if (!known.IsDebuggerHidden && CanBox(variable.VariableType)) added.AddRange(Value(known.Name, il.Create(OpCodes.Ldloc, variable), variable.VariableType));
                }
            added.Add(il.Create(OpCodes.Ldloc, frame));
            added.Add(il.Create(OpCodes.Ldc_I4, point.StartLine));
            added.Add(il.Create(OpCodes.Call, IsInFilter(offset) ? probe.Filter : IsInFinally(offset) ? probe.Finally : probe.Line));
            return added;
        }

        /// <summary>
        /// Before the first line that writes to it, a variable only holds nonsense. This goes by the order in the file, so in the
        /// second branch of an "if" it can still do.
        /// </summary>
        bool HasValue(int variable, int offset)
        {
            var resumed = resumes.Where(resume => resume <= offset).DefaultIfEmpty(-1).Max();
            return writes[variable].Any(write => write < offset && write > resumed);
        }

        /// <summary>To wait a state machine notes a state from zero up, and to go on one below zero.</summary>
        static bool IsWaiting(Instruction note)
        {
            var value = note.Previous;
            // An async method keeps the state in a variable too.
            while (value.OpCode == OpCodes.Stloc || value.OpCode == OpCodes.Dup) value = value.Previous;
            return !(value.OpCode == OpCodes.Ldc_I4 && (int)value.Operand < 0);
        }

        /// <summary>
        /// Where a state machine goes on after it has waited. It begins there anew, so the variables that are not kept in fields are
        /// empty again.
        /// </summary>
        static List<int> Resumes(List<Instruction> states)
        {
            var resumes = new List<int>();
            var isWaiting = false;
            foreach (var note in states)
            {
                var waits = IsWaiting(note);
                if (isWaiting && !waits) resumes.Add(note.Offset);
                isWaiting = waits;
            }
            return resumes;
        }

        /// <summary>
        /// Where the code first writes the variables that live in an object of the compiler, by the key of their field. What is there before the
        /// method begins is left out: the parameters of a state machine, and all that a lambda shares with its method.
        /// </summary>
        static Dictionary<string, int> FirstFieldWrites(MethodDefinition method) =>
            method.Body.Instructions.Where(instruction => instruction.OpCode == OpCodes.Stfld || instruction.OpCode == OpCodes.Ldflda)
                .Select(instruction => new { instruction.Offset, Field = (FieldReference)instruction.Operand })
                .Where(write => write.Field.DeclaringType.Name[0] == '<' && (write.Field.Name[0] == '<' || write.Field.DeclaringType.Name != method.DeclaringType.Name))
                .GroupBy(write => Probe.Key(write.Field.DeclaringType.Name, write.Field.Name)).ToDictionary(writes => writes.Key, writes => writes.Min(write => write.Offset));

        /// <summary>A variable of a loop is written before the condition of the loop in the file, but not on the first way there.</summary>
        bool IsInStateScope(string field, int offset)
        {
            // The compiler numbers the variables of a state machine from one, in the order of their scopes.
            var number = Regex.Match(field, @">[58]__(\d+)\|$");
            if (!number.Success || int.Parse(number.Groups[1].Value) > stateScopes.Count) return true;
            var scope = stateScopes[int.Parse(number.Groups[1].Value) - 1];
            return scope.Start.Offset <= offset && (scope.End.IsEndOfMethod || offset < scope.End.Offset);
        }

        bool IsInFilter(int offset) =>
            body.ExceptionHandlers.Any(handler => handler.FilterStart != null && handler.FilterStart.Offset <= offset && handler.HandlerStart.Offset > offset);

        bool IsInFinally(int offset) =>
            body.ExceptionHandlers.Any(handler => (handler.HandlerType == ExceptionHandlerType.Finally || handler.HandlerType == ExceptionHandlerType.Fault)
                && handler.HandlerStart.Offset <= offset && (handler.HandlerEnd == null || offset < handler.HandlerEnd.Offset));

        /// <summary>A branch to a line, or the edge of a try block, now has to come before the call that was put there.</summary>
        void Redirect(Dictionary<Instruction, Instruction> moved)
        {
            Instruction New(Instruction old) => old != null && moved.TryGetValue(old, out var target) ? target : old;
            foreach (var instruction in body.Instructions)
            {
                if (instruction.Operand is Instruction target) instruction.Operand = New(target);
                if (instruction.Operand is Instruction[] targets) instruction.Operand = targets.Select(New).ToArray();
            }
            foreach (var handler in body.ExceptionHandlers)
            {
                handler.TryStart = New(handler.TryStart);
                handler.TryEnd = New(handler.TryEnd);
                handler.FilterStart = New(handler.FilterStart);
                handler.HandlerStart = New(handler.HandlerStart);
                handler.HandlerEnd = New(handler.HandlerEnd);
            }
        }

        IEnumerable<Instruction> Value(string name, Instruction load, TypeReference type)
        {
            yield return il.Create(OpCodes.Ldloc, frame);
            yield return il.Create(OpCodes.Ldstr, name);
            yield return load;
            if (type.IsValueType || type.IsGenericParameter) yield return il.Create(OpCodes.Box, type);
            yield return il.Create(OpCodes.Ldtoken, type);
            yield return il.Create(OpCodes.Call, probe.Value);
        }

        /// <summary>The variables in the object the method itself belongs to.</summary>
        IEnumerable<Instruction> OwnFields(string unset)
        {
            var self = Self;
            var load = il.Create(OpCodes.Ldarg, body.ThisParameter);
            var hoisted = Hoisted(load, self, unset).ToList();
            // In a struct, this is its address.
            if (self.IsValueType) hoisted.Insert(hoisted.IndexOf(load) + 1, il.Create(OpCodes.Ldobj, self));
            return hoisted;
        }

        IEnumerable<Instruction> Hoisted(Instruction load, TypeReference type, string unset)
        {
            yield return il.Create(OpCodes.Ldloc, frame);
            yield return load;
            if (type.IsValueType) yield return il.Create(OpCodes.Box, type);
            yield return unset.Length == 0 ? il.Create(OpCodes.Ldnull) : il.Create(OpCodes.Ldstr, unset);
            yield return il.Create(OpCodes.Call, probe.Hoisted);
        }

        static bool IsOfCompiler(TypeReference type) => type.Name[0] == '<';

        /// <summary>The compiler makes it for the variables a lambda or a local function uses. For the latter it is a struct.</summary>
        static bool IsHolder(TypeReference type) => Probe.IsHolder(type.Name);

        /// <summary>References, pointers and types that only live on the stack cannot become an object.</summary>
        bool CanBox(TypeReference type)
        {
            // An "in" parameter of an interface is such a reference with a note on it.
            if (type is IModifierType noted) return CanBox(noted.ElementType);
            if (type.IsByReference || type.IsPointer || type.IsPinned || type.IsFunctionPointer) return false;
            if (!type.IsValueType) return true;
            if (type.FullName.StartsWith("System.Span`1", StringComparison.Ordinal) || type.FullName.StartsWith("System.ReadOnlySpan`1", StringComparison.Ordinal)) return false;
            return !refStructs.Has(type);
        }
    }

    /// <summary>The ref structs a build refers to. They live on the stack only, and code that makes an object of one is invalid.</summary>
    sealed class RefStructs
    {
        readonly Dictionary<TypeReference, bool> known = new Dictionary<TypeReference, bool>();

        public bool Has(TypeReference type)
        {
            var element = type.GetElementType();
            if (!known.TryGetValue(element, out var isOne)) known[element] = isOne = IsOne(element);
            return isOne;
        }

        static bool IsOne(TypeReference type)
        {
            const string note = "IsByRefLikeAttribute";
            // Of this file, or of another one of the build.
            if (type.Resolve() is TypeDefinition found) return found.CustomAttributes.Any(attribute => attribute.AttributeType.Name == note);
            // Of a file the environment has, such as System.Text.Json. The process says what is in there.
            var loaded = type.Scope is AssemblyNameReference assembly ? EnumResolver.Loaded(assembly, type) : null;
            return loaded != null && loaded.GetCustomAttributesData().Any(attribute => attribute.AttributeType.Name == note);
        }
    }

    /// <summary>The probe as a build refers to it.</summary>
    sealed class ProbeCalls
    {
        public readonly MethodReference Enter, Resume, Waits, Leave, Line, Finally, Filter, EndFilter, Value, Hoisted;

        public ProbeCalls(ModuleDefinition module)
        {
            MethodReference Import(string name) => module.ImportReference(typeof(Probe).GetMethod(name));
            Enter = Import(nameof(Probe.Enter));
            Resume = Import(nameof(Probe.Resume));
            Waits = Import(nameof(Probe.Waits));
            Leave = Import(nameof(Probe.Leave));
            Line = Import(nameof(Probe.Line));
            Finally = Import(nameof(Probe.Finally));
            Filter = Import(nameof(Probe.Filter));
            EndFilter = Import(nameof(Probe.EndFilter));
            Value = Import(nameof(Probe.Value));
            Hoisted = Import(nameof(Probe.Hoisted));
        }
    }
}
