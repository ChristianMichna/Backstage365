/**
 * Finds the functions of a script that a button can call by name. The script is only read, never run. It covers the usual ways to write
 * scripts for model-driven apps and the output of the common bundlers; a function it does not find can still be typed in by the user.
 */
import {
    parse,
    type CallExpression,
    type Class,
    type Expression,
    type Function as FunctionNode,
    type ModuleDeclaration,
    type Node,
    type ObjectExpression,
    type Pattern,
    type Statement,
    type VariableDeclaration,
} from "acorn";

/** What a ribbon can hold as a part of the name of a function. */
const NAME = /^[a-zA-Z_$][\w$]*$/;
const GLOBALS = new Set(["window", "self", "globalThis", "top", "parent"]);

/** What a function gets, as it is written. */
interface Signature {
    /** Their names, in their order. */
    takes: string[];
    /** How many a call has to give, so that every one without a value of its own gets one. */
    required: number;
    /** Whether it also uses what comes after them. */
    takesMore: boolean;
}

/** A function a button can call. */
export interface ScriptFunction extends Signature {
    name: string;
}

/** Of a function that stands in a part the tool does not follow. Any number of values may be right. */
const UNKNOWN: Signature = { takes: [], required: 0, takesMore: true };

/** How many values a call still owes the function. */
export const missingIn = ({ required }: Signature, given: number) => Math.max(0, required - given);

/** What the script may put behind a name, as far as it matters here. */
interface Value {
    /** Null for all that is no function. */
    signature: Signature | null;
    /** Exported from a part of a bundle the tool does not follow, so that nobody knows whether it is a function. */
    isFromElsewhere?: true;
    /** Several functions may stand behind the name, so that nobody knows what a call has to give. */
    isUnsure?: true;
    members: Map<string, Value>;
    /** Set once it has turned out to be the same as another one, which stands for both from then on. */
    same: Value | null;
}
/** The names a function or block declares, and those around it. All others are members of the window. */
type Scope = ReadonlyMap<string, Value>;

const newValue = (): Value => ({ signature: null, members: new Map(), same: null });

function currentOf(value: Value): Value {
    let current = value;
    while (current.same) current = current.same;
    return current;
}

function memberOf(value: Value, name: string): Value {
    const { members } = currentOf(value);
    const member = members.get(name) ?? newValue();
    members.set(name, member);
    return member;
}

/** Notes what a function takes. The value may stand for several functions, and then nobody knows which one a call reaches. */
function sign(value: Value, signature: Signature): void {
    if (value.signature && JSON.stringify(value.signature) !== JSON.stringify(signature)) value.isUnsure = true;
    value.signature = signature;
}

/** Notes that two names lead to the same value. */
function unite(a: Value, b: Value): void {
    const pairs = [[a, b] as const];
    for (const pair of pairs) {
        const [one, other] = pair.map(currentOf) as [Value, Value];
        if (one === other) continue;
        const [kept, gone] = one.members.size < other.members.size ? [other, one] : [one, other];
        gone.same = kept;
        if (gone.signature) sign(kept, gone.signature);
        if (gone.isUnsure) kept.isUnsure = true;
        if (gone.isFromElsewhere) kept.isFromElsewhere = true;
        for (const [name, member] of gone.members) {
            const known = kept.members.get(name);
            if (known) pairs.push([known, member]);
            else kept.members.set(name, member);
        }
    }
}

const isFunction = (node: Node): node is FunctionNode => /^(ArrowFunction|Function)(Expression|Declaration)$/.test(node.type);

/** The members an object is written with. */
const entriesOf = ({ properties }: ObjectExpression) =>
    properties.flatMap((property) => {
        const name = property.type === "Property" && property.kind === "init" && !property.computed && nameOf(property.key);
        return name ? [{ name, content: property.value }] : [];
    });

/** The last part of a name. */
const nameOf = (node: Node): string | null => {
    const expression = node as Expression;
    if (expression.type === "Identifier") return expression.name;
    if (expression.type === "Literal") return typeof expression.value === "string" ? expression.value : null;
    return expression.type === "MemberExpression" && !expression.computed ? nameOf(expression.property) : null;
};

/** What `() => name` and `function () { return name; }` return. */
function returnedBy({ body }: FunctionNode): Node | null {
    const [first] = body.type === "BlockStatement" ? body.body : [];
    const returned = first?.type === "ReturnStatement" ? first.argument : body;
    return returned?.type === "Identifier" || returned?.type === "MemberExpression" ? returned : null;
}

