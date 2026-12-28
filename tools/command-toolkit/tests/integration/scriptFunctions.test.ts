import { describe, expect, it } from "vitest";
import { functionsIn, type ScriptFunction } from "../../src/core/scriptFunctions";

/** The ways people write scripts for model-driven apps, and what a button can call in each. */
const STYLES: Array<[style: string, script: string, functions: string[]]> = [
    [
        "plain functions",
        "function approve() { function inner() {} } async function later() {} var quick = () => {}; var title = 'x';",
        ["approve", "later", "quick"],
    ],
    [
        "a namespace",
        `var Contoso = window.Contoso || {};
         Contoso.Order = Contoso.Order || {};
         Contoso.Order.approve = function (form) { this.busy = function () {}; };
         window.Contoso.Order.reject = Contoso.Order["close"] = async (form) => {};
         Contoso.Order.title = "x";`,
        ["Contoso.Order.approve", "Contoso.Order.close", "Contoso.Order.reject"],
    ],
    [
        "a namespace somebody checks first",
        'if (typeof Contoso === "undefined") { var Contoso = { __namespace: true }; } Contoso.Order = { approve() {}, sub: { close: function () {} }, title: "x" };',
        ["Contoso.Order.approve", "Contoso.Order.sub.close"],
    ],
    [
        "a module that returns what others may call",
        "var Contoso = (function () { var ok = function () {}; function no() {} function hidden() {} return { approve: ok, reject: no }; })();",
        ["Contoso.approve", "Contoso.reject"],
    ],
    [
        "a module that gets its namespace",
        "(function (ns) { 'use strict'; const helper = () => {}; ns.approve = function () {}; })(window.Contoso = window.Contoso || {});",
        ["Contoso.approve"],
    ],
    [
        "a TypeScript namespace",
        `"use strict"; var Contoso;
         (function (Contoso) { var Order; (function (Order) {
             function approve() {} Order.approve = approve; function hidden() {}
         })(Order = Contoso.Order || (Contoso.Order = {})); })(Contoso || (Contoso = {}));`,
        ["Contoso.Order.approve"],
    ],
    ["a class", "class Order { static approve() {} close() {} static #hidden() {} } window.Contoso = { Order };", ["Contoso.Order.approve"]],
    [
        "a bundle of Rollup",
        "var Contoso = (function (exports) { 'use strict'; const ok = () => {}; exports.approve = ok; Object.defineProperty(exports, '__esModule', { value: true }); return exports; })({});",
        ["Contoso.approve"],
    ],
    [
        "a bundle of esbuild",
        `"use strict"; var Contoso = (() => {
            var __defProp = Object.defineProperty;
            var __export = (target, all) => { for (var name in all) __defProp(target, name, { get: all[name], enumerable: true }); };
            var __toCommonJS = (mod) => mod;
            var index_exports = {};
            __export(index_exports, { approve: () => approve, Order: () => Order, VERSION: () => VERSION });
            function approve() {} var Order = { close() {} }; var VERSION = "1";
            return __toCommonJS(index_exports); })();`,
        ["Contoso.Order.close", "Contoso.approve"],
    ],
    [
        "a bundle of webpack for old browsers",
        `var Contoso; (function () { var r = { d: function (e, all) {} }, x = {};
            r.d(x, { VERSION: function () { return v; }, Order: function () { return o; }, approve: function () { return a; } });
            var v = "1", o = { close: function () {} }; function a() {} Contoso = x; })();`,
        ["Contoso.Order.close", "Contoso.approve"],
    ],
    [
        "a bundle of webpack that keeps its modules apart",
        `var Contoso; (function () { var r = { d: function (e, all) {} }, x = {};
            var a = {}; a.approve = function (form) {}; var b = r("./other.js");
            r.d(x, { approve: () => (/* reexport */ a.approve), reject: () => (/* reexport */ b.reject) }); Contoso = x; })();`,
        ["Contoso.approve", "Contoso.reject"],
    ],
    [
        "a module that checks its namespace again",
        "(function (ns) { var ns = ns || {}; ns.approve = function () {}; })(window.Contoso = {});",
        ["Contoso.approve"],
    ],
    [
        "values that are worked out when somebody asks",
        "var Contoso = { get version() { return 1; } }; class Order { static get status() { return 1; } } window.Order = Order;",
        [],
    ],
    ["functions that are added to a namespace", "Object.assign(window.Contoso = {}, { form: () => form });", ["Contoso.form"]],
    [
        "a minified module",
        "!function(o){o.approve=function(){},o.reject=function(){}}(window.Contoso||(window.Contoso={}));",
        ["Contoso.approve", "Contoso.reject"],
    ],
    ["an object that holds itself", "var Contoso = { approve: function () {} }; Contoso.default = Contoso;", ["Contoso.approve"]],
    ["names the app does not see", "const Contoso = { approve() {} }; let quick = () => {}; class Order { static approve() {} }", []],
    [
        "names the app does not see, inside a block",
        "{ const quick = () => {}; let Contoso = { approve() {} }; function plain() {} } if (true) { class Order { static approve() {} } var later = () => {}; }",
        ["later", "plain"],
    ],
    ["names in quotes", "var Contoso = { 'approve': function () {} };", ["Contoso.approve"]],
    ["a script that catches its errors", "try { var Contoso = {}; Contoso.approve = function () {}; } catch (error) {}", ["Contoso.approve"]],
    [
        "what a call with a function returns, which is not that function",
        "var ready = $(function () {}); var Contoso = { names: [1].map(function (x) { return x; }), approve: debounce(save) }; function save() {}",
        ["Contoso.approve", "save"],
    ],
    ["two objects that hold each other", "var A = { run: function () {} }, B = {}; A.b = B; B.a = A;", ["A.run"]],
    ["a name no ribbon can hold", "var Contoso = { prüfen: function () {}, 'a-b': function () {} };", []],
    ["a file that is no script", "var = ;", []],
];

