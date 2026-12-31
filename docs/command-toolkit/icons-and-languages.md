# Icons and languages

## Icons

**The rule.** A picture of a button in the tool is always the real one from the environment. A stand-in would let somebody publish a button that looks different
in the app.

Of the several image attributes of a button the app of today only uses `ModernImage`. What it means depends on the name:

```mermaid
flowchart TB
    m["ModernImage"] --> ws{"Begins with<br/>$webresource: ?"}
    ws -- yes --> svg["Web resource<br/>read from its table"]
    ws -- no --> top{"At the very top<br/>of the app?"}
    top -- yes --> glyph["Character of the icon font"]
    top -- no --> file{"Known name?"}
    file -- "an image file" --> img["SVG file of the app"]
    file -- "a character" --> glyph
    file -- "unknown or empty" --> puzzle["Puzzle piece.<br/>A modern command without a name shows nothing"]
```

- **The table of Microsoft's names** (`microsoftIcons.json`) was read out of the app. The pictures themselves are not in the tool. They are loaded from the
  environment that is open.
- **The icon font** comes from a server of Microsoft, `*.dynamics.com`. PPTB asks the user once whether the tool may load it. Without it, these icons are
  marked as missing.
- **Names that show nothing are not offered.** The app knows some whose characters are not in its font, and some that are white on white.

### An own picture

"Upload an SVG" makes a web resource in the solution of the user, at once and without a publish. The tool checks first that the file is an SVG, because
Dataverse takes any content and the app then shows nothing. If a web resource with this name exists and has another content, nothing is overwritten.

In the window another icon for a button or a menu of Microsoft makes an own version, like any other change, see
[Drafts](drafts.md#editing-a-button-of-microsoft). The AI and earlier versions of the tool only write the button once more with another icon. They do not do that
for a menu, because the app would no longer fill a copy of it.

## Texts in several languages

A label can be a plain word, which everybody sees, or point to a `LocLabel` with one title for each language. The tool turns the first into the second only when
the user writes in a certain language.

```mermaid
flowchart LR
    plain["LabelText = Approve<br/>the same for everybody"] -- "somebody changes it<br/>in one language" --> label["LocLabel<br/>1033 Approve<br/>1031 Genehmigen"]
    label --> who{"Language<br/>of the user"}
    who -- "has a title" --> own["That title"]
    who -- "has none" --> inst["Title of another installed language.<br/>The window says which one"]
```

The tool works in the default language of the environment, not in the one of the user: the cards, the preview and the text fields show and change the titles in
that language (the loaded ribbon carries its code, so that none of this waits for the bar), and a new button or menu gets its first name in it (where the tool
speaks it, German or English). Buttons of Microsoft, and those of installed solutions or for all tables that stand in a table's bar, are in the language of the
user, because the app data only comes in that one. For an own button without a title in the default language, a card says its first title, while the preview
keeps what the app says, as only the app knows which one it takes instead. The trial run names a button the way the app shows it to the user.

The feature is off at the start. Then a plain text changes for everybody. One with titles changes in the default language of the environment, or in its first one
if that one is missing. The window says when there are other languages.

After a change of the label the window names the languages that still say the old one. A new button always begins in the default language of the environment,
whatever language was open before.

**Taking a language away is the hard part.** An import adds titles and never removes any (measured). Only a text that is missing in the published ribbon begins
anew. So the publish goes in two steps: first a ribbon in which the buttons carry the text as plain words and the label is gone, then the one with the shorter
label. Between the two nobody sees an empty button.

```mermaid
sequenceDiagram
    participant T as Tool
    participant D as Dataverse
    Note over D: label with 1033 and 1031
    T->>D: ribbon with plain words, without the label
    Note over D: the label is gone
    T->>D: the draft, label with 1033 only
    Note over D: 1031 did not come back
```

[Modern commands](modern.md) keep their texts elsewhere and take every change at any time.

## Limits

- The proof after a publish sees only the texts in the language of the user, because the app gives nobody the others. The verdict then says that the texts in
  other languages could not be checked in the app. That is also what a change in the default language gets when the user has the app in another one.
- The language of the tool itself is a setting of its own and has nothing to do with these. It starts in English.

## In the code

| What                  | Where                                                                                                                                                                  |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Which picture it is   | [icon.ts](../../tools/command-toolkit/src/core/ribbon/icon.ts), [microsoftIcons.json](../../tools/command-toolkit/src/core/ribbon/microsoftIcons.json)                 |
| Reading and uploading | [webResources.ts](../../tools/command-toolkit/src/core/webResources.ts)                                                                                                |
| Another icon          | [buttonIcons.ts](../../tools/command-toolkit/src/core/ribbon/buttonIcons.ts), [restyling.ts](../../tools/command-toolkit/src/core/ribbon/restyling.ts)                 |
| Texts                 | [editing.ts](../../tools/command-toolkit/src/core/ribbon/editing.ts), [languages.ts](../../tools/command-toolkit/src/core/languages.ts)                                |
| Losing a language     | [translations.ts](../../tools/command-toolkit/src/core/ribbon/translations.ts)                                                                                         |
| Tests                 | [languages.test.ts](../../tools/command-toolkit/tests/integration/languages.test.ts), [uploads.test.ts](../../tools/command-toolkit/tests/integration/uploads.test.ts) |