/** What a function takes apart has no name. */
const PATTERNS: Partial<Record<Pattern["type"], string>> = { ObjectPattern: "{…}", ArrayPattern: "[…]" };
const parameterName = (pattern: Pattern): string => {
    if (pattern.type === "AssignmentPattern") return parameterName(pattern.left);
    return pattern.type === "Identifier" ? pattern.name : (PATTERNS[pattern.type] ?? "");
};

/** `null`, `undefined`, `void 0` and an empty text. */
const isEmptyValue = (node: Node): boolean => {
    const each = node as Expression;
    if (each.type === "Literal") return each.value === null || each.value === "";
    if (each.type === "TemplateLiteral") return !each.expressions.length && !each.quasis[0]?.value.raw;
    return (each.type === "UnaryExpression" && each.operator === "void") || nameOf(each) === "undefined";
};

const childrenOf = (node: Node): Node[] =>
    Object.values(node)
        .flat()
        .filter((each): each is Node => typeof (each as Node | null)?.type === "string");

/** The conditions in a node: `if (note)`, `!note`, `note || ""`, `note?.trim()`, `void 0 === note`, `isEmpty(note)`. */
function conditionsIn(node: Node): Node[] {
    const each = node as Statement | Expression;
    switch (each.type) {
        case "LogicalExpression":
            return [each.left];
        case "AssignmentExpression":
            return /^(\|\||\?\?|&&)=$/.test(each.operator) ? [each.left] : [];
        case "IfStatement":
        case "ConditionalExpression":
        case "WhileStatement":
        case "DoWhileStatement":
            return [each.test];
        case "ForStatement":
            return each.test ? [each.test] : [];
        case "SwitchStatement":
            return [each.discriminant];
        case "MemberExpression":
            return each.optional ? [each.object] : [];
        case "CallExpression":
            if (/^(Boolean|is([A-Z_]\w*)?)$/.test(nameOf(each.callee) ?? "")) return each.arguments;
            return each.optional ? [each.callee] : [];
        case "UnaryExpression":
            return each.operator === "!" || each.operator === "typeof" ? [each.argument] : [];
        case "BinaryExpression":
            return each.operator === "instanceof" || [each.left, each.right].some(isEmptyValue) ? [each.left, each.right] : [];
        default:
            return [];
    }
}

/** A node with all that is in it. It keeps a list, because generated scripts can be nested deeper than functions can call each other. */
function everythingIn(node: Node, partsOf: (node: Node) => Node[]): Node[] {
    const all = [node];
    for (const each of all) for (const part of partsOf(each)) all.push(part);
    return all;
}

/**
 * What a condition asks about: both in `a && !b`, the last part of `(log(), a)`, as minifiers write it, and what goes into a function, such as
 * `isEmpty(a)`. That one may have any name in a bundle. `a.b` asks about something else.
 */
function partsOfCondition(node: Node): Node[] {
    const each = node as Expression;
    switch (each.type) {
        case "LogicalExpression":
            return [each.left, each.right];
        case "SequenceExpression":
            return each.expressions.slice(-1);
        case "ConditionalExpression":
            return [each.consequent, each.alternate];
        case "AssignmentExpression":
            return [each.right];
        case "UnaryExpression":
            return each.operator === "!" ? [each.argument] : [];
        case "CallExpression":
            return [each.callee, ...each.arguments].filter(({ type }, index) => index > 0 || type === "MemberExpression");
        case "MemberExpression":
            return each.object.type === "CallExpression" ? [each.object] : [];
        default:
            return [];
    }
}

/** The names a function can do without. Rather one too many, because a wrong "missing" sends the user looking for nothing. */
const testedIn = (body: Node): string[] =>
    everythingIn(body, childrenOf)
        .flatMap(conditionsIn)
        .flatMap((condition) => everythingIn(condition, partsOfCondition))
        .flatMap((each) => (each.type === "Identifier" ? (nameOf(each) ?? []) : []));

