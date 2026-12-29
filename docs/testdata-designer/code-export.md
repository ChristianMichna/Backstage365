# Plan as code

**The problem.** A plan somebody has clicked together is just what an automated test needs before it starts. But a test runs in a pipeline, without the ToolBox.

**The idea.** Print the run as a program that needs nothing else: JavaScript, TypeScript or C#. It is not a second generator. It takes the same list of records
and the same request bodies as the [run](run.md) and writes them down.

```mermaid
flowchart LR
    plan["Plan"] --> pr(["previewRun"])
    pr --> rec["Records"]
    rec --> model["Model of the script<br/>cards, bodies, steps, links"]
    body["Request bodies and<br/>status steps of the run"] --> model
    model --> js["JavaScript"]
    model --> ts["TypeScript"]
    model --> cs["C#"]
```

Everything that needs thinking happens before the model. A language only decides how to write it. A new column type therefore reaches all three at once. When
[single records](values.md#one-record-that-is-different) end in another status, the steps of a card are written once for each status, with the records they are for.

## Values that do not exist yet

The script contains fixed values, but some are known only when it runs: the run ID (new every time, or the cleanup would mix up the runs), the ids of
records created shortly before, and the user who runs it with the [business unit](values.md#a-lookup-that-is-left-empty). The model puts a token in their place,
inside the text, and each language turns it into an expression.

```mermaid
flowchart LR
    m["⟨prefix⟩Contoso Ltd"] -- "JavaScript" --> j["${prefix}Contoso Ltd"]
    m -- "C#" --> c["$#quot;{prefix}Contoso Ltd#quot;"]
    r["/accounts(⟨ref account 0⟩)"] -- "JavaScript" --> k["/accounts(${account[0].id})"]
```

The tokens are marked with a control character that no value contains, so nothing in the data can be mistaken for one.

## What must not break

- The script holds no sign-in. Whoever calls it passes in the address and a token, or for C# an `HttpClient` that is signed in.
- When it fails in the middle, it deletes what it has created.
- The expected scripts are in the repository as files. A change of the output shows up in the review as a difference.

## In the code

| What      | Where                                                                                                                                                                |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Model     | [model.ts](../../tools/testdata-designer/src/core/export/model.ts), [tokens.ts](../../tools/testdata-designer/src/core/export/tokens.ts)                             |
| Languages | [javascript.ts](../../tools/testdata-designer/src/core/export/javascript.ts), [csharp.ts](../../tools/testdata-designer/src/core/export/csharp.ts)                   |
| Tests     | [codeExport.test.ts](../../tools/testdata-designer/tests/integration/codeExport.test.ts), [expected scripts](../../tools/testdata-designer/tests/golden/code-export) |
