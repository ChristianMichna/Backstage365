/**
 * The English texts and the shape every language has to follow: a language is one file that
 * satisfies `Messages`, so the compiler names every text a new translation is still missing.
 * Texts with values are functions. Wording that needs a plural form decides it inside the language.
 */
import { recordRanges } from "./recordRanges";
import { MAX_ASSOCIATIONS, MAX_PARTIES, MAX_RECORDS_PER_CARD, RUN_PREFIX_START, type IssueCode } from "../../core/plan";
import type { PlanProblem } from "../../app/planStore";

const plural = (n: number, one: string, other: string) => (n === 1 ? one : other);

/** "record" or "records": the one wording of the noun, used wherever the UI counts records (badge, inspector, plan bar, dialogs). */
const recordNoun = (n: number) => plural(n, "record", "records");

/** "A", "A and B", "A, B and C". */
const listOf = (items: readonly string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(items);

export const en = {
    /** The Dataverse language (LCID) whose display names of tables and columns the tool shows. */
    languageCode: 1033 as number,
    /** The language's own name, shown in the language list in every language. */
    languageName: "English",
    notConnected: "Not connected",
    recordNoun,
    settings: {
        open: "Settings",
        title: "Settings",
        language: "Language",
        /** The light/dark switch; it starts in the host's mode and is the user's choice once it was used. */
        darkMode: "Dark mode",
        advanced: "Advanced",
        createBusinessUnits: "Allow new business units",
        createBusinessUnitsNote:
            "Off: a Business Unit card uses one that is already in your environment. On: plans can also create new ones, and the cleanup disables and deletes them again.",
        /** The language of names, cities and the like in generated records; a setting of the open collection, saved with it. */
        dataLanguage: "Language of the generated values",
        dataLanguageNote: "Applies to this collection and is saved with it.",
        dataLocales: { de: "Deutsch", en: "English", fr: "Français" },
        close: "Close",
    },
    /** Names of what a new plan is called until the user renames it. */
    defaults: { collection: "New collection", scenario: "Scenario 1", copyOf: (name: string) => `${name} (copy)` },
    /** The ToolBox has given the open window another connection; `now` is null when it has none any more. */
    otherEnvironment: (opened: string, now: string | null) =>
        `This window belongs to ${opened}. The ToolBox ${now === null ? "has disconnected it" : `has connected it to ${now}`} since, so nothing was read or changed there. Connect it to ${opened} again, or save your plan and open the tool anew.`,
    fileDialogs: { collectionType: "Testdata collection", importTitle: "Import collection" },
    explorer: {
        label: "Table explorer",
        heading: "Tables",
        searchLabel: "Search tables",
        filterAll: "All",
        filterCustom: "Custom",
        loading: "Loading metadata …",
        disconnected: "No connection selected. Pick a Dataverse connection in the ToolBox, then reload.",
        reload: "Reload",
        loadFailed: "The tables could not be loaded.",
        listLabel: "Tables",
        addToCanvas: (table: string) => `Add ${table} to the canvas`,
        addTitle: "Add to the canvas",
        listHint: "Arrow keys move between tables. Enter or + adds the table to the canvas, Space shows its columns.",
        noMatch: (query: string) => `No table matches “${query}”.`,
        solutionLabel: "Solution",
        allSolutions: "All solutions",
        managedSolution: "managed",
        solutionsFailed: "The solutions could not be loaded.",
        solutionLoading: "Loading the tables of this solution …",
        solutionFailed: "The tables of this solution could not be loaded.",
        solutionEmpty: "This solution contains no tables.",
    },
    canvas: {
        label: "Plan",
        empty: {
            title: "Create connected test records",
            stepsLabel: "How a plan is made",
            steps: [
                { title: "Add tables", text: "Click + next to a table on the left, or drag it here. Each table becomes a card." },
                { title: "Link the cards", text: "Drag from the dot at a card’s edge onto another card, for example from a contact to its account." },
                { title: "Start run", text: "The tool creates the records. The Cleanup tab removes them again." },
            ],
            openTables: "Show tables",
            orStart: "Or start from:",
            fromRecord: "An existing record",
            fromLibrary: "A saved collection",
            fromFile: "A collection file",
        },
        fitView: "Fit view",
        fitViewTitle: "Show all cards",
        tidyUp: "Tidy up",
        commands: "Commands",
        commandsTitle: "Search commands, tables and cards (Ctrl+K)",
        tidyUpTitle: "Arrange the cards by their links, parents on the left (Ctrl+Shift+L)",
        tidyUpSelection: (n: number) => `Tidy up selection (${n})`,
        selectAll: "Select all",
        menuLabel: "Canvas commands",
        shortcutTidyUp: "Ctrl+Shift+L",
        shortcutSelectAll: "Ctrl+A",
    },
    undo: {
        undo: "Undo",
        redo: "Redo",
        restore: "Restore",
        undoTitle: "Undo (Ctrl+Z)",
        redoTitle: "Redo (Ctrl+Shift+Z)",
        removed: (n: number) => (n === 1 ? "Card removed" : `${n} cards removed`),
    },
    card: {
        label: (name: string) => `Card ${name}`,
        remove: "Remove card",
        /** Acts on every selected card. */
        duplicate: (cards: number) => (cards > 1 ? `Duplicate ${String(cards)} cards` : "Duplicate card"),
        duplicateTitle: (cards: number) => (cards > 1 ? `Duplicate ${String(cards)} cards (Ctrl+D)` : "Duplicate card (Ctrl+D)"),
        nameRow: "Label",
        nameLabel: "Card name",
        nameTitle: "Only the name of this card on the canvas. It is not written to Dataverse.",
        count: "Count",
        countValue: (count: number) => count.toLocaleString("en-US"),
        countTotal: recordNoun,
        countTitle: "How many records this card creates.",
        /** Why a card creates more records than its count says. */
        countScaled: (count: number, scale: number, total: number) =>
            `${count.toLocaleString("en-US")} × ${scale.toLocaleString("en-US")} = ${total.toLocaleString("en-US")} records, because of “All counts ×” above the canvas.`,
        countLimit: (min: number, max: number) => `${min} to ${max.toLocaleString("en-US")}`,
        countClamped: (entered: string, used: number) => `“${entered}” is outside the limit, ${used.toLocaleString("en-US")} was used.`,
        countPer: (parents: readonly string[]) => `per ${parents.join(" × ")}`,
        countPerTitle: (parents: readonly string[]) =>
            parents.length === 1 ? `Creates records for each ${parents[0] ?? ""}.` : `Creates records for each combination of ${listOf(parents)}.`,
        statusTitle: "The status the records end up in after they were created.",
        columnsHeading: "Columns of each record",
        status: "Status",
        statusDefault: "Default",
        /** On a card: single records have a value of their own there. */
        differ: (records: number) => `${records} ${plural(records, "differs", "differ")}`,
        differTitle: "Show these records in the data preview.",
        differHelp: (records: number) => `${records} ${plural(records, "record differs", "records differ")}.`,
        differShow: "Show",
        differShowLabel: (column: string) => `Show records with their own ${column}`,
        columnsFailed: "Columns could not be loaded.",
        /** The mark after the name of a lookup the record cannot be created without. */
        requiredTag: "required",
        unknownLookup: "unknown",
        unknownLookupTitle: "This column does not exist in this environment.",
        chipEach: "each",
        chipEachTitle: "Creates records for each record of the card this lookup points to.",
        chipSpread: "in turn",
        chipSpreadTitle: "Does not change the count: the records of the card this lookup points to are handed out one after the other.",
        chipMatch: "matching",
        chipMatchTitle: "Does not change the count: each record gets the one that its other links lead to.",
        helpChange: "Change",
        helpChangeLabel: (lookup: string) => `Change ${lookup}: how its records are linked`,
        helpEach: (count: number, parent: string, combined: boolean) =>
            combined
                ? `Creates ${count.toLocaleString("en-US")} ${recordNoun(count)} for every record of ${parent}, in every combination with the other “for each” lookups.`
                : `Creates ${count.toLocaleString("en-US")} ${recordNoun(count)} for every record of ${parent}.`,
        helpSpread: (parent: string, total: number) =>
            total === 1
                ? `All records use the one record of ${parent}.`
                : `Records take turns using the ${total.toLocaleString("en-US")} records of ${parent}.`,
        helpChance: (parent: string, total: number) => `Each gets one of the ${total.toLocaleString("en-US")} records of ${parent} by chance.`,
        helpMatch: (child: string, parent: string, via: string) => `Each ${child} gets the ${parent} of its ${via}.`,
        legendLabel: "Lookup links",
        legendEach: "For each",
        legendEachText: "every parent record gets its own child records.",
        legendMatch: "Matching",
        legendMatchText: "child records get the parent record that their other links lead to.",
        legendSpread: "In turn",
        legendSpreadText: "child records take turns using the parent records.",
        legendAssociation: "Many-to-many",
        legendAssociationText: "records of two cards are linked through a relationship of their own, in a dotted line.",
        legendParty: "Takes part",
        /** Asks which column a link between two cards is for; the columns follow (From, To, Cc …). */
        linkAs: (card: string, activity: string) => `${card} in ${activity} as …`,
        legendPartyText: "records of a card take part in an activity (sender, recipients), in a dash-dot line.",
        /** The label of a link on the canvas; the lookup's name is on the card row the link starts at. */
        edgeEach: (count: number | null) => (count === null ? "for each" : `for each ×${count.toLocaleString("en-US")}`),
        edgeAria: (child: string, parent: string, lookup: string) => `Link ${child} → ${parent} (${lookup})`,
        associationAria: (a: string, b: string, relationship: string) => `Many-to-many link ${a} ↔ ${b} (${relationship})`,
        partyAria: (activity: string, participant: string, list: string) => `${participant} takes part in ${activity} (${list})`,
        edgeSpread: "in turn",
        edgeMatch: "matching",
        unlink: (lookup: string) => `Unlink ${lookup}`,
        unlinkTitle: "Unlink",
        pickTarget: (lookup: string) => `Target of ${lookup}`,
        pickTargetPlaceholder: "Card …",
        needCard: (tables: string) => `Add a card first: ${tables}`,
        portIn: (card: string) => `Link target of ${card}`,
        portOut: (card: string) => `Link start of ${card}`,
        portLookup: (lookup: string) => `Port of lookup ${lookup}`,
        portList: (list: string) => `Port of list ${list}`,
        dropPortTitle: "Drop a card here to link it",
        dragPortTitle: "Drag onto another card to link the two",
        columnsLabel: "Columns on the card",
        addColumn: "Add column",
        addColumnPlaceholder: "Add column …",
        /** An entry of the list of columns to add; a lookup names the tables it can point to. */
        columnOption: (column: string, logicalName: string, targets: string | null) => `${column} (${logicalName})${targets === null ? "" : ` → ${targets}`}`,
        removeColumn: (column: string) => `Remove column ${column}`,
        removeColumnTitle: "Remove from the card",
        lookupOpen: "not bound",
        /** What an empty required lookup gets: the business unit of the user, or the user. */
        lookupOwn: { businessunit: "your business unit", systemuser: "you" },
        lookupOwnTitle: "The run fills this in. Link a card to use another record.",
        existingToggle: "Use an existing record",
        existingTitle:
            "The card stands for a record that is already in the environment, for example a price list or a currency. Nothing is created for it, and a cleanup leaves it alone.",
        existingBadge: "existing",
        existingColumn: "Find by",
        existingColumnPlaceholder: "Column …",
        existingValue: "Value",
        existingNotChosen: "not chosen yet",
        existingFirst: "The first record that matches is used.",
        /** Below the box “Use an existing record” that cannot be unticked. */
        existingOnly: "To create new business units, allow them under Settings > Advanced.",
        valuesPlaceholder: "Choose or type …",
        valuesLoading: "Searching …",
        valuesFailed: (reason: string) => `The records could not be read: ${reason}`,
        valuesNone: (text: string) => (text === "" ? "No record found." : `No record contains “${text}”.`),
        valuesMore: (shown: number) => `Only the first ${shown}. Type to find others.`,
        poolSize: "Records to take",
        poolTitle:
            "The first N records that match form a pool: the records that point to this card get one of them each, in turn or by chance. 1 is the first record only.",
        poolOrder: "Handed out",
        poolTurn: "In turn",
        poolRandom: "By chance",
        existingPoolBadge: (size: number) => `pool of ${size}`,
        statusOnCard: (status: string) => `Status: ${status}`,
    },
    planBar: {
        dismiss: "Close message",
        nameLabel: "Collection name",
        /** Asked by "Save" while the plan still has the name every new one starts with. */
        nameTitle: "What should the collection be called?",
        nameMissing: "Enter a name for the collection.",
        nameBody: "You find it under this name in the Collections tab, with all cards and values.",
        cardCount: (n: number) => `${n} ${plural(n, "card", "cards")}`,
        linkCount: (n: number) => `${n} ${plural(n, "link", "links")}`,
        recordCount: (n: number) => `${n.toLocaleString("en-US")} ${recordNoun(n)}`,
        size: (cards: number, links: number, records: number) =>
            `${cards} ${plural(cards, "card", "cards")} · ${links} ${plural(links, "link", "links")} · ${records.toLocaleString("en-US")} ${recordNoun(records)}`,
        import: "Import",
        export: "Export",
        exportCollection: "Save as collection file",
        /** The menu that holds import and export in a narrow plan bar. */
        file: "File",
        label: "Collection",
        scaleWord: "All counts",
        scaleLabel: "Multiply the number of records of the whole plan",
        edgeCases: "Test limits",
        edgeCasesTitle:
            "Tests how your environment copes with unusual data. Fills every column that takes a value with its limits: longest text, special characters, smallest and largest number, empty. A value you set stays as it is.",
        save: "Save",
        unsaved: "Unsaved changes",
        warning: "Warning",
        manyRecordsTitle: (records: number, limit: number) =>
            `This plan creates ${records.toLocaleString("en-US")} records, more than ${limit.toLocaleString("en-US")}. See Problems.`,
        saveAndImport: "Save and import",
        importTitle: "Replace the plan?",
        importBody: "The plan on the canvas has unsaved changes. Importing a file replaces it.",
        importDiscard: "Discard and import",
        code: {
            menu: "Code",
            tooltip: "Copies the code to the clipboard, to paste into VS Code or Visual Studio",
            javascript: "Copy JavaScript code",
            typescript: "Copy TypeScript code",
            csharp: "Copy C# code",
            copied: "Code copied to the clipboard. Paste it into a file in VS Code or Visual Studio.",
        },
        diagram: {
            svg: "Save as picture (SVG)",
            mermaid: "Save as Mermaid text",
            text: "Save as description (text)",
            records: (n: number) => `${n.toLocaleString("en-US")} ${recordNoun(n)}`,
            existingRecord: "existing record",
            forEach: "for each parent record",
            spreadAcross: "the parent records in turn",
            matching: "the parent record that the other links lead to",
            linkAll: "all with all",
            linkTurn: "in turn",
            linkSentence: (child: string, parent: string, column: string, mode: string) => `${child} points to ${parent} through ${column} (${mode})`,
            partySentence: (activity: string, participant: string, list: string, mode: string) =>
                `${participant} takes part in ${activity} as ${list} (${mode})`,
            associationSentence: (from: string, to: string, relationship: string, mode: string) =>
                `${from} and ${to} are linked through ${relationship} (${mode})`,
        },
    },
    layout: {
        explorerEdge: "Width of the table explorer",
        dockEdge: "Height of the bottom area",
        hideExplorer: "Hide tables (Ctrl+B)",
        showExplorer: "Show tables (Ctrl+B)",
        hideDock: "Hide bottom area (Ctrl+J)",
        showDock: "Show bottom area (Ctrl+J)",
        inspectorEdge: "Width of the inspector",
        hideInspector: "Hide inspector (Ctrl+Alt+B)",
        showInspector: "Show inspector (Ctrl+Alt+B)",
        /** The rail buttons of a narrow window: they keep one name whether the drawer is open or not (aria-expanded tells). */
        explorerRail: "Tables (Ctrl+B)",
        inspectorRail: "Inspector (Ctrl+Alt+B)",
    },
    columnList: {
        open: "Columns",
        title: (card: string) => `Columns of ${card}`,
        close: "Close the list",
        search: "Search columns",
        loading: "Loading columns …",
        onCard: "On this card",
        moreColumns: "More columns",
        noMatch: (query: string) => `No column matches “${query}”.`,
        requiredTitle: "Dataverse creates no record without this lookup, so it stays on the card.",
        linkTo: "Link to",
        linkToCard: (lookup: string, card: string) => `Link ${lookup} to ${card}`,
        newCard: (table: string) => `New ${table} card`,
        linkToNewCard: (lookup: string, table: string) => `Link ${lookup} to a new ${table} card`,
        /** Instead of a new card for a table whose records plans do not create. */
        chooseExisting: (table: string) => `Choose ${table}`,
        linkToExisting: (lookup: string, table: string) => `Link ${lookup} to an existing ${table}`,
    },
    inspector: {
        label: "Inspector",
        empty: "Select a card on the canvas to edit its count, status and columns here.",
        several: (shown: string, count: number) => `${count} cards are selected. Showing ${shown}.`,
        columns: "Columns",
        columnsAuto: "Required columns are filled automatically. Add a column to choose its value yourself.",
        link: {
            lookup: (child: string, parent: string) => `${child} → ${parent}`,
            association: (a: string, b: string) => `${a} ↔ ${b}`,
            party: (activity: string, participant: string) => `${participant} takes part in ${activity}`,
            removeLookup: "Remove link",
            removeAssociation: "Remove link",
            removeParty: "Remove link",
            sharedAncestor: (cards: readonly string[]) => `Only combinations whose records belong to the same ${listOf(cards)} record are created.`,
            question: (child: string, parent: string) => `How many ${child} per ${parent}?`,
            questionPool: (child: string, parent: string) => `Which ${parent} for each ${child}?`,
            /** `via` is the first card of the way that leads to the parent. */
            matchTitle: (parent: string, via: string) => `The ${parent} of its ${via}`,
            matchDetail: (child: string, parent: string, via: string) => `Every ${child} gets the ${parent} that its ${via} belongs to:`,
            eachTitle: (parent: string, count: number, child: string) => `Every ${parent} gets ${count.toLocaleString("en-US")} × ${child}`,
            eachDetail: (parent: string, count: number, child: string, parents: number) =>
                `${count.toLocaleString("en-US")} × ${child} for each ${parent} record (${parents.toLocaleString("en-US")} in the plan).`,
            eachDetailCombined: (parent: string, count: number, child: string) =>
                `${count.toLocaleString("en-US")} × ${child} for each ${parent} record, in every combination with the other “for each” links.`,
            spreadTitle: (count: number, child: string, parent: string) => `${count.toLocaleString("en-US")} × ${child} in total, ${parent} in turn`,
            spreadTitleOpen: (parent: string) => `${parent} in turn`,
            chanceTitle: (parent: string) => `${parent} by chance`,
            spreadDetail: (parent: string, parents: number) =>
                parents === 1
                    ? `They all use the one record of ${parent}.`
                    : `They take turns using the ${parents.toLocaleString("en-US")} records of ${parent}.`,
            creates: "Creates",
            recordCount: (n: number) => `${n.toLocaleString("en-US")} ${recordNoun(n)}`,
            moreThan: (n: number) => `more than ${n.toLocaleString("en-US")} records`,
            pictureParent: (parent: string, index: number) => `${parent} ${index}`,
            removeHint: (label: string) => `${label} (Delete on the canvas)`,
        },
    },
    linkHints: {
        section: "Links",
        notLinked: "This card is not linked to another one yet. Pick the column that links them:",
        /** `cards` reads "Contact → Account". */
        link: (cards: string, lookup: string) => `Link: ${cards} (${lookup})`,
        /** On the canvas while no card is linked. */
        canvas: "Not linked yet: drag from the dot at a card’s edge to another card.",
        /** Above the lookups to choose from, after a line was drawn between two cards that can be linked in several ways. */
        which: "Which lookup links the two cards?",
    },
    associations: {
        section: "Many-to-many links",
        add: "Link with",
        addPlaceholder: "+ Link with …",
        modeLabel: (other: string) => `How the records are linked with ${other}`,
        modes: { all: "each with each", turn: "in turn" },
        remove: (other: string) => `Remove link with ${other}`,
    },
    parties: {
        /** Who can be in a list of participants, for the hint that no card of the plan can yet. */
        who: "Contact, Account or User",
        anotherCard: "Another card …",
        modeLabel: (list: string, other: string) => `Which records of ${other} go in ${list}`,
        modes: { all: "always all", turn: "in turn" },
        remove: (list: string, other: string) => `Remove ${other} from ${list}`,
    },
    palette: {
        title: "Command palette",
        search: "Search commands, tables and cards",
        placeholder: "Type a command, a table or a card …",
        results: "Results",
        keyNames: { ctrl: "Ctrl", shift: "Shift", alt: "Alt", del: "Del", enter: "Enter", esc: "Esc" },
        none: "Nothing matches.",
        groups: {
            linked: (card: string) => `Add and link to ${card}`,
            commands: "Commands",
            tables: "Add a table",
            cards: "Go to a card",
        },
        add: (table: string) => `Add ${table}`,
        /** What a table row says about the link it makes: the new card holds the lookup (child) or the selected card does (parent). */
        linksChild: (card: string, column: string) => `points to ${card} (${column})`,
        linksParent: (card: string, column: string) => `${card} points to it (${column})`,
        goTo: (card: string) => `Go to ${card}`,
        cardRecords: (count: number) => `×${count.toLocaleString("en-US")}`,
        keys: { move: "move", run: "run", addOnly: "add without link", close: "close" },
        commands: {
            undo: "Undo",
            redo: "Redo",
            save: "Save the collection to the library",
            exportFile: "Export the collection as a file",
            importFile: "Import a collection file",
            newValues: "Generate new values",
            duplicate: "Duplicate the selected cards",
            deleteCards: "Delete the selected cards",
            explorer: "Show or hide the tables",
            inspector: "Show or hide the inspector",
            dock: "Show or hide the bottom area",
            tidyUp: "Arrange the cards by their links",
            openTab: (tab: string) => `Open the ${tab} tab`,
        },
    },
    dock: {
        label: "Dock",
        tabsLabel: "Dock tabs",
        /** The button for the tabs that do not fit; `problems` is the count of the Problems tab when it is among them. */
        moreTabs: (hidden: number, problems: number) =>
            `More tabs (${hidden})${problems > 0 ? `, ${problems} ${plural(problems, "problem", "problems")}` : ""}`,
        tabs: {
            columns: "Columns",
            problems: "Problems",
            preview: "Data preview",
            run: "Run",
            runLog: "Recent runs",
            cleanup: "Cleanup",
            library: "Collections",
        },
    },
    columns: {
        pickTable: "Pick a table on the left to see its columns.",
        loading: "Loading columns …",
        loadFailed: "The columns could not be loaded.",
        reload: "Reload",
        searchLabel: "Search columns",
        filterAll: "All",
        filterRequired: "Required",
        filterLookups: "Lookups",
        tableLabel: (table: string) => `Columns of ${table}`,
        columnHeader: "Column",
        displayNameHeader: "Display name",
        typeHeader: "Type",
        requiredHeader: "Required",
        rulesHeader: "Rules",
        valueHeader: "Value",
        noMatch: "No column matches this filter.",
    },
    fieldValue: {
        viaLookup: "via lookup",
        filledByDataverse: "filled by Dataverse",
        /** The column that says who created a record. */
        filledWithRunUser: "the user of the run",
        viaParties: "via cards",
        onCard: "on the card",
        valueFor: (column: string) => `Value for ${column}`,
        dateHint:
            "Date as YYYY-MM-DD, or relative to the run in UTC: today, today+14d, today-3m, today+1y, now+2h. range(today-30d, today) picks a random date between two dates; add spread to hand the dates out evenly over the records, weekdays to keep to working days: range(today-12m, today, spread, weekdays). a | b picks one of several.",
        textHint:
            "{n} is the record number, {firstname} the value of another column of the same record, {customerid.name} a value of the parent record. a | b*3 | c picks one of several, a value with *3 three times as often. faker(city) picks a kind of fake text: firstName, lastName, fullName, company, jobTitle, city, street, zipCode, country, email, phone, url, word, sentence. file(pdf) fills a column that holds a file (a note's document) with a small sample file: png, txt, csv or pdf.",
        /** The title of a button inside a value box, which its keys open from the box. */
        withShortcut: (title: string) => `${title} (Alt+Down)`,
        samplePicture: "Sample picture",
        numberHint:
            "A number. seq(100, 5) counts 100, 105, 110 …, range(10, 99) picks a random number, 5 | 10*4 picks one of several, a value with *4 four times as often.",
        several: (list: string) => `One of: ${list}`,
        typeValue: "Type a value",
        automatic: "automatic",
        empty: "empty",
        suggestions: {
            open: (column: string) => `Suggestions for ${column}`,
            perRecord: "Different for each record",
            numbered: "Text with a number",
            oneOf: "One of several",
            countUp: "Count up",
            random: "Random number",
            madeUp: "Made-up values",
            fake: {
                firstName: "First name",
                lastName: "Last name",
                fullName: "Full name",
                company: "Company",
                jobTitle: "Job title",
                city: "City",
                street: "Street",
                zipCode: "Postal code",
                country: "Country",
                email: "Email address",
                phone: "Phone number",
                url: "Web address",
                word: "Word",
                sentence: "Sentence",
            },
            sampleFiles: "Content of a sample file",
        },
        calendar: {
            open: (column: string) => `Calendar for ${column}`,
            format: "YYYY-MM-DD",
            previousMonth: "Previous month",
            nextMonth: "Next month",
            /** 0 is Sunday. */
            firstWeekday: 0,
            month: (day: Date) => day.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }),
            weekday: (day: Date) => day.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }).slice(0, 2),
            day: (day: Date) => day.toLocaleDateString("en-US", { dateStyle: "full", timeZone: "UTC" }),
            time: "Time (UTC)",
            relative: "Counted from the day of the run",
            relativeDays: (days: number) => (days === 0 ? "Today" : `${days > 0 ? "+" : "−"}${Math.abs(days)} days`),
        },
    },
    columnInfo: {
        textFormats: { Email: "Email", Phone: "Phone", Url: "URL", TickerSymbol: "Ticker symbol" } as Record<string, string>,
        lookupKinds: { lookup: "Lookup", customer: "Customer", owner: "Owner" },
        numberKinds: { integer: "Whole number", bigint: "Big whole number", decimal: "Decimal number", double: "Floating-point number", money: "Currency" },
        text: "Text",
        image: "Image",
        partyList: "List of participants",
        multiline: "Multiline",
        boolean: "Yes/No",
        date: "Date",
        dateTime: "Date and time",
        choice: (options: number) => `Choice (${options})`,
        choices: (options: number) => `Multiple choice (${options})`,
        state: (options: number) => `State (${options})`,
        status: (options: number) => `Status reason (${options})`,
        id: "ID",
        required: "Required",
        recommended: "Recommended",
        notSettable: "cannot be set on create",
        range: (min: number, max: number) => `${min.toLocaleString("en-US")} to ${max.toLocaleString("en-US")}`,
        decimals: (places: number) => `${places} decimal ${plural(places, "place", "places")}`,
    },
    preview: {
        existing: "This card uses an existing record, so there is nothing to preview.",
        pickCard: "Pick a card to see its records.",
        runId: (id: string) => `Run ID ${id}`,
        reroll: "New values",
        /** `changed` are the records with values of their own among those not shown. */
        showing: (shown: number, total: number, changed: number) =>
            `Showing ${shown} of ${total} records.${changed > 0 ? ` ${changed} of the others ${plural(changed, "has a value", "have values")} of ${plural(changed, "its", "their")} own.` : ""}`,
        tableLabel: (card: string) => `Preview of ${card}`,
        hint: "Type into a cell to change one record.",
        ownTitle: "For this record only. Delete goes back to the value of the card.",
        cellLabel: (column: string, record: number) => `${column}, record ${record}`,
        fromCard: "as on the card",
        prefixTitle: (prefix: string) => `Every record gets “${prefix}” in front, so that it can be found and deleted again.`,
        refused: (text: string, column: string, hint: string) => `“${text}” does not fit ${column}. ${hint}`,
        numberLike: "Write a number like 1500 or 99.5.",
        twoNumbers: (thousands: string, fraction: string) => `That can be two numbers. Write ${thousands} or ${fraction}.`,
        dateLike: "Write a date like 2026-12-31, or today+14d.",
        timeLike: "Write a date like 2026-12-31 14:30, or today+14d.",
        atMost: (characters: number) => `It takes ${characters} characters at most.`,
        allowed: (range: string) => `Allowed: ${range}.`,
        paste: {
            open: "Paste from Excel",
            body: "Copy the rows in Excel, with the column names as the first row. Then press Ctrl+V in the box.",
            box: "Copied rows",
            start: "First record",
            fills: (records: readonly number[], columns: readonly string[]) =>
                `Fills ${recordNoun(records.length)} ${recordRanges(records)}: ${listOf(columns)}.`,
            filled: (records: readonly number[], columns: readonly string[]) =>
                `Filled ${recordNoun(records.length)} ${recordRanges(records)}: ${listOf(columns)}.`,
            replaced: (records: readonly number[]) => `Overwrote what you had set for ${recordNoun(records.length)} ${recordRanges(records)}.`,
            notNames: (names: readonly string[]) =>
                `The first row counts as a record, because this table only knows ${listOf(names.map((n) => `“${n}”`))} of its names.`,
            replaces: (records: readonly number[]) => `Overwrites what you set for ${recordNoun(records.length)} ${recordRanges(records)}.`,
            count: (records: number) => `The card creates ${records.toLocaleString("en-US")} records with that.`,
            noColumn: (texts: readonly string[]) => `Left out, because there is no column for it: ${listOf(texts)}.`,
            unread: (cells: readonly string[], more: number) => `Left out, because it does not fit: ${listOf(more > 0 ? [...cells, `${more} more`] : cells)}.`,
            unreadCell: (text: string, column: string, record: number) => `“${text}” (${column}, record ${record})`,
            rowsLeft: (rows: number, total: number) =>
                `Left out: ${rows} ${plural(rows, "row", "rows")}, because the card creates only ${total.toLocaleString("en-US")} ${recordNoun(total)}.`,
            nothing: "Nothing in it fits a column of this table.",
            confirm: "Fill in records",
            cancel: "Cancel",
        },
    },
    problems: {
        none: "No problems. The plan can run.",
        label: "Problems",
        warningTag: "Warning",
        manyRecords: (records: number, limit: number) =>
            `This plan creates ${records.toLocaleString("en-US")} records, more than ${limit.toLocaleString("en-US")}. The run takes a while: check the counts and the “for each” lookups. It can still start.`,
        /** `to` is the card a lookup points to, `via` the other linked card whose own `to` would be the fitting one. */
        canDiffer: (to: string, via: string) => `${to} can differ from the ${to} of its ${via}.`,
        countOnceMatched: (records: number, card: string) => `Matching them makes it ${records.toLocaleString("en-US")} × ${card}.`,
        match: "Match them",
        ofRecord: (record: number, text: string) => `Record ${record}: ${text}`,
        matchTitle: "Every record then gets the one that its other links lead to.",
        issues: {
            "metadata-failed": () => "The table's metadata could not be loaded.",
            "unknown-column": (c) => `The column “${c}” does not exist in this environment.`,
            "invalid-value": (c) => `The value for “${c}” does not fit the column.`,
            "too-long": (c) => `The value for “${c}” gets too long with the highest record number.`,
            "invalid-status": () => "The target status does not fit this table.",
            "status-unreachable": () => "The status transitions this table allows do not lead to the target status.",
            "unknown-lookup": (c) => `The lookup “${c}” does not exist in this environment.`,
            "lookup-target": (c) => `The lookup “${c}” cannot point to this table in this environment.`,
            "lookup-not-settable": (c) => `Dataverse fills the lookup “${c}” itself; it cannot be set when a record is created. Remove the link.`,
            "required-lookup": (c) => `The required lookup “${c}” is not set.`,
            "no-prefix-column": () => "The table has no writable text column for the run prefix.",
            "prefix-too-long": (c) => `“${c}” is too long to still hold the run prefix ${RUN_PREFIX_START}…-.`,
            "existing-incomplete": () => "Choose the column and value that find the existing record.",
            "only-existing": () =>
                "This card would create new business units. Tick “Use an existing record” to choose one, or allow new ones under Settings > Advanced.",
            "unknown-relationship": (c) => `The many-to-many relationship “${c}” does not exist for these two tables in this environment.`,
            "too-many-associations": (c) =>
                `The link “${c}” would join more than ${MAX_ASSOCIATIONS.toLocaleString("en")} pairs of records. Lower a count or let the records take turns.`,
            "unknown-party-column": (c) => `The list “${c}” does not exist on this activity in this environment, or Dataverse does not take it on create.`,
            "party-target": (c) =>
                `The records of this card cannot take part in “${c}”: only accounts, contacts, users and the like can take part in an activity.`,
            "too-many-parties": (c) =>
                `The list “${c}” would get more than ${MAX_PARTIES.toLocaleString("en")} parties. Lower a count or let the records take turns.`,
            "party-single": (c) =>
                `The list “${c}” holds one participant, but a record would get several. Use one record, or let the records take turns with a single card.`,
            "bad-reference": (c) =>
                `“${c}” uses a value in braces that does not exist. {firstname} needs the column with this logical name on this card, {customerid.name} the linked card and the column on it. A column cannot use itself, not even through another one. Text in double braces stays as it is: {{firstname}}.`,
            "too-many-records": () =>
                `This card would create more than ${MAX_RECORDS_PER_CARD.toLocaleString("en")} records. Lower a count or “All counts ×” in the plan bar: counts multiply along lookups.`,
        } satisfies Record<IssueCode, (column: string) => string>,
    },
    planProblems: {
        "unknown-node": "The card no longer exists.",
        "metadata-missing": "The metadata of this table is not loaded.",
        "not-a-lookup": "This column is not a lookup.",
        "not-settable": "Dataverse fills this lookup itself; it cannot be set when a record is created.",
        "not-a-party-column": "This column is not a list of participants that Dataverse takes when the activity is created.",
        "wrong-target": "This lookup cannot point to this table.",
        "self-reference": "A card cannot point to itself.",
        cycle: "This connection would form a loop. Parents are created before their children.",
        "no-free-lookup": "Neither of these two cards has a free lookup to the other.",
        "not-bound": "This lookup is not bound to a card.",
        "no-match": "No other link of this card leads to the card this lookup points to.",
        "not-editable": "This column does not take a fixed value.",
        "invalid-value": "The value does not fit this column.",
        "invalid-status": "This status reason does not belong to this status.",
        "existing-record": "A card for an existing record has no values, status or lookups of its own.",
        "not-existing-record": "This card does not stand for an existing record.",
        "no-relationship": "These two tables have no many-to-many relationship with this name.",
        "already-associated": "These two cards are already linked this way.",
        "has-lookups": "Unbind the lookups and remove the sender and recipients of this card first: an existing record keeps what it has.",
        "invalid-json": "The file is not valid JSON.",
        "wrong-format": "The file is not a testdata collection.",
        "unsupported-version": "This collection comes from a newer version of the tool.",
        "invalid-content": "The collection is damaged and was not loaded.",
        "save-failed": "The file could not be saved.",
        "open-failed": "The file could not be opened.",
        "code-blocked": "The plan has problems that stop a run, so it cannot be copied as code yet. See Problems.",
        "copy-failed": "The clipboard did not take the text.",
        "code-failed": "The code could not be created.",
    } satisfies Record<PlanProblem["code"], string>,
    run: {
        start: "Start run",
        existing: "existing",
        /** Why "Start run" does nothing; shown next to the button. */
        blocked: {
            noCards: "Add a table first.",
            notConnected: "Not connected.",
            loading: "Loading metadata …",
            problems: (n: number) => `${n} ${plural(n, "problem", "problems")}: open Problems`,
            running: "A run is in progress.",
        },
        prefixLabel: "Names start with",
        prefixHint: "This run prefix marks every record of the run, so that cleanup finds them all again.",
        copyPrefix: "Copy run prefix",
        prefixCopied: "Copied",
        prefixCopyFailed: "Copy failed",
        /** The user a run acts as: when it is continued, in the run tab and in the log. */
        asUser: (name: string) => `as ${name}`,
        missingRecords:
            "Nothing can be created yet. These existing records were not found or cannot be used (disabled, or an access team). Choose others on their cards:",
        recordsUnreadable: "Nothing can be created yet. Existing records could not be looked up:",
        /** An existing record a card stands for, by the column and value it is found with. */
        missingRecord: (column: string, value: string) => `${column} “${value}”`,
        /** Opens what most runs do not need: the user to run as and the estimate. */
        moreOptions: "Run as another user, time and load",
        confirmTitle: "Create records?",
        /** The text before and after the environment name, which the dialog shows in bold in between. */
        confirmBody: (total: number, user: string): [before: string, after: string] => [
            `${total.toLocaleString("en-US")} ${recordNoun(total)} will be created in `,
            user ? ` as ${user}.` : ".",
        ],
        manyRecords: (records: number, limit: number) =>
            `This run creates ${records.toLocaleString("en-US")} records, more than ${limit.toLocaleString("en-US")}.`,
        continueRun: "Continue run",
        continueTitle: "Continue this run?",
        continueBody: (missing: number): [before: string, after: string] => [
            missing === 0
                ? "Some links were not made. Only what is missing is made, in "
                : `${missing} ${missing === 1 ? "record is" : "records are"} not complete yet. Only what is missing is created, in `,
            ".",
        ],
        continueCorrected: (cards: string) => `With your changes to: ${cards}. Counts and links stay as they were when the run started.`,
        continueProblems: "The run cannot go on with these changes. Links and cards added after its start do not count:",
        continueHint:
            "The run keeps its run id. Records that were created stay as they are, failed records and status steps are tried again, links that are made are not made twice. A record whose answer was lost (a time-out or a server error; for a batch up to 100 records) may exist already: it is created again, so look at the Cleanup tab afterwards.",
        continueConfirm: "Continue",
        estimateLabel: "Estimate",
        estimateRequests: (total: number, reads: number, creates: number, steps: number, links: number) =>
            `About ${total.toLocaleString("en-US")} ${total === 1 ? "request" : "requests"}` +
            ` (${[
                `${creates.toLocaleString("en-US")} to create`,
                steps > 0 ? `${steps.toLocaleString("en-US")} for status` : "",
                links > 0 ? `${links.toLocaleString("en-US")} for links` : "",
                reads > 0 ? `${reads.toLocaleString("en-US")} to look up` : "",
            ]
                .filter(Boolean)
                .join(", ")})`,
        estimateTime: (seconds: number) => {
            if (seconds < 1) return "under a second";
            if (seconds < 59.5) return Math.round(seconds) === 1 ? "about a second" : `about ${String(Math.round(seconds))} seconds`;
            if (seconds < 5400) return Math.round(seconds / 60) === 1 ? "about a minute" : `about ${String(Math.round(seconds / 60))} minutes`;
            return `about ${(Math.round(seconds / 360) / 10).toLocaleString("en-US")} hours`;
        },
        estimateAllowance: (share: number, limit: number) =>
            `${share < 0.01 ? "Under 1" : `About ${String(Math.round(share * 100))}`}% of the ${limit.toLocaleString("en-US")} requests per five minutes that Dataverse allows.`,
        estimateStorage: (bytes: number) =>
            bytes < 1024 * 1024
                ? `about ${Math.max(1, Math.round(bytes / 1024)).toLocaleString("en-US")} KB of storage`
                : `about ${(Math.round(bytes / 104857.6) / 10).toLocaleString("en-US")} MB of storage`,
        estimateHint: "A rough guess from the plan alone, without plug-ins or flows. Files, notes and images need more storage.",
        automationWarning: "These tables have automation that reacts when records are created or changed. It may change, slow down or refuse them:",
        automationLine: (plugins: number, workflows: number, flows: number) =>
            [
                plugins > 0 ? `${plugins} ${plural(plugins, "plug-in step", "plug-in steps")}` : "",
                workflows > 0 ? `${workflows} ${plural(workflows, "workflow", "workflows")}` : "",
                flows > 0 ? `${flows} ${plural(flows, "cloud flow", "cloud flows")}` : "",
            ]
                .filter(Boolean)
                .join(", "),
        runAsLabel: "Run as user (optional)",
        runAsHint:
            "The full name of a user. Records are then created in that user’s name, and “you” on a card is that user. Needs the privilege “Act on Behalf of Another User”; a name nobody has stops the run before anything is created.",
        automationChecking: "Checking for plug-ins, workflows and flows …",
        recordsChecking: "Checking the existing records …",
        automationIncomplete: "The check could not read everything, so this list may be incomplete.",
        skipPlugins: "Skip custom plug-ins for this run",
        skipPluginsHint: "Needs the privilege “Bypass Custom Business Logic”; the run fails without it. Workflows and cloud flows still run.",
        /** The line under a long record list: how many records are not listed. */
        more: (n: number) => `… and ${n} more`,
        cancel: "Cancel",
        create: "Create",
        idle: "No run yet. “Start run” creates the records of the preview.",
        phases: { running: "Running", failed: "Failed", aborted: "Aborted", done: "Done", withErrors: "Finished with errors", nothing: "Nothing created" },
        progress: (created: number, total: number) => `${created} of ${total} created`,
        progressWithLinks: (created: number, total: number, links: number) =>
            `${created} of ${total} created · ${links} ${plural(links, "link", "links")} made`,
        linksGivenUp: (relationship: string) => `the remaining links through ${relationship} were not tried after repeated failures.`,
        linkFailed: (other: string, relationship: string, reason: string) => `could not link to ${other} through ${relationship}: ${reason}`,
        progressLabel: "Run progress",
        cleanUpRun: "Clean up this run",
        abort: "Abort run",
        nothingNew: (reason: string) => `Nothing new was created. ${reason}`,
        interrupted: (reason: string) => `The run was interrupted: ${reason}`,
        failuresLabel: "Errors",
        recentLabel: "Created last",
        perCardLabel: "Created per card",
        perCard: (created: number, planned: number) => (created === planned ? String(created) : `${created} of ${planned}`),
        readBack: {
            label: "Calculated values",
            intro: "Calculated and rollup columns that Dataverse works out itself:",
            read: "Read values",
            recalculate: "Recalculate rollups, then read",
            recalculateTitle:
                "Dataverse updates rollup columns in the background, often an hour later. This asks for the rollups of the first records now (needs the right to run the calculation).",
            reading: "Reading …",
            problemsLabel: "Records that could not be read",
            problem: (card: string, number: number, step: "read" | "recalculate", column: string, reason: string) =>
                step === "recalculate"
                    ? `${card}, record ${String(number)}: recalculating ${column} failed: ${reason}`
                    : `${card}, record ${String(number)}: reading failed: ${reason}`,
            cardLabel: (card: string) => `Calculated values of ${card}`,
            caption: (card: string, shown: number, created: number) => `${card}: ${shown} of ${created} records read`,
            record: "Record",
            none: "–",
            kinds: { calculated: "calculated", rollup: "rollup" },
        },
        skipped: "skipped because a linked record is missing.",
        statusNotSet: (reason: string) => `created, but status not set: ${reason}`,
        hints: {
            privilege:
                "The user running this lacks a privilege on this table (create, or append and assign for a lookup). Ask an administrator for a role that has it, or run as a user who does.",
            duplicate:
                "A duplicate rule or an alternate key refused the record. Change the values it looks at (a pattern with {n} makes each one different) or switch the rule off in the test environment.",
            "missing-record":
                "A record this one points to does not exist. Check the card for the existing record, and that nothing deleted a parent record during the run.",
            required: "A column that must have a value is empty. Fill it on the card, then run again.",
            plugin: "Custom logic on this table (a plug-in or business rule) refused the record. Read its message, adjust the values, or skip custom plug-ins in the confirmation.",
            value: "A value does not fit its column (length, range, option or format). Check the columns of this card; “Test limits” in the plan bar may be on.",
            status: "The target status cannot be reached from the first status. Pick another status on the card, or check the state transitions of the table.",
            throttle:
                "Dataverse slowed the run down because it sent too many requests. The tool tries again by itself; if records still failed, run again later.",
            unavailable: "The service did not answer, so the record may exist anyway. Look at the Cleanup tab before running again.",
            stopped: "The run was aborted before this record was sent. Nothing was created for it.",
        },
        showCard: "Show card",
        showCardFor: (record: string) => `Show the card of ${record}`,
    },
    runLog: {
        empty: "No run yet. After the first run you find here what it created.",
        listLabel: "Recent runs",
        title: (id: string) => `Run ${id}`,
        time: (at: Date) => at.toLocaleString("en-US", { dateStyle: "short", timeStyle: "short" }),
        /** Shorter than `time`, for a list to choose from: "today, 7:12 PM" or "Dec 22, 2:05 PM". */
        when: (at: Date, now: Date) =>
            at.toDateString() === now.toDateString()
                ? `today, ${at.toLocaleTimeString("en-US", { timeStyle: "short" })}`
                : at.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
        outcomes: { done: "Done", aborted: "Aborted", error: "Interrupted" },
        unknownEnvironment: "Environment unknown",
        created: (n: number) => `${n} created`,
        /** The tool deleted the records of the run afterwards. */
        deleted: { all: "since deleted", some: "partly deleted" },
        deletedNote: {
            all: "The records the tool created in this run were deleted with the tool.",
            some: "Some records of this run were deleted with the tool.",
        },
        failed: (n: number) => `${n} failed`,
        skipped: (n: number) => `${n} skipped`,
        interrupted: (reason: string) => `The run was interrupted: ${reason}`,
        status: (status: string) => `Status: ${status}`,
        more: (n: number) => `and ${n} more`,
        loadFailed: (reason: string) => `The saved runs could not be read; new runs are listed for this session only: ${reason}`,
        saveFailed: (reason: string) => `The run log could not be saved and will be gone after a restart: ${reason}`,
    },
    record: {
        open: "Open in the browser",
        openFailed: (reason: string) => `The record could not be opened: ${reason}`,
        copyLink: (name: string) => `Copy link to ${name}`,
        copied: "Link copied",
        copyFailed: (reason: string) => `The link could not be copied: ${reason}`,
        noId: "No link: the id was not saved.",
    },
    library: {
        empty: "No collection saved yet.",
        emptyHint: "Save the plan on the canvas as a collection with Save (Ctrl+S). It stays here after you close the tool.",
        searchLabel: "Search collections",
        noMatch: "No collection matches the search.",
        listLabel: "Saved collections",
        saveAsNew: "Save as new",
        newCollection: "New collection",
        savedAt: (at: Date) => `Saved ${at.toLocaleString("en-US", { dateStyle: "short", timeStyle: "short" })}`,
        scenarios: (n: number) => `${n} scenarios, the first one is shown`,
        current: "On the canvas",
        modified: "Changed",
        open: "Open",
        duplicate: "Duplicate",
        export: "Export",
        delete: "Delete",
        confirmDelete: "Delete permanently",
        cancel: "Cancel",
        discardWarning: "Unsaved changes will be lost.",
        discardAndStartNew: "Discard and start new",
        discardAndOpen: "Discard and open",
        saveAndStartNew: "Save and start new",
        saveAndOpen: "Save and open",
        damaged: (n: number) =>
            `${n} saved ${plural(n, "entry", "entries")} could not be read. ${plural(n, "It stays", "They stay")} in the library untouched.`,
        problems: {
            "load-failed": (detail: string | null) => `The saved collections could not be read, nothing was changed${detail ? `: ${detail}` : "."}`,
            "save-failed": (detail: string | null) => `Saving to the library failed${detail ? `: ${detail}` : "."}`,
            "library-full": () => "The library is full. Delete a collection to save a new one.",
            "not-found": () => "This collection is no longer in the library.",
            "export-failed": (detail: string | null) => `The collection could not be exported${detail ? `: ${detail}` : "."}`,
        },
    },
    agent: {
        label: "Note from the AI",
        proposed: "An AI proposed this plan. Review it on the canvas; nothing is created until you confirm the run.",
        discard: "Discard",
        cleanup: (runId: string, tables: string, environment: string, url: string) =>
            `An AI asks to delete the test data of run ${runId} (tables: ${tables}) with one bulk-delete job in ${environment} (${url}). Nothing is deleted until you confirm.`,
        cleaning: (runId: string) => `The cleanup job for run ${runId} is being created. The AI gets the answer when it is done.`,
        createJob: "Create cleanup job",
        running: "The run for the AI is under way. Its result goes back when it ends.",
        invalid: (reason: string) => `Error: the AI's request could not be carried out: ${reason}`,
        failed: (reason: string) => `Error: the AI could not be answered: ${reason}`,
        answered: "The answer went back to the AI.",
    },
    derive: {
        open: "From a record",
        title: "Copy an existing record",
        intro: "Find a record in your environment. The tool makes a plan that creates it again with its values. That plan replaces the one on the canvas.",
        unsaved: "The plan on the canvas has unsaved changes. Save it first, or it is lost.",
        whichTable: "Which table is the record in?",
        searchTables: "Search tables",
        tables: "Tables",
        noTable: (text: string) => `No table matches “${text}”.`,
        whichRecord: (table: string) => `Which record of ${table}?`,
        otherTable: "Other table",
        searchRecords: (table: string) => `Search in ${table}`,
        /** The name of the choice next to the search field, and its entries. */
        searchIn: "Search in",
        inColumn: (column: string) => `in ${column}`,
        records: "Records",
        searching: "Searching …",
        noRecord: (text: string, column: string) => (text === "" ? `No record has a value in ${column}.` : `No record has “${text}” in ${column}.`),
        more: (shown: number) => `Only the first ${shown}. Type to find others.`,
        notSearchable: "This table has no text column to search in.",
        changed: (at: Date) => `changed ${at.toLocaleString("en-US", { dateStyle: "short", timeStyle: "short" })}`,
        failed: (reason: string) => `Reading failed: ${reason}`,
        gone: "This record no longer exists. Pick another one.",
        linked: "Records it is linked to",
        linkedKeep: "Use the ones that are already there",
        linkedCopy: "Create copies of them, too",
        derive: "Create plan",
        running: "Reading …",
        cancel: "Cancel",
    },
    cleanup: {
        noCards: "Nothing to clean up yet. After a run you can delete its records here.",
        intro: "A bulk-delete job lets Dataverse delete records in the background. You need one per table, in this order. The queries find the records by their names.",
        manualTitle: "Do it yourself in Dynamics 365",
        copyAll: "Copy all",
        copyAllLabel: "Copy all FetchXML queries",
        help: [
            "Open Settings > Data Management > Bulk Record Deletion and choose New.",
            "In the query step pick the table and add the condition shown below: the column “begins with” the prefix. Advanced Find or a FetchXML tool accepts the FetchXML itself.",
            "Check the matching records in the result list before you start the job.",
            "Create one job per table, in the order listed: records that point to others go first. Or use the buttons above: the tool then does it for you, after you confirm.",
        ],
        which: "Which run do you want to delete?",
        records: (n: number) => `${n} ${plural(n, "record", "records")}`,
        /** In place of a number, for a run of which only records can be left that the tool does not know. */
        perhapsSome: "maybe some left",
        perhapsSomeWhy:
            "The tool knows of no record that is still there. A record whose answer from Dataverse was lost, or an invoice made from an order, can still exist: the bulk-delete job finds it by its name.",
        /** `reason` is what Dataverse answered for the first of them. */
        unread: (tables: string, reason: string) => `No bulk-delete job yet, because the columns of ${tables} could not be read: ${reason}`,
        readAgain: "Try again",
        /** Together with `fromColleagues` and the prefix one sentence: the choice that reaches beyond the user's own runs. */
        allOfTables: "All test data of these tables",
        fromColleagues: ", from colleagues too: every name that starts with",
        noRuns: "No run to delete in this environment. After a run its records can be deleted here.",
        orderLabel: "Delete order",
        copy: "Copy",
        copied: "Copied",
        copyFailed: "Copy failed",
        copyQuery: (table: string) => `Copy FetchXML for ${table}`,
        directTitle: "Let the tool clean up",
        createJob: "Create bulk-delete job",
        createJobInstead: "Create bulk-delete job instead",
        createJobTitle: "Create a bulk-delete job?",
        createJobBody: (scope: string, tables: number) =>
            `One job in Dataverse will delete the records of ${tables} ${plural(tables, "table", "tables")} (children first) whose name begins with ${scope}. It starts right away and cannot be stopped from here.`,
        createJobConfirm: "Create job",
        jobCreated: (name: string) => `Job “${name}” was created. Follow it under Settings > Data Management > Bulk Record Deletion.`,
        jobFailed: (reason: string) => `The job could not be created: ${reason}`,
        deleteRun: (n: number, runId: string) => `Delete ${n} ${plural(n, "record", "records")} of ${runId}`,
        deleteThisRun: (n: number) => `Delete the ${n === 1 ? "record" : `${n} records`} of this run`,
        deleteTitle: "Delete records?",
        deleteBody: (runId: string, n: number) =>
            `${n} ${plural(n, "record", "records")} of run ${runId} will be deleted, children first. Deleted records cannot be restored, and Dataverse may also delete what is attached to them, such as notes and activities.`,
        invoices: "Invoices that an order created while it was invoiced are not included: the bulk-delete job finds them.",
        deleteConfirm: "Delete",
        cancel: "Cancel",
        environmentIs: "Environment",
        deleting: (done: number, total: number) => `${done} of ${total} deleted`,
        deleted: (runId: string, deleted: number, failed: number) =>
            failed === 0
                ? `${deleted} ${plural(deleted, "record", "records")} of run ${runId} deleted.`
                : `Run ${runId}: ${deleted} deleted, ${failed} could not be deleted:`,
        alreadyGone: (n: number) => `${n} ${plural(n, "was", "were")} gone already.`,
        deleteConfirmed: "Dataverse confirmed it.",
        /** `left` are the records of the run that are still there. */
        deleteAborted: (left: number) => `Stopped, ${left} ${plural(left, "record is", "records are")} still there.`,
        abortDelete: "Stop",
        businessUnits: "Business units are disabled first, because Dataverse only deletes disabled ones.",
        businessUnitsByHand: "Disable the business units before you start their job: Dataverse only deletes disabled ones.",
    },
    aiGuide: {
        open: "Use with AI",
        close: "Close",
        intro: "Your AI can call these actions. It knows the tool as",
        effects: { reads: "Only reads", confirm: "You confirm" },
        /** By the name of the action in pptb.config.json. */
        actions: {
            describe: {
                short: "Finds tables and columns",
                text: "Names required columns, lookups, choices and statuses, too.",
                ask: ["Which columns does a contact need, and which lookups does it have?"],
            },
            check: {
                short: "Plans test data",
                text: "Checks the plan against the environment and shows its first records.",
                ask: ["Plan 20 accounts with 3 contacts each and German names, but do not create them yet."],
            },
            run: {
                short: "Creates test data",
                text: "Opens the plan in a new tab of the ToolBox. You start the run there. Your AI waits up to five minutes for the result.",
                ask: ["Create two contacts with a task each, one of them completed."],
            },
            cleanup: {
                short: "Deletes the test data of a run",
                text: "Opens the run in a new tab of the ToolBox. Once you confirm there, Dataverse deletes the records in the background. Your AI waits up to five minutes for you.",
                ask: ["Delete the test data you have just created."],
            },
        },
        examples: "Ask your AI, for example",
        copy: "Copy",
        copied: "Copied. Paste it into the chat with your AI.",
        commandCopied: "Copied. Run it in a terminal, with your token in place of TOKEN.",
        copyFailed: "Copying did not work. The text is selected now, so press Ctrl+C.",
        connect: "Connect your AI",
        steps: [
            'At the bottom left of the ToolBox desktop app, click the MCP icon and tick "Keep MCP Server Running".',
            'Click "Connect" for Claude Desktop (needs Node.js) or Visual Studio Code.',
            'Restart Claude Desktop. In Visual Studio Code, press Ctrl+Shift+P, choose "MCP: List Servers" and start "pptb".',
        ],
        claudeCode: 'For Claude Code, run this command instead of steps 2 and 3, with the "Auth Header Value" from the MCP page as TOKEN:',
        privacy:
            "The provider of your AI gets what the AI reads: names of tables, columns, choices and statuses, the planned values, ids of created records and error messages. PPTB also tells it the names and addresses of your connections.",
    },
};

export type Messages = typeof en;