export function functionsIn(script: string): ScriptFunction[] {
    const page = newValue();

    function signatureOf(node: FunctionNode): Signature {
        const { params, start, end } = node;
        const own = params.filter(({ type }) => type !== "RestElement");
        const mayBeEmpty = new Set(testedIn(node.body));
        const needsValue = own.map((each) => each.type !== "AssignmentPattern" && !mayBeEmpty.has(parameterName(each)));
        const takesMore = own.length < params.length || /\barguments\b/.test(script.slice(start, end));
        return { takes: own.map(parameterName), required: takesMore ? 0 : needsValue.lastIndexOf(true) + 1, takesMore };
    }

    /** The value an expression names, or null when it is none that has a name. */
    function valueOf(node: Node, scope: Scope): Value | null {
        const expression = node as Expression | Pattern;
        switch (expression.type) {
            case "ThisExpression":
                return page;
            case "Identifier":
                return scope.get(expression.name) ?? (GLOBALS.has(expression.name) ? page : memberOf(page, expression.name));
            case "MemberExpression": {
                const { object, property, computed } = expression;
                const holder = valueOf(object, scope);
                const name = property.type === "Literal" ? property.value : property.type === "Identifier" && !computed ? property.name : null;
                return holder && typeof name === "string" ? memberOf(holder, name) : null;
            }
            case "AssignmentExpression":
            case "LogicalExpression":
                return valueOf(expression.left, scope);
            default:
                return null;
        }
    }

    function addFunction(value: Value | null, node: FunctionNode) {
        if (value) sign(currentOf(value), signatureOf(node));
    }

    /** Only the static methods can be called without an object of the class. */
    function addMethods(value: Value | null, { body }: Class) {
        for (const member of body.body)
            if (value && member.type === "MethodDefinition" && member.kind === "method" && member.static && member.key.type === "Identifier")
                addFunction(memberOf(value, member.key.name), member.value);
    }

    /** Notes what a value consists of. */
    function fill(value: Value, node: Node, scope: Scope): void {
        const expression = node as Expression;
        const named = valueOf(node, scope);
        if (named) unite(value, named);
        if (isFunction(expression)) return addFunction(value, expression);
        switch (expression.type) {
            case "ClassExpression":
                return addMethods(value, expression);
            case "AssignmentExpression":
                return visit(expression, scope);
            case "LogicalExpression":
                return fill(value, expression.right, scope);
            case "ConditionalExpression":
                fill(value, expression.consequent, scope);
                return fill(value, expression.alternate, scope);
            case "CallExpression": {
                const [first, ...others] = expression.arguments;
                if (isFunction(expression.callee)) run(expression, scope, value);
                else {
                    // `return __toCommonJS(exports)` hands over the members. A function that comes back may be another one, as in `debounce(save)`.
                    if (first && !others.length && !isFunction(first)) fill(value, first, scope);
                    // The same holds for functions written right into the call. Bundles hand over a name.
                    if (first?.type === "ObjectExpression" && !/^(freeze|seal)$/.test(nameOf(expression.callee) ?? ""))
                        for (const { name } of entriesOf(first)) currentOf(memberOf(value, name)).isUnsure = true;
                    currentOf(value).isUnsure = true;
                }
                return;
            }
            case "ObjectExpression":
                for (const { name, content } of entriesOf(expression)) fill(memberOf(value, name), content, scope);
        }
    }

    /** What a bundle exports: a function that returns it. */
    function fillFromExport(value: Value, content: Node, scope: Scope) {
        if (!isFunction(content) || content.params.length) return fill(value, content, scope);
        const returned = returnedBy(content);
        if (returned?.type !== "Identifier") currentOf(value).isFromElsewhere = true;
        if (returned) fill(value, returned, scope);
    }

    /** Goes through a function that is called where it stands. */
    function run(call: CallExpression, scope: Scope, result: Value) {
        const callee = call.callee as FunctionNode;
        const inner = new Map(scope);
        callee.params.forEach((parameter, index) => {
            if (parameter.type !== "Identifier") return;
            const value = newValue();
            inner.set(parameter.name, value);
            const given = call.arguments[index];
            if (given) fill(value, given, scope);
        });
        if (callee.body.type !== "BlockStatement") return fill(result, callee.body, inner);
        const parameters = new Set(callee.params.flatMap((parameter) => (parameter.type === "Identifier" ? [parameter.name] : [])));
        const declared = callee.body.body.flatMap(namesIn).filter((name) => !parameters.has(name));
        declared.forEach((name) => inner.set(name, newValue()));
        blockNamesIn(callee.body.body).forEach((name) => inner.set(name, newValue()));
        for (const statement of callee.body.body) {
            if (statement.type !== "ReturnStatement") visit(statement, inner);
            else if (statement.argument) fill(result, statement.argument, inner);
        }
    }

    function visit(node: Node, scope: Scope): void {
        const statement = node as Statement | Expression;
        switch (statement.type) {
            case "FunctionDeclaration":
                return addFunction(valueOf(statement.id, scope), statement);
            case "ClassDeclaration":
                return addMethods(valueOf(statement.id, scope), statement);
            case "VariableDeclaration":
                for (const { id, init } of statement.declarations) if (init) fill(valueOf(id, scope) ?? newValue(), init, scope);
                return;
            case "BlockStatement": {
                const inner = new Map([...scope, ...blockNamesIn(statement.body).map((name) => [name, newValue()] as const)]);
                return statement.body.forEach((each) => visit(each, inner));
            }
            case "TryStatement":
                return visit(statement.block, scope);
            case "IfStatement":
                visit(statement.consequent, scope);
                if (statement.alternate) visit(statement.alternate, scope);
                return;
            case "ExpressionStatement":
                return visit(statement.expression, scope);
            case "SequenceExpression":
                return statement.expressions.forEach((each) => visit(each, scope));
            case "UnaryExpression":
                return visit(statement.argument, scope);
            case "AssignmentExpression":
                return fill(valueOf(statement.left, scope) ?? newValue(), statement.right, scope);
            case "CallExpression": {
                const [target, members] = statement.arguments;
                if (isFunction(statement.callee)) run(statement, scope, newValue());
                else if (target && members?.type === "ObjectExpression") {
                    const value = valueOf(target, scope) ?? newValue();
                    // `Object.assign(Contoso, { … })` takes the members as they are, `__export(exports, { … })` what each of them returns.
                    const isExport = !/^(assign|extend)$/.test(nameOf(statement.callee) ?? "");
                    for (const { name, content } of entriesOf(members)) (isExport ? fillFromExport : fill)(memberOf(value, name), content, scope);
                }
            }
        }
    }

    try {
        const { body } = parse(script, { ecmaVersion: "latest" });
        // Tried in the real app: it does not find what a script declares with const, let or class. So the script is like a block.
        const scope = new Map(blockNamesIn(body).map((name) => [name, newValue()]));
        body.forEach((statement) => visit(statement, scope));
    } catch {
        // Usually the app cannot run it either. The user can still type the name of a function.
        return [];
    }
    return reachable(page);
}