describe("the functions a button can call", () => {
    it.each(STYLES)("are found in %s", (_style, script, functions) => {
        expect(functionsIn(script).map(({ name }) => name)).toEqual(functions);
    });

    it.each<[string, string, Partial<ScriptFunction>]>([
        ["names", "function f(form, id) {}", { takes: ["form", "id"], required: 2, takesMore: false }],
        ["none", "var f = () => {};", { takes: [], required: 0, takesMore: false }],
        ["one that has a value of its own", "function f(form, note = '') {}", { takes: ["form", "note"], required: 1 }],
        ["one behind a value of its own", "function f(form, note = '', id) {}", { takes: ["form", "note", "id"], required: 3 }],
        [
            "a value of its own the way TypeScript writes it for old browsers",
            "function f(form, note) { if (note === void 0) { note = ''; } }",
            { takes: ["form", "note"], required: 1 },
        ],
        ...[
            "if (void 0 === note) { note = 'x'; }",
            "void 0 === note && (note = 'x'), form.go(note);",
            "return void 0 === note && (note = 'x'), form.go(note);",
            "note = note || 'x';",
            "var text = note || {};",
            "note ??= 'x';",
            "if (!note) note = 'x';",
            "if (note == null) note = 'x';",
            "if (typeof note === 'undefined') note = 'x';",
            "note = typeof note !== 'undefined' ? note : 'x';",
            "note = note ? note : 'x';",
            "if (form.ok && note) form.go(note);",
            "form.ok && note && form.go(note);",
            "form.ok && note ? form.go(note) : 0;",
            "if (!(form.ok && note)) return;",
            "if (form.ok || note) form.go(note);",
            "while (note) note = note.next;",
            "form.go(note?.trim());",
            "form.go(note?.[0]);",
            "note?.();",
            "if (Array.isArray(note)) form.go(note);",
            "if (form.go(), note) throw note;",
            "if (form.a() && (form.b(), note)) throw note;",
            "if (note === '') return;",
            "note !== `` && form.go();",
            "switch (note) { case undefined: return; }",
            "if (isEmpty(note)) return;",
            "i(note) || form.go(note);",
            "if ((0, u.isEmpty)(note)) return;",
            "if (hasValue(note)) form.go(note);",
            "if (String(note).trim() === '') return;",
            "form.wait(function () { form.go(note || 'x'); });",
        ].map((body): [string, string, Partial<ScriptFunction>] => [
            `one that may be empty: ${body}`,
            `function f(form, note) { ${body} }`,
            { takes: ["form", "note"], required: 1 },
        ]),
        ["one that is compared with a value", "function f(form, note) { if (note === 'x') form.go(!form.busy || form.note); }", { required: 2 }],
        ["one that is taken apart", "function f({ data }, [first] = []) {}", { takes: ["{…}", "[…]"], required: 1 }],
        ["as many as there are", "function f(form, ...ids) {}", { takes: ["form"], required: 0, takesMore: true }],
        ["what it looks up itself", "function f(form) { return arguments[1]; }", { takes: ["form"], required: 0, takesMore: true }],
        ["all it hands on", "function f(_x, _x2) { return _f.apply(this, arguments); }", { takes: ["_x", "_x2"], required: 0, takesMore: true }],
        ["them, however long the script is", `function f(form, note) { form${".go(note)".repeat(3000)}; }`, { takes: ["form", "note"], required: 2 }],
    ])("tell what they take: %s", (_, script, takes) => {
        expect(functionsIn(script)).toEqual([expect.objectContaining({ name: "f", ...takes })]);
    });

    it.each([
        ["a module that returns them", "var f = (function () { function approve(form, id) {} return { approve: approve }; })();"],
        ["a bundle", "var f = {}; __export(f, { approve: () => approve }); function approve(form, id) {}"],
        [
            "a bundle that exports what another object holds",
            "var f = {}; __export(f, { approve: () => a.approve }); var a = { approve: function (form, id) {} };",
        ],
        ["a class", "class Order { static approve(form, id) {} } window.f = Order;"],
    ])("tell what they take through %s", (_, script) => {
        expect(functionsIn(script)[0]).toMatchObject({ name: expect.stringMatching(/approve$/) as string, takes: ["form", "id"] });
    });

    it.each([
        ["a wrapper gives back another function", "var C = {}; C.approve = withContext(core); function core(context, form, id) {}"],
        ["two functions get the same name", "var C = {}; C.approve = function (a) {}; var impl = function (a, b) {}; C.approve = impl;"],
        ["a function gets a value of its own later", "var C = {}; C.approve = function (a, b) {}; C.approve = C.approve.bind(C, 1);"],
        ["a wrapper gets them all", "var C = wrapAll({ approve: function (context, form, id) {} });"],
        ["it is one of two", "var C = {}; C.approve = window.x ? function (a) {} : function (a, b) {};"],
        ["a function gets another one later", "var C = {}; C.approve = function (a) {}; C.approve = function (a, b) {};"],
        ["it depends on the page", "var C = {}; C.approve = window.old || function (a, b) {}; window.old = function (a) {};"],
    ])("do not tell what they take when %s", (_, script) => {
        expect(functionsIn(script)).toContainEqual({ name: "C.approve", takes: [], required: 0, takesMore: true });
    });

    it("do not tell what they take when they come from a part the tool cannot follow", () => {
        const script = "var f = {}; __export(f, { approve: () => load(7).approve });";
        expect(functionsIn(script)).toEqual([{ name: "f.approve", takes: [], required: 0, takesMore: true }]);
    });
});