/** All functions behind a value. Where several ways lead to an object, the shortest counts; it may even hold itself. */
function reachable(page: Value): ScriptFunction[] {
    const found: ScriptFunction[] = [];
    const objects = [{ path: "", value: currentOf(page) }];
    const seen = new Set(objects.map(({ value }) => value));
    for (const { path, value } of objects)
        for (const [name, member] of value.members) {
            const inside = currentOf(member);
            // What stands behind "prototype" needs an object.
            if (!NAME.test(name) || name === "prototype") continue;
            const isUnknown = inside.signature ? inside.isUnsure : inside.isFromElsewhere && !inside.members.size;
            const signature = isUnknown ? UNKNOWN : inside.signature;
            if (signature) found.push({ name: path + name, ...signature });
            if (!seen.has(inside)) objects.push({ path: `${path}${name}.`, value: inside });
            seen.add(inside);
        }
    return found.sort((a, b) => (a.name < b.name ? -1 : 1));
}

const namesOf = ({ declarations }: VariableDeclaration) => declarations.flatMap(({ id }) => (id.type === "Identifier" ? [id.name] : []));

/** The names that only exist inside of a block. */
const blockNamesIn = (body: Array<Statement | ModuleDeclaration>): string[] =>
    body.flatMap((each) =>
        each.type === "ClassDeclaration" ? [each.id.name] : each.type === "VariableDeclaration" && each.kind !== "var" ? namesOf(each) : [],
    );

/** The names a statement declares for the function around it. */
function namesIn(statement: Node): string[] {
    const node = statement as Statement;
    switch (node.type) {
        case "FunctionDeclaration":
            return [node.id.name];
        case "VariableDeclaration":
            return node.kind === "var" ? namesOf(node) : [];
        case "TryStatement":
            return namesIn(node.block);
        case "BlockStatement":
            return node.body.flatMap(namesIn);
        case "IfStatement":
            return [node.consequent, ...(node.alternate ? [node.alternate] : [])].flatMap(namesIn);
        default:
            return [];
    }
}
