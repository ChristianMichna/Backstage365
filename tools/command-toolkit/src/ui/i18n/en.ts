import type { Added } from "../../core/added";
import type { ClosablePanel, PanelName } from "../../app/layoutStore";
import type { Feature } from "../../app/settingsStore";
import type { FilledIn, Fixed } from "../../core/ribbon/parameters";
import type { DemandKind } from "../../core/ribbon/conditionEditing";
import type { Problem } from "../../core/errors";
import type { PublishStep } from "../../core/ribbon/publish";
import type { Check, Condition } from "../../core/ribbon/conditions";
import type { TextAttribute } from "../../core/ribbon/editing";
import type { BarLocation } from "../../core/ribbon/location";
import type { Reference } from "../../core/ribbon/references";
import type { Situation } from "../../core/ribbon/preview";
import type { Misfit } from "../../core/ribbon/menuKinds";
import type { HeaderButton } from "../../core/ribbon/icon";

type AppQuestion = Extract<Check, { kind: "app" }>["asks"];
type RecordState = Extract<Situation, { location: "form" }>["record"];
type Named = Record<string, string>;

export interface Messages {
    /** For what the browser can say itself, such as the names of languages. */
    locale: string;
    start: {
        title: string;
        solutions: string;
        findSolution: string;
        tables: string;
        findTable: string;
        pickSolution: string;
        noTables: string;
        place: string;
        placeHint: string;
        pickTable: string;
        /** Above the bar at the very top, which belongs to no table. */
        withoutTable: string;
    };
    addTable: {
        open: string;
        title: string;
        search: string;
        hint: string;
        none: string;
        add: string;
        adding: string;
        failed: (table: string) => string;
        back: string;
    };
    pickList: { nothingFound: string; more: (count: number) => string };
    header: { changeTable: string };
    settings: {
        open: string;
        language: string;
        darkMode: string;
        /** What the language of the catalog calls itself. */
        ownName: string;
        title: string;
        hint: string;
        simple: { name: string; hint: string };
        expert: { name: string; hint: string };
        active: string;
        groups: Record<"daily" | "rare", string>;
        /** The term is the word of the ribbon for it. */
        features: Record<Feature, { name: string; hint: string; term: string }>;
        done: string;
        notKept: string;
    };
    /** What the tool itself has brought into the environment. */
    added: {
        title: (environment: string) => string;
        none: string;
        kinds: Record<Added["what"], { name: string; hint: string }>;
        remove: (name: string) => string;
        removeShort: string;
        removing: string;
        takesTime: string;
    };
    places: Record<BarLocation, { name: string; hint: string }>;
    list: {
        place: string;
        own: string;
        ownCount: (count: number) => string;
        none: string;
        add: string;
        addMenu: string;
        kindsToAdd: Record<"modern" | "classic", { name: string; hint: string }>;
        /** Marks a button that opens a menu. */
        menu: string;
        /** Marks a button that is not published yet. */
        isNew: string;
        /** At a button of Microsoft this ribbon has moved. */
        ofMicrosoft: string;
        modern: string;
        modernHint: string;
        elsewhere: string;
        forAllTables: string;
        changes: string;
        withoutButton: (count: number) => string;
        kinds: Named;
        others: string;
        atTop: { title: string; hint: string };
        hiddenToo: (count: number) => string;
        /** Marks a button that is hidden for everybody. */
        off: string;
    };
    /** The choice of an app, and versions of a button for one. */
    apps: {
        choose: string;
        every: string;
        everyHint: string;
        /** What an app has of its own. */
        has: (versions: number, others: number) => string;
        ownIn: (app: string) => string;
        previewIn: (app: string) => string;
        onlyInOne: string;
        fromTable: string;
        ownVersion: string;
        onlyHere: string;
        haveVersion: (apps: string[]) => string;
        shared: string;
        /** The same, when some apps show something else. */
        sharedByOthers: string;
        calls: (functionName: string) => string;
        differs: string;
        /** The app has a version of the menu that lacks this entry. */
        lacks: string;
        same: string;
        changeHere: (app: string) => string;
        changeEverywhere: string;
        of: Record<
            "button" | "menu",
            {
                /** While an app is open that shows the one of the table. */
                belongsToTable: (app: string) => string;
                /** Says what a version of its own is. */
                copyHint: (app: string) => string;
                versions: string;
                isVersion: (app: string) => string;
                /** The same for a version that somebody has switched off outside of the tool. */
                isOff: (app: string) => string;
                useOriginal: string;
                /** The same as a change of the draft. */
                isOfTableAgain: string;
            }
        >;
        /** What goes with the version of a menu. `others` are the entries that no other app has. */
        menuGoes: (app: string, others: string[]) => string;
        /** What else goes with a menu of the table: the entries of single apps, which do not show here. */
        menuHolds: (entries: string[]) => string;
        /** After the user has gone back to the one of the table. */
        isOfTableAgain: (label: string) => string;
        elsewhere: string;
        classic: string;
    };
    /** How the user arranges the window. */
    layout: {
        resize: string;
        sizeOf: Record<PanelName, string>;
        hide: Record<ClosablePanel, string>;
        show: Record<ClosablePanel, string>;
        keys: Record<ClosablePanel, string>;
    };
    chain: {
        button: string;
        appearsWhen: string;
        onClick: string;
        onlySelected: string;
        undo: string;
        undoWithKey: string;
        /** After the user has deleted something, beside the button that undoes it. */
        deleted: (label: string) => string;
        /** At the same place, after a new modern menu has taken a classic button in. `isElsewhere`: it could not keep its place. */
        turnedClassic: (menu: string, button: string, isElsewhere: boolean) => string;
        removeAction: string;
        /** Names the key that does the same. */
        withKey: (text: string) => string;
        visible: string;
        probablyVisible: string;
        hidden: string;
        inMenu: (label: string) => string;
        notInBar: string;
        isOff: string;
        barLoading: string;
        unknown: string;
        needsBar: string;
        notInBarBrief: string;
        needsUnknown: string;
        opensMenu: string;
        entries: (count: number) => string;
        /** For a menu whose entries the app looks up itself. */
        filledByApp: string;
        /** Marks a menu that comes from Microsoft or an installed solution. */
        otherMenu: string;
        /** On a button of Microsoft the user has opened. */
        original: string;
        otherMenuHint: string;
        otherEntries: string;
        hiddenForAll: string;
        addFirst: string;
        addEntry: string;
        addInto: (menu: string) => string;
        newEntry: string;
        emptyMenu: string;
        takeInTitle: string;
        takeInHint: string;
        takeIn: string;
        findButton: string;
        /** Why buttons do not go into a menu. `menu` names it where the text does not stand in it. */
        misfits: Record<Misfit, (buttons: string[], menu?: string) => string>;
        menuForThem: (count: number) => string;
        addTo: string;
        noConditions: string;
        parametersMissing: (count: number) => string;
        likeItsMenu: string;
        menuWithoutConditions: string;
        onlyWithoutSelection: string;
        /** `assumed`: how many of them the tool cannot know. */
        allMet: (assumed: number, all: number) => string;
        met: (met: number, all: number) => string;
        noAction: string;
        incomplete: string;
        whatHappens: string;
        pickAction: string;
        addCondition: string;
        takeOver: string;
        foreignCommand: string;
        empty: string;
        emptyHint: string;
    };
    /** What a button does that the user is dragging, where the mouse is now. */
    drop: {
        before: (button: string) => string;
        after: (button: string) => string;
        into: (menu: string) => string;
        toOpen: (button: string) => string;
        toAdd: (button: string) => string;
        notSeen: (button: string, menu: string) => string;
        onlyPlain: (button: string, menu: string) => string;
    };
    conditionPicker: {
        kicker: (button: string) => string;
        title: string;
        new: string;
        kinds: Record<DemandKind, { title: string; hint: string }>;
        allMustHold: string;
        allMustHoldSimple: string;
        hint: string;
        own: string;
        microsofts: string;
        /** The kinds of conditions Microsoft's buttons have. */
        groups: Record<"formState" | "selection" | "table" | "record" | "other", string>;
    };
    conditionEditor: {
        rows: string;
        minimum: string;
        maximum: string;
        noMaximum: string;
        mayDo: string;
        column: string;
        findColumn: string;
        otherColumn: string;
        value: string;
        comparison: string;
        equals: string;
        differs: string;
        add: string;
        /**
         * What counts while the app does not know the value, or the function gives no answer.
         * "missing": a condition about an empty value, for which an empty column is an answer.
         */
        noAnswer: Record<"value" | "missing" | "javascript" | "opposite", { title: string; met: string; notMet: string }>;
        met: string;
        notMet: string;
        opposite: string;
        mustHold: string;
        mustNotHold: string;
        /** For somebody who has not switched on the feature. */
        combineHint: string;
        orHint: string;
        orElse: string;
        orElseHint: string;
        orElseHintSome: string;
        removeAlternative: (text: string) => string;
        followsLater: string;
        /** Which buttons a change is for. */
        goesFor: string;
        onlyThis: string;
        othersKeep: string;
        all: (count: number) => string;
    };
    /** Buttons that switch a feature for experts on. */
    switchOn: Record<"languages" | "combining" | "actions" | "classicButtons", string>;
    /** What a click does. */
    actionPicker: {
        kicker: (button: string) => string;
        title: string;
        kind: string;
        kinds: Record<"javascript" | "url", string>;
        inTurn: string;
        inTurnHint: string;
        sameWindow: string;
        earlier: (position: number, name: string) => string;
        remove: (position: number, name: string) => string;
        add: string;
        address: string;
        addressHint: string;
        noAddress: string;
        other: (name: string) => string;
        moreHint: string;
        /** The same for a click that opens a URL. */
        moreThanUrlHint: string;
        modernHint: string;
        /** In its place once classic buttons are offered. */
        addClassicHint: string;
        formula: string;
        forExperts: string;
    };
    functionPicker: {
        file: string;
        findFile: string;
        otherFile: string;
        functionName: string;
        noneFound: string;
        typeName: string;
    };
    /** What a function gets. */
    parameters: {
        title: string;
        nothing: string;
        unread: string;
        add: string;
        which: string;
        /** @param name What the function calls it. */
        whichFor: (name: string) => string;
        missing: string;
        optional: string;
        choose: string;
        surplus: string;
        /** @param name The function the values were chosen for. */
        chosenFor: (name: string) => string;
        find: string;
        ownHint: string;
        own: Record<Fixed, string>;
        yesNo: Record<"true" | "false", string>;
        earlier: (position: number, name: string) => string;
        remove: (position: number, name: string) => string;
        filledIn: Record<FilledIn, string>;
    };
    iconPicker: {
        icon: string;
        change: string;
        title: string;
        source: string;
        sources: Record<"webResources" | "microsoft", string>;
        find: string;
        icons: string;
        /** Why a search may find nothing. */
        hints: Record<"webResources" | "microsoft", string>;
        none: string;
        noneHint: string;
        noneHintModern: string;
        upload: string;
        uploading: string;
        uploadFailed: (file: string, button: string) => string;
        understood: string;
        uploadHint: (solution: string) => string;
    };
    conditionGroups: Record<Condition["type"], { title: string; term: string; hint: string }>;
    preview: {
        title: string;
        hint: string;
        /** For the bar at the very top, where the app shows no labels. */
        hintAtTop: string;
        /** What stands at the very top beside the own buttons, as the app calls it. */
        atTop: { appName: string; buttons: Record<HeaderButton, string> };
        bar: string;
        /** What the user chooses a situation by: the state of the open record, or how many are selected. */
        recordState: string;
        records: Record<RecordState, string>;
        selected: string;
        selectedRows: (count: number) => string;
        realRecord: string;
        recordHint: string;
        /** Null for the user of the tool. */
        seenBy: (name: string | null) => string;
        seenByHint: string;
        findUser: string;
        me: string;
        rightsFailed: string;
        record: (name: string) => string;
        withoutRecord: string;
        findRecord: string;
        /** `selected` is the label of the selected button when it is one of them. */
        more: (count: number, selected: string | null) => string;
        less: string;
        notVisible: string;
        nothingHidden: string;
        menu: (label: string) => string;
        noOptions: string;
        hiddenOthers: (count: number) => string;
        showHidden: string;
        /** Instead of the usual hint, while the preview shows them. */
        hintHidden: string;
    };
    details: {
        title: string;
        close: string;
        otherButton: string;
        modernButton: string;
        shownIn: string;
        inEveryApp: string;
        inOneApp: (app: string) => string;
        shownInHint: string;
        notOnRelatedTab: string;
        everyApp: string;
        onlyInApp: (app: string) => string;
        modernHint: string;
        formula: string;
        formulaHint: string;
        isOffHint: string;
        switchOn: string;
        onlyOwnLanguage: string;
        hiddenForAll: string;
        hide: string;
        later: string;
        elsewhere: (place: string) => string;
        cannotMove: string;
        /** At an open button of Microsoft, before the user changes it. */
        original: string;
        /** At a button of Microsoft this ribbon has an own version of. */
        ownVersion: string;
        /** At an entry that has to stay in its menu. */
        bound: (place: string) => string;
        /** At something hidden that cannot be shown again on its own. */
        waits: string;
        restore: string;
        /** At an entry of an own version of a menu, when nobody knows how Microsoft has written it. */
        backToMenu: string;
        keepsChanges: string;
        showAgain: string;
        hideThis: (label: string) => string;
        showThisAgain: (label: string) => string;
        conditionOf: (button: string) => string;
        assume: string;
        yes: string;
        no: string;
        assumeHint: string;
        recordHint: string;
        /** Null for the user of the tool. */
        may: (name: string | null) => string;
        mayNot: (name: string | null) => string;
        columnNowhere: Record<"form" | "view", (column: string) => string>;
        columnMissing: Record<"form" | "view", (column: string, names: string) => string>;
        unexplainedHint: string;
        removeCondition: string;
        sharedWith: (buttons: string) => string;
        id: string;
        sequence: string;
        technicalNamesHint: string;
        /** For a condition that a feature of the settings can change. */
        forExperts: string;
        command: string;
        library: string;
        functionName: string;
        address: string;
        notInBarHint: string;
        hiddenBecause: (reason: string) => string;
        hiddenBecauseUnmet: (condition: string) => string;
        ignoresSelectionHint: string;
        visibleNow: string;
        probablyVisibleNow: string;
        allConditions: string;
        texts: Record<TextAttribute, string>;
        language: string;
        /**
         * @param language The one that lacks the text.
         * @param instead The text the app shows then, if any installed language has one.
         */
        noText: (language: string, instead?: string) => string;
        oneLanguage: string;
        /** Under a text that is the same for everybody. */
        everyLanguage: string;
        /** The same, where it cannot begin to differ. */
        alwaysEveryLanguage: string;
        languageHint: string;
        /** Under the tooltips, after the label has changed. */
        stillMicrosofts: string;
        /** Under the label, for the other languages. */
        stillSays: (texts: Array<{ language: string; text: string }>) => string;
        /** Under the label. */
        sameTooltip: string;
        moreLanguages: (languages: string) => string;
        inLanguage: (field: string, language: string) => string;
        place: string;
        placeAfter: (before: string) => string;
        placeFirst: string;
        firstAtTop: string;
        toTheLeft: string;
        toTheRight: string;
        delete: string;
        menu: string;
        entryOf: (menu: string) => string;
        placeInMenu: string;
        placeOf: (position: number, count: number) => string;
        up: string;
        down: string;
        toBar: string;
        deleteMenu: string;
        deleteEntry: string;
        done: string;
        replacesHint: string;
    };
    reasons: { unmet: (condition: string) => string; ignoresSelection: string; menu: (label: string) => string; emptyMenu: string; hiddenForAll: string };
    /** The changes nobody has published yet. */
    drafts: {
        title: string;
        restored: (when: string) => string;
        /** Others have published something that contradicts it. */
        isBehind: string;
        goOnWithout: string;
        notKept: string;
        noEnvironment: string;
    };
    /** What an AI proposes. */
    proposal: {
        title: string;
        buildsOn: string;
        environment: string;
        draft: (changes: number) => string;
        outdates: string;
        safety: string;
        failed: string;
        now: string;
        then: string;
        noBar: string;
        /** Buttons that come back may be missing in the preview. */
        gaps: string;
        marks: Record<"new" | "changed", string>;
        pick: string;
        /** A change that needs one the user does not want. */
        blocked: string;
        /** A change that is so already without one the user does not want. */
        idle: string;
        accept: (count: number) => string;
        acceptHint: string;
        taking: string;
        compare: string;
        discard: string;
        later: string;
    };
    findings: {
        count: (count: number) => string;
        checking: string;
        failed: string;
        missing: Record<Reference["what"], (id: string) => string>;
        duplicate: (id: string) => string;
        tooEarly: (place: string, sequence: number) => string;
        neededByTables: string;
        unknownElement: (element: string, parent: string) => string;
        arrangement: (element: string) => string;
        unknownAttribute: (element: string, attribute: string) => string;
        missingAttribute: (element: string, attribute: string) => string;
        badValue: (element: string, attribute: string, value: string) => string;
        strayText: (element: string) => string;
    };
    changes: {
        count: (count: number) => string;
        none: string;
        inDoubt: string;
        added: string;
        addedInEveryApp: string;
        inEveryApp: string;
        onlyInApp: (app: string) => string;
        deleted: string;
        changed: string;
        moved: string;
        version: string;
        command: string;
        icon: string;
        originalIcon: string;
        entryOrder: string;
        hidden: string;
        original: string;
        shownAgain: string;
        text: (field: string, before: string, after: string) => string;
        conditionAdded: (condition: string) => string;
        conditionRemoved: (condition: string) => string;
        conditionChanged: (condition: string) => string;
        calls: (call: string) => string;
        onlyInXml: string;
        discard: string;
        takeBack: string;
        takeBackOf: (title: string) => string;
        /** Which other changes go when one is taken back. */
        takesAlong: (titles: string[]) => string;
        takeAllBack: string;
        keep: string;
        pushedAside: (count: number) => string;
        view: string;
        /** Whether the comparison shows the whole ribbon. */
        extent: string;
        onlyChanges: string;
        fullXml: string;
        hiddenLines: (count: number) => string;
        /** The heading above those in the whole ribbon. */
        modern: string;
        sideBySide: string;
        inline: string;
        inEnvironment: string;
        draft: string;
    };
    history: {
        open: string;
        of: (table: string) => string;
        ofWholeApp: string;
        back: string;
        none: string;
        failed: string;
        original: string;
        neverDeleted: string;
        found: string;
        /** For a state of the environment that is not in the history yet. */
        now: string;
        notKept: string;
        same: string;
        changed: (first: string, others: number) => string;
        /** For a state nobody knows the changes of any more. */
        unknown: string;
        unpublished: (changes: string) => string;
        unconfirmed: string;
        onlySent: string;
        unreadable: string;
        lacksModern: string;
        inEnvironment: string;
        state: (number: number) => string;
        /** @param time ISO 8601. */
        when: (time: string) => string;
        export: string;
        notExported: string;
        bar: (place: string) => string;
        appBehind: string;
        effects: string;
        returns: string;
        goes: string;
        changes: string;
        dropped: string;
        openChanges: (count: number) => string;
        undoHint: string;
        rest: string;
        asXml: string;
        sameWay: string;
        currentHint: string;
        unconfirmedHint: string;
        busy: string;
        repeat: string;
        openAsDraft: string;
        goBack: string;
    };
    publish: {
        open: string;
        /** Leads to the changes, from where they can be sent. */
        review: string;
        running: string;
        seeResult: string;
        checked: string;
        checks: { schema: string; references: string; ids: string };
        problems: string;
        unfinished: (button: string, what: string) => string;
        safety: string;
        safetyHint: string;
        back: string;
        noEnvironment: string;
        send: (environment: string) => string;
        title: (environment: string) => string;
        seconds: (milliseconds: number) => string;
        since: (time: string) => string;
        steps: Record<PublishStep, { running: string; done: string; hint: string }>;
        /** In place of the others where there is no table. */
        ofWholeApp: { safetyHint: string; publish: { running: string; done: string; hint: string } };
        background: string;
        places: { environment: string; solution: string; app: string };
        verdicts: Record<
            "proven" | "notVisible" | "ownLanguage" | "notAllInSolution" | "missing" | "notInEnvironment" | "notRead",
            { title: (time: string) => string; hint: string }
        >;
        inEnvironment: string;
        notInEnvironment: string;
        inSolution: (table: string, solution: string) => string;
        partsNotInSolution: string;
        inApp: string;
        notInApp: string;
        notVisible: string;
        onlyOwnLanguage: string;
        isRepeat: string;
        notRead: string;
        failed: { title: string; before: string; after: string; stored: string };
        blocked: { title: string; hint: string };
        notInSolution: { title: string; hint: (table: string, solution: string) => string; add: string };
        otherEnvironment: { title: string; hint: string };
        conflict: {
            title: string;
            hint: string;
            overlap: string;
            arrived: (names: string[]) => string;
            before: string;
            after: string;
            keep: string;
            drop: string;
        };
        othersHint: string;
        retry: string;
        goBack: string;
        goOn: string;
    };
    /** The real click in the real app, without saving. */
    trial: {
        open: string;
        title: string;
        start: string;
        starting: string;
        hint: string;
        withoutDraft: string;
        /** The preview goes by the rights of `user`, the real app cannot. */
        ownRights: (user: string) => string;
        publishFirst: string;
        notInItsApp: (app: string) => string;
        /** While the user works on that app. */
        notInThisApp: (app: string) => string;
        everyAppHasOwn: string;
        onlyDev: string;
        pageTitle: (environment: string) => string;
        page: string;
        pageHint: string;
        install: (environment: string) => string;
        installing: string;
    };
    /** Microsoft's own place for formulas, in the browser. */
    designer: {
        title: string;
        hint: { click: string; visibility: string };
        publishFirst: string;
        open: string;
        opening: string;
        reloadHint: string;
        reload: string;
        notInApp: (table: string) => string;
    };
    openApp: {
        open: string;
        openIn: (app: string) => string;
        otherApp: string;
        opening: string;
        where: (table: string) => string;
        whereAtTop: string;
        failed: string;
        noApp: string;
        noOtherApp: (table: string) => string;
        which: string;
        notInApp: (table: string) => string;
        /** After a publish. Measured: a reload is not enough, it takes both the service worker and the local storage. */
        oldBar: string;
        oldBarTitle: string;
    };
    iconMissing: string;
    /** For a button of Microsoft that gets its own icon back, which no other table has. */
    iconUnknown: string;
    load: { loading: string; refreshing: string; problems: Record<Problem, string>; retry: string };
    checks: {
        not: (text: string) => string;
        and: string;
        or: string;
        always: string;
        never: string;
        assumed: (met: boolean) => string;
        inRecord: (values: string) => string;
        nowhere: Record<"form" | "view", string>;
        column: (name: string) => string;
        formStates: Named;
        /** Every record that is not new. */
        saved: string;
        formState: string;
        selection: (minimum: number, maximum: number | null) => string;
        selectionKind: string;
        value: (column: string, value: string) => string;
        notValue: (column: string, value: string) => string;
        valueKind: string;
        script: string;
        /** What a user with them may do, by their names without "prv". The ones every table has are about its records in general. */
        privileges: Named;
        /** The ones about one record. */
        recordPrivileges: Named;
        /** @param action One of `privileges` or `recordPrivileges`.
         * @param depth One of `depths`. */
        privilege: (action: string, depth: string | undefined) => string;
        /** One the tool has no words for. */
        otherPrivilege: (name: string) => string;
        depths: Named;
        privilegeKind: (table: string | null) => string;
        recordPrivilegeKind: string;
        /** One that no table has, e.g. to print. */
        otherPrivilegeKind: string;
        tableProperties: Named;
        tableName: (name: string) => string;
        tableKind: string;
        relationships: Named;
        app: Record<AppQuestion, string>;
        appKind: string;
        feature: (name: string, on: boolean) => string;
        anyOf: string;
        other: string;
        /** What rules ask that the tool cannot judge, by their type. */
        otherRules: Named;
        /** One the tool has no words for. */
        otherRule: (type: string) => string;
        unexplained: string;
        formula: string;
    };
    /** What an AI can do with the tool. */
    aiGuide: {
        open: string;
        close: string;
        /** The name of the tool follows. */
        intro: string;
        /** Whether an action changes something, and who decides. */
        effects: Record<"reads" | "confirm", string>;
        /** By the name of the action in pptb.config.json. `ask` holds examples to copy. */
        actions: Record<"read" | "check" | "propose", { short: string; text: string; ask: string[] }>;
        examples: string;
        copy: string;
        copied: string;
        commandCopied: string;
        copyFailed: string;
        connect: string;
        steps: string[];
        claudeCode: string;
        privacy: string;
    };
}

/** Names in a sentence. Of many it only has the first ones. */
const named = (names: string[]) => {
    const quoted = names.map((name) => `“${name}”`);
    return new Intl.ListFormat("en").format(names.length > 3 ? [...quoted.slice(0, 2), `${names.length - 2} more`] : quoted);
};
const cannotGo = (buttons: string[], menu: string | undefined) => `${named(buttons)} cannot go ${menu === undefined ? "in here" : `into “${menu}”`}:`;
const areClassic = ({ length }: string[]) => (length === 1 ? "it is a classic button" : "they are classic buttons");

export const en: Messages = {
    locale: "en",
    start: {
        title: "Which buttons do you want to look at?",
        solutions: "Solution",
        findSolution: "Find a solution",
        tables: "Table",
        findTable: "Find a table",
        pickSolution: "Pick a solution first.",
        noTables: "This solution has no tables.",
        place: "Location",
        placeHint: "Your buttons are there at once. The others follow a moment later.",
        pickTable: "Pick a table first.",
        withoutTable: "Without a table",
    },
    addTable: {
        open: "Add another table",
        title: "Add a table",
        search: "Search all tables",
        hint: "Only the table with its buttons goes into the solution, without columns, forms and views.",
        none: "This solution already has all tables that can have custom buttons.",
        add: "Add to the solution",
        adding: "Adding …",
        failed: (table) => `Not confirmed that ${table} is in the solution.`,
        back: "Back",
    },
    pickList: { nothingFound: "Nothing found.", more: (count) => `${count} more. Search by name.` },
    header: { changeTable: "Change table" },
    settings: {
        open: "Settings",
        language: "Language",
        darkMode: "Dark mode",
        ownName: "English",
        title: "How much should the tool show?",
        hint: "What is off only disappears from the window. Whatever is in your ribbon always stays.",
        simple: { name: "Simple", hint: "Create, move and hide buttons, set conditions, call a function. Enough for most tasks." },
        expert: { name: "Expert", hint: "Also shows everything from the lists below. You can switch on single items too." },
        active: "active",
        groups: { daily: "Useful every day", rare: "Rarely needed" },
        features: {
            languages: { name: "Texts in several languages", hint: "Label and tooltip for each language", term: "LocLabels" },
            combining: { name: "“Or” and “not” in conditions", hint: "At least one of them is met, or exactly not", term: "OrRule, InvertResult" },
            actions: { name: "Several actions per button", hint: "A click can also open URLs", term: "Actions, Url" },
            trial: { name: "Trial run", hint: "Click the real button in the app without saving anything", term: "Debug" },
            technicalNames: { name: "Show technical names", hint: "Ids and sequence numbers next to the button", term: "Id, Sequence" },
            classicButtons: {
                name: "Create classic buttons",
                hint: "“New button” also offers buttons of the ribbon. You can always edit the ones that are there",
                term: "RibbonDiffXml",
            },
            noAnswer: { name: "Behaviour on errors", hint: "What counts when a condition gets no answer", term: "Default" },
        },
        done: "Done",
        notKept: "Your settings could not be read or saved. What you choose here counts until you close the window.",
    },
    added: {
        title: (environment) => `Added to ${environment} by this tool`,
        none: "Nothing. There is no helper page and no helper solution here.",
        kinds: {
            page: { name: "Helper page", hint: "Runs trials of your buttons. The tool asks before it adds it again." },
            transport: {
                name: "Helper solution",
                hint: "Carries your changes when you publish. Your buttons stay without it. The next publish adds it again.",
            },
        },
        remove: (name) => `Remove ${name.toLowerCase()}`,
        removeShort: "Remove",
        removing: "Removing …",
        takesTime: "This can take a minute or two. You can go on meanwhile. Publishing and trial runs work again afterwards.",
    },
    places: {
        form: { name: "Form", hint: "Command bar of the main form" },
        view: { name: "View", hint: "Command bar of the main grid" },
        top: { name: "Global command bar", hint: "At the top right, on every page of every app" },
        subgrid: { name: "Subgrid", hint: "Command bar of a subgrid" },
    },
    list: {
        place: "Location",
        own: "Custom buttons",
        ownCount: (count) => `${count} custom`,
        none: "No custom buttons here",
        add: "New button",
        addMenu: "New menu",
        kindsToAdd: {
            modern: { name: "Modern", hint: "Published in seconds, also for one app only. A click calls one function." },
            classic: { name: "Classic", hint: "Part of the ribbon, for every app. A click can call several functions or open a URL." },
        },
        menu: "Menu",
        isNew: "new",
        ofMicrosoft: "Microsoft",
        modern: "modern",
        modernHint: "Made as in Microsoft’s command designer, so it is not in the ribbon XML.",
        elsewhere: "Location not known",
        forAllTables: "For all tables",
        changes: "More changes",
        withoutButton: (count) => `${count} not shown as a chain`,
        kinds: { HideCustomAction: "Hides", CommandDefinition: "Command", DisplayRule: "Display Rule", EnableRule: "Enable Rule" },
        others: "Other buttons",
        atTop: { title: "Microsoft’s buttons", hint: "Search, New, Filter, Settings and Help. They cannot be changed or hidden." },
        hiddenToo: (count) => `${count} not visible`,
        off: "off",
    },
    apps: {
        choose: "App",
        every: "Every app",
        everyHint: "What the table gives to all of them",
        has: (versions, others) =>
            [
                versions && (versions === 1 ? "1 own version" : `${versions} own versions`),
                others && (others === 1 ? "1 button only here" : `${others} buttons only here`),
            ]
                .filter(Boolean)
                .join(", ") || "Nothing of its own",
        ownIn: (app) => `Custom buttons in ${app}`,
        previewIn: (app) => `Preview in ${app}`,
        onlyInOne: "Only in one app",
        fromTable: "from the table",
        ownVersion: "own version",
        onlyHere: "only in this app",
        haveVersion: (apps) => `own version in ${apps.length === 1 ? apps[0] : `${apps.length} apps`}`,
        shared: "Shows in every app with this table.",
        sharedByOthers: "Shows in every app that has no version of its own.",
        calls: (name) => `Own version, calls ${name}`,
        differs: "Own version",
        lacks: "Own version of the menu, without this entry",
        same: "Same as in every app",
        changeHere: (app) => `Change it only for ${app}`,
        changeEverywhere: "Change it for every app",
        of: {
            button: {
                belongsToTable: (app) => `This button belongs to the table. ${app} shows the same one as every other app.`,
                copyHint: (app) => `“Only for ${app}” makes a copy with its own function, conditions, label and icon. The other apps keep the button as it is.`,
                versions: "Versions of this button",
                isVersion: (app) => `Only ${app} uses this version. The other apps show the button of the table, and later changes there do not arrive here.`,
                isOff: (app) => `This version is only for ${app}. While it is switched off, ${app} shows the button of the table.`,
                useOriginal: "Use the button of the table again",
                isOfTableAgain: "The button of the table again",
            },
            menu: {
                belongsToTable: (app) => `This menu belongs to the table. ${app} shows the same one as every other app.`,
                copyHint: (app) =>
                    `“Only for ${app}” makes a copy of the menu with all its entries. The other apps keep the menu as it is. For another entry you need no copy.`,
                versions: "Versions of this menu",
                isVersion: (app) => `Only ${app} uses this version. The other apps show the menu of the table, and later changes there do not arrive here.`,
                isOff: (app) => `This version is only for ${app}. While it is switched off, ${app} shows the menu of the table.`,
                useOriginal: "Use the menu of the table again",
                isOfTableAgain: "The menu of the table again",
            },
        },
        menuGoes: (app, others) =>
            `“Use the menu of the table again” deletes this version with all its entries${others.length ? `, also ${others.map((each) => `“${each}”`).join(", ")}, which only ${app} has` : ""}.`,
        menuHolds: (entries) => `Deleting this menu also deletes ${entries.map((each) => `“${each}”`).join(", ")}.`,
        isOfTableAgain: (label) => `“${label}” is the one of the table again in your draft.`,
        elsewhere: "Function in the other apps",
        classic: "A classic button. It is the same in every app, and so is every change to it.",
    },
    layout: {
        resize: "Drag to change the size, double-click for the usual one",
        sizeOf: {
            list: "Width of the list",
            details: "Width of the details",
            preview: "Height of the preview",
            changes: "Width of the list",
            history: "Width of the list",
        },
        hide: { list: "Hide the list", details: "Hide the details", preview: "Hide the preview" },
        show: { list: "Show the list", details: "Show the details", preview: "Show the preview" },
        keys: { list: "Ctrl+B", details: "Ctrl+Alt+B", preview: "Ctrl+J" },
    },
    chain: {
        button: "Button",
        appearsWhen: "Appears when",
        onClick: "On click",
        onlySelected: "Selected button only",
        undo: "Undo",
        undoWithKey: "Undo (Ctrl+Z)",
        deleted: (label) => `“${label}” is deleted in your draft.`,
        turnedClassic: (menu, button, isElsewhere) =>
            `“${menu}” is a classic menu now, because “${button}” is a classic button.${isElsewhere ? " It moved to the nearest place where a classic one can stand." : ""}`,
        removeAction: "Remove action",
        withKey: (text) => `${text} (Del)`,
        visible: "visible now",
        probablyVisible: "probably visible",
        hidden: "not visible now",
        inMenu: (label) => `in the menu “${label}”`,
        notInBar: "missing in the app",
        isOff: "switched off",
        barLoading: "bar is loading",
        unknown: "not known",
        needsBar: "Known as soon as the bar of the app is there",
        notInBarBrief: "The app does not have this button",
        needsUnknown: "Depends on something the tool does not know",
        opensMenu: "Opens a menu",
        entries: (count) => (count === 0 ? "no entries yet" : count === 1 ? "1 entry" : `${count} entries`),
        filledByApp: "The app looks up the entries",
        otherMenu: "Menu of the app",
        original: "Microsoft’s original",
        otherMenuHint: "The menu itself stays as it is. You can hide entries and add your own.",
        otherEntries: "Entries of the app",
        hiddenForAll: "hidden",
        addFirst: "Add the first entry",
        addEntry: "Entry",
        addInto: (menu) => `More entries for “${menu}”`,
        newEntry: "New entry",
        emptyMenu: "no entry yet",
        takeInTitle: "What goes into the menu?",
        takeInHint: "Take in buttons you have. Their conditions and functions come along.",
        takeIn: "Existing button",
        findButton: "Find a button",
        misfits: {
            publishedModern: (buttons, menu) => `${cannotGo(buttons, menu)} ${areClassic(buttons)}, and this menu is published as a modern one.`,
            forOneApp: (buttons, menu) =>
                `${cannotGo(buttons, menu)} ${areClassic(buttons)}, and this menu is for one app only. Classic menus show in every app.`,
            holdsModern: (buttons, menu) => `${cannotGo(buttons, menu)} ${areClassic(buttons)}, and this menu or something in it can only be modern.`,
            hasVersion: (buttons, menu) =>
                `${cannotGo(buttons, menu)} ${areClassic(buttons)}, and an app has its own version of this menu, which only modern menus can have.`,
            notLoaded: (buttons, menu) =>
                `${cannotGo(buttons, menu)} this menu would have to become a classic one, and the tool still lacks data from the environment for that.`,
            otherApp: (buttons, menu) => `${cannotGo(buttons, menu)} ${buttons.length === 1 ? "it is" : "they are"} for another app than this menu.`,
            classicMenu: (buttons, menu) => `${cannotGo(buttons, menu)} this menu is classic, and modern buttons do not fit.`,
        },
        menuForThem: (count) => (count === 1 ? "New menu for it" : "New menu for them"),
        addTo: "Add to the menu",
        noConditions: "Always visible",
        parametersMissing: (count) => (count === 1 ? "1 parameter missing" : `${count} parameters missing`),
        likeItsMenu: "Visible when the menu is visible",
        onlyWithoutSelection: "Only while no row is selected",
        menuWithoutConditions: "With a selected row, only when an entry has a rule about the selection",
        allMet: (assumed, all) => (assumed === 0 ? "All are met" : assumed === all ? "Assumed: all are met" : `All are met, ${assumed} of them assumed`),
        met: (met, all) => `${met} of ${all}`,
        noAction: "Does nothing",
        incomplete: "no action yet",
        whatHappens: "What should happen?",
        pickAction: "Choose an action",
        addCondition: "Add a condition",
        takeOver: "Add one that other buttons have:",
        foreignCommand: "Command from elsewhere",
        empty: "There are no custom buttons here yet.",
        emptyHint: "Or bring in one of Microsoft’s buttons: click it in the list, or drag it here.",
    },
    drop: {
        before: (button) => `Before “${button}”`,
        after: (button) => `After “${button}”`,
        into: (menu) => `Into the menu “${menu}”`,
        toOpen: (button) => `Drop to open “${button}” here`,
        notSeen: (button, menu) => `${cannotGo([button], menu)} nobody sees this menu in the app.`,
        onlyPlain: (button, menu) => `${cannotGo([button], menu)} only plain buttons and menus can stand in a menu.`,
        toAdd: (button) => `Drop to add “${button}” here`,
    },
    conditionPicker: {
        kicker: (button) => `Condition for ${button}`,
        title: "Add a condition",
        new: "New",
        kinds: {
            formState: { title: "Form state", hint: "New, saved or inactive" },
            value: { title: "Column value", hint: "For example: Status is “Active”" },
            selection: { title: "Selection", hint: "How many rows are selected" },
            recordPrivilege: { title: "Privilege on the record", hint: "What the user may do with the record on the form" },
            privilege: { title: "Privilege on the table", hint: "What the user may do with this table" },
            javascript: { title: "Your own JavaScript", hint: "A function that returns true or false" },
        },
        allMustHold:
            "The button only shows when all of its conditions are met. If one of them should be enough, select the one that is there and then “Or another condition”.",
        allMustHoldSimple: "The button only shows when all of its conditions are met. Or should one of them be enough?",
        hint: "Or take over one that other buttons in this bar have:",
        own: "From your buttons",
        microsofts: "From Microsoft",
        groups: {
            formState: "Form state",
            selection: "Selection",
            table: "Privileges on the table",
            record: "Privileges on the record",
            other: "Other privileges",
        },
    },
    conditionEditor: {
        rows: "Selected rows",
        minimum: "At least",
        maximum: "At most",
        noMaximum: "no limit",
        mayDo: "User may",
        column: "Column",
        findColumn: "Find a column",
        otherColumn: "Another column",
        value: "Value",
        comparison: "Comparison",
        equals: "equals",
        differs: "does not equal",
        add: "Add",
        noAnswer: {
            value: {
                title: "When the column is empty or missing",
                notMet: "The column must be on the form or in the view. Otherwise the condition is never met.",
                met: "The condition is also met while the column is empty, or not on the form or in the view.",
            },
            missing: {
                title: "When the column is missing",
                notMet: "The column must be on the form or in the view. Otherwise the condition is never met.",
                met: "The condition is also met while the column is not on the form or in the view.",
            },
            javascript: {
                title: "When the function gives no answer",
                notMet: "The condition is only met when the function returns true, not when it returns nothing or fails.",
                met: "The condition is also met when the function returns nothing or fails.",
            },
            opposite: {
                title: "When the function gives no answer",
                notMet: "The condition is only met when the function returns false, not when it returns nothing or fails.",
                met: "The condition is also met when the function returns nothing or fails.",
            },
        },
        met: "Condition is met",
        notMet: "Condition is not met",
        opposite: "This condition",
        mustHold: "must be met",
        mustNotHold: "must not be met",
        combineHint: "Should another condition be enough too? Or should the opposite count?",
        orHint: "Should another condition be enough too?",
        orElse: "Or another condition",
        orElseHint: "Then it is enough that one of them is met.",
        orElseHintSome:
            "Then it is enough that one of them is met. The ribbon cannot combine a privilege on the table with JavaScript, a selection or a privilege on the record.",
        removeAlternative: (text) => `Remove “${text}”`,
        followsLater: "When somebody changes the value, the bar only follows after saving.",
        goesFor: "Change applies to",
        onlyThis: "Only this button",
        othersKeep: "The others keep the condition they have.",
        all: (count) => `All ${count} buttons`,
    },
    switchOn: { languages: "Show languages", combining: "Show “or” and “not”", actions: "Show more actions", classicButtons: "Offer classic buttons" },
    actionPicker: {
        kicker: (button) => `On a click on ${button}`,
        title: "What a click does",
        kind: "What should happen?",
        kinds: { javascript: "Call a function", url: "Open a URL" },
        inTurn: "Happens in this order",
        inTurnHint: "The app does not wait: each action starts, even when the one before is still running or had an error.",
        sameWindow: "All URLs open in the same window. Only the last one stays in sight.",
        earlier: (position, name) => `Move action ${position} up: ${name}`,
        remove: (position, name) => `Remove action ${position}: ${name}`,
        add: "Another action",
        address: "URL",
        addressHint: "Begins with https:// or, for a page of this environment, with /. It opens in a new window.",
        noAddress: "The app cannot open this URL. It has to begin with https://, http:// or / and must not contain spaces.",
        other: (name) => `${name} belongs to the old Outlook client. You can only move or remove it.`,
        moreHint: "Should the click do something else too, or open a URL?",
        moreThanUrlHint: "Should the click do something else too, or call a function?",
        modernHint: "A modern button calls one function. Calling several or opening a URL takes a classic button.",
        addClassicHint: "A modern button calls one function. To call several or open a URL, add a classic button with “New button”.",
        formula: "The click runs a Power Fx formula. It can only be changed in the command designer of Power Apps. A function you choose here takes its place.",
        forExperts: "You can change what this button does once you show more actions.",
    },
    functionPicker: {
        file: "Library",
        findFile: "Find a library",
        otherFile: "Another library",
        functionName: "Function",
        noneFound: "No function can be made out in this library. You can type the name.",
        typeName: "Name of the function",
    },
    parameters: {
        title: "Parameters",
        nothing: "None",
        unread: "The tool cannot read what the function gets. It stays as it is until you add something here:",
        add: "Add a parameter",
        which: "Which parameter?",
        whichFor: (name) => `What does “${name}” get?`,
        missing: "Gets nothing yet",
        optional: "Can stay empty",
        choose: "Choose",
        surplus: "Not used by the function",
        chosenFor: (name) => `The values below still come from “${name}”. Check that they fit.`,
        find: "Find a parameter",
        ownHint: "A fixed value of your own",
        own: { StringParameter: "Text", IntParameter: "Number", DecimalParameter: "Number", BoolParameter: "Yes/No" },
        yesNo: { true: "Yes", false: "No" },
        earlier: (position, name) => `Move parameter ${position} up: ${name}`,
        remove: (position, name) => `Remove parameter ${position}: ${name}`,
        filledIn: {
            SelectedControlSelectedItemIds: "IDs of the selected rows",
            SelectedControlSelectedItemReferences: "References to the selected rows (id, name, table)",
            SelectedControlSelectedItemCount: "Number of selected rows",
            FirstSelectedItemId: "ID of the first selected row",
            SelectedControl: "gridContext",
            SelectedControlAllItemIds: "IDs of all rows shown",
            SelectedControlAllItemReferences: "References to all rows shown (id, name, table)",
            SelectedControlAllItemCount: "Number of all rows shown",
            SelectedControlUnselectedItemIds: "IDs of the rows not selected",
            SelectedControlUnselectedItemReferences: "References to the rows not selected (id, name, table)",
            SelectedControlUnselectedItemCount: "Number of rows not selected",
            SelectedEntityTypeName: "Logical name of the table in the list",
            SelectedEntityTypeCode: "Type code of the table in the list",
            PrimaryControl: "formContext",
            PrimaryControlId: "Nothing, only for old scripts",
            FirstPrimaryItemId: "ID of the record",
            PrimaryItemIds: "ID of the record as an array",
            PrimaryEntityTypeName: "Logical name of the table",
            PrimaryEntityTypeCode: "Type code of the table",
            CommandProperties: "Details about the clicked button",
            UserLcid: "Language code of the user",
            OrgLcid: "Language code of the environment",
            OrgName: "Unique name of the environment",
        },
    },
    iconPicker: {
        icon: "Icon",
        change: "Change",
        title: "Change icon",
        source: "Where from",
        sources: { webResources: "Web resources", microsoft: "From Microsoft" },
        find: "Find an icon",
        icons: "Icons",
        hints: { webResources: "Only web resources of the type SVG are listed.", microsoft: "The names are short, such as “Save” or “Delete”." },
        none: "No icon",
        noneHint: "The app then shows a puzzle piece.",
        noneHintModern: "The app then shows only the label.",
        upload: "Upload an SVG",
        uploading: "Creating …",
        uploadFailed: (file, button) => `${file} did not become the icon of “${button}”.`,
        understood: "Got it",
        uploadHint: (solution) => `Is created at once as a web resource in ${solution}.`,
    },
    conditionGroups: {
        display: { title: "Belongs here", term: "(Display Rule)", hint: "If it is not met, the button does not belong in this bar." },
        enable: {
            title: "Possible right now",
            term: "(Enable Rule)",
            hint: "If it is not met, the action is not possible at the moment. The button is missing then, too.",
        },
    },
    preview: {
        title: "Preview",
        bar: "Bar",
        hint: "Click a button to select it, or a menu to open it. Drag buttons to their place.",
        hintAtTop: "The app shows only the icon here, and the label as a tooltip. Your buttons stand to the right of Microsoft’s.",
        atTop: { appName: "Name of the app", buttons: { search: "Search", add: "New", filter: "Filter", settings: "Settings", help: "Help" } },
        recordState: "Record",
        records: { existing: "Existing", new: "New", inactive: "Inactive" },
        selected: "Selected records",
        selectedRows: (count) => (count === 0 ? "None" : count < 3 ? String(count) : "3+"),
        realRecord: "Real record",
        seenBy: (name) => `Rights of: ${name ?? "me"}`,
        seenByHint: "Shows the bar with the privileges of this user",
        findUser: "Find a user",
        me: "Me",
        rightsFailed: "The privileges of the user did not load. The preview takes them as given.",
        recordHint: "Shows the bar for a real record of this table and its values",
        record: (name) => `Record: ${name}`,
        withoutRecord: "Without a real record",
        findRecord: "Find a record",
        more: (count, selected) => (selected === null ? `${count} more` : `${count} more, also “${selected}”`),
        less: "Show less",
        notVisible: "Not visible:",
        nothingHidden: "none of your buttons",
        menu: (label) => `Menu “${label}”`,
        noOptions: "No options available",
        hiddenOthers: (count) => (count === 1 ? "and 1 other" : `and ${count} others`),
        showHidden: "Show hidden",
        hintHidden: "Dashed: not visible in this situation. Point at a button to see why.",
    },
    details: {
        title: "Details",
        close: "Close details",
        otherButton: "From Microsoft or another solution",
        modernButton: "Modern button",
        shownIn: "Shown in",
        inEveryApp: "Every app",
        inOneApp: (app) => `Only ${app}`,
        shownInHint: "You can only choose this until the button is first published.",
        notOnRelatedTab: "Modern buttons for subgrids do not show in the lists on the “Related” tab. Classic ones do.",
        everyApp: "A modern button. Every app shows it.",
        onlyInApp: (app) => `A modern button. Only the app “${app}” shows it.`,
        modernHint: "It belongs to an installed solution or to all tables, so it cannot be changed here.",
        formula: "Power Fx formula",
        formulaHint: "from the command designer",
        isOffHint: "Somebody has switched this button off, so no app shows it.",
        switchOn: "Switch on",
        hiddenForAll: "Hidden for everybody in this ribbon.",
        hide: "Hide for everybody",
        later: "It can only change again once it is back after publishing.",
        cannotMove: "This button can neither be edited nor moved, because the app does not tell everything about it.",
        elsewhere: (place) => `This button belongs to “${place}” and can neither change nor be hidden here.`,
        original:
            "This is Microsoft’s original. Your first change makes it your own version. Changes Microsoft makes to it later no longer arrive then. You can always go back to the original.",
        bound: (place) => `This entry belongs to “${place}”. It can neither move nor be hidden here.`,
        waits: "Only comes back once its menu is the original again.",
        ownVersion: "Your own version of a button of Microsoft. Changes Microsoft makes to it later do not arrive here.",
        restore: "Back to the original",
        backToMenu: "Back into its menu",
        keepsChanges: "What you have changed at it stays. The original comes back once you bring its menu back to the original.",
        showAgain: "Show again",
        hideThis: (label) => `Hide “${label}” for everybody`,
        showThisAgain: (label) => `Show “${label}” again`,
        conditionOf: (button) => `Condition of ${button}`,
        assume: "Assume in the preview",
        yes: "Met",
        no: "Not met",
        assumeHint: "The tool cannot know this. It depends on the user, the record or a script.",
        may: (name) => (name === null ? "You have this privilege." : `${name} has this privilege.`),
        mayNot: (name) => (name === null ? "You do not have this privilege." : `${name} does not have this privilege.`),
        recordHint: "The app only knows a value whose column is on the form or in the view.",
        columnNowhere: {
            form: (column) => `“${column}” is on no form of this table, so the app never knows its value here.`,
            view: (column) => `“${column}” is in no view of this table, so the app never knows its value here.`,
        },
        columnMissing: {
            form: (column, names) => `“${column}” is not on these forms, so the app does not know its value there: ${names}`,
            view: (column, names) => `“${column}” is not in these views, so the app does not know its value there: ${names}`,
        },
        unexplainedHint: "What this rule asks for is not in the data the tool has at the moment.",
        removeCondition: "Remove condition",
        sharedWith: (buttons) => `Also used by ${buttons}.`,
        id: "Id",
        sequence: "Sequence",
        forExperts: "You can change this condition once you show “or” and “not”.",
        technicalNamesHint: "You can show technical names in the settings.",
        command: "Command",
        library: "Library",
        functionName: "Function",
        address: "URL",
        notInBarHint:
            "The button is saved in Dataverse, but the app does not have it. It may be hidden, its command may be missing, or the app has not picked up the change.",
        hiddenBecause: (reason) => `Not visible: ${reason}`,
        hiddenBecauseUnmet: (condition) => `Not visible because this condition is not met: ${condition}`,
        ignoresSelectionHint:
            "As soon as a row is selected, the app hides every button without a rule about the selection. A rule “any number of rows” keeps it visible.",
        visibleNow: "Visible in this situation",
        probablyVisibleNow: "Probably visible in this situation. The tool assumes what it cannot know.",
        allConditions: "Conditions",
        texts: { LabelText: "Label", ToolTipTitle: "Tooltip title", ToolTipDescription: "Tooltip description" },
        language: "Language",
        noText: (language, instead) =>
            `The text is missing here. Whoever uses ${language} ${instead ? `reads “${instead}” in the app` : "may only see a technical name in the app"}.`,
        onlyOwnLanguage:
            "This changes the text in your language, the others keep theirs. Only a brand-new tooltip shows in every language, and one that you empty goes away in all of them.",
        oneLanguage: "This environment has only one language installed.",
        alwaysEveryLanguage: "Shows in every language, also after a change.",
        everyLanguage: "Shows in every language right now.",
        stillMicrosofts: "Still the text of Microsoft.",
        stillSays: (texts) => `In other languages it still says: ${texts.map(({ language, text }) => `${language} “${text}”`).join(", ")}.`,
        sameTooltip: "The tooltip says the same and changes along with it.",
        languageHint: "The list and the preview show the language you use the app in. A tooltip that you empty goes away in every language.",
        moreLanguages: (languages) => `This environment also has: ${languages}.`,
        inLanguage: (field, language) => `${field} (${language})`,
        place: "Position in the bar",
        placeAfter: (before) => `After “${before}”`,
        placeFirst: "At the start",
        firstAtTop: "After “Help”",
        toTheLeft: "To the left",
        toTheRight: "To the right",
        delete: "Delete button",
        menu: "Menu",
        entryOf: (menu) => `Entry in the menu “${menu}”`,
        placeInMenu: "Position in the menu",
        placeOf: (position, count) => `${position} of ${count}`,
        up: "Up",
        down: "Down",
        toBar: "Make it a button of the bar",
        deleteMenu: "Delete menu with its entries",
        deleteEntry: "Delete entry",
        done: "Done",
        replacesHint: "Stands in the place of another button. When you delete it, the other one comes back; the preview cannot show that one.",
    },
    reasons: {
        unmet: (condition) => `not met: ${condition}`,
        ignoresSelection: "no rule about the selection",
        menu: (label) => `the menu “${label}” is not visible`,
        emptyMenu: "no entries in it",
        hiddenForAll: "hidden for everybody",
    },
    drafts: {
        title: "Draft",
        restored: (when) => `This goes on with your draft from ${when}. It has not been published yet.`,
        isBehind: "Somebody has published something since that does not fit. When you publish, you decide what counts.",
        goOnWithout: "Go on without the draft",
        noEnvironment: "It does not know which environment it is connected with. Open it anew to change that.",
        notKept: "The tool cannot keep your latest changes right now. If you close the window now, they are gone.",
    },
    proposal: {
        title: "Proposal of your AI",
        buildsOn: "Builds on",
        environment: "The ribbon in the environment",
        draft: (changes) => (changes === 1 ? "Your open change" : `Your ${changes} open changes`),
        outdates: "If one of them changes, the proposal is no longer valid and the AI has to read again.",
        safety: "The AI cannot publish anything.",
        failed: "This proposal cannot be shown.",
        now: "Now",
        then: "Then",
        noBar: "The app does not tell its bar right now, so there is no preview. The changes can be accepted anyway.",
        gaps: "“Then” does not show everything that comes back. How the rest looks only the app knows.",
        marks: { new: "New", changed: "Changed" },
        pick: "Choose",
        blocked: "Needs a change you have deselected.",
        idle: "Changes nothing without the change you have deselected.",
        accept: (count) => (count === 1 ? "Accept 1 change" : `Accept ${count} changes`),
        acceptHint: "They go into your draft. Nothing is published yet.",
        taking: "Accepting …",
        compare: "Compare as XML",
        discard: "Discard",
        later: "Decide later",
    },
    findings: {
        count: (count) => (count === 1 ? "1 problem" : `${count} problems`),
        checking: "Checking …",
        failed: "The tool could not check whether these buttons are in order.",
        missing: {
            command: (id) => `There is no command “${id}”.`,
            enableRule: (id) => `There is no enable rule “${id}”.`,
            displayRule: (id) => `There is no display rule “${id}”.`,
            label: (id) => `There is no text “${id}”.`,
            template: (id) => `There is no group template “${id}”.`,
            place: (id) => `There is no location or button “${id}”.`,
            webResource: (id) => `There is no web resource “${id}”.`,
            file: (id) => `The app does not run “${id}”. It only takes web resources, with “$webresource:” in front of the name.`,
            function: (id) => `No script of this ribbon has the function “${id}”.`,
        },
        duplicate: (id) => `The id “${id}” is used twice.`,
        tooEarly: (place, sequence) => `The location “${place}” is only there from sequence ${sequence} on. This action needs at least the same.`,
        neededByTables: "Buttons of a table still use it, so it must stay.",
        unknownElement: (element, parent) => `<${element}> is not allowed inside <${parent}>.`,
        arrangement: (element) => `Something is missing inside <${element}>, or in the wrong order.`,
        unknownAttribute: (element, attribute) => `<${element}> has no attribute “${attribute}”.`,
        missingAttribute: (element, attribute) => `<${element}> needs the attribute “${attribute}”.`,
        badValue: (element, attribute, value) => `“${value}” is not allowed for “${attribute}” of <${element}>.`,
        strayText: (element) => `There is text inside <${element}> where none belongs.`,
    },
    changes: {
        count: (count) => (count === 1 ? "1 change" : `${count} changes`),
        none: "There is nothing to publish. The draft is the same as the ribbon in the environment.",
        inDoubt:
            "The draft has no changes. But the last publish was not confirmed, and what it sent may be live. Publish once more to bring this state back for sure.",
        added: "New",
        addedInEveryApp: "New, in every app",
        inEveryApp: "Now shows in every app",
        onlyInApp: (app) => `Now only shows in ${app}`,
        deleted: "Deleted",
        changed: "Changed",
        moved: "Another position",
        version: "Your own version instead of Microsoft’s original",
        command: "Its own conditions and its own click",
        icon: "Another icon",
        originalIcon: "The original icon again",
        entryOrder: "Entries in another order",
        hidden: "Hidden for everybody",
        original: "Microsoft’s original again",
        shownAgain: "Shown again",
        text: (field, before, after) => (after ? `${field}: ${before ? `“${before}” is now ` : ""}“${after}”` : `${field} “${before}” removed`),
        conditionAdded: (condition) => `New condition: ${condition}`,
        conditionRemoved: (condition) => `Condition removed: ${condition}`,
        conditionChanged: (condition) => `Condition changed: ${condition}`,
        calls: (call) => `A click calls ${call}`,
        onlyInXml: "Only to be seen in the XML",
        discard: "Discard everything",
        takeBack: "Take back",
        takeBackOf: (title) => `Take back: ${title}`,
        takesAlong: (titles) => `This also takes back all changes to ${titles.map((title) => `“${title}”`).join(", ")}, because they belong together.`,
        takeAllBack: "Take all back",
        keep: "Keep",
        pushedAside: (count) =>
            count === 1
                ? "One more button only gets a new number to make room. It stays where it is."
                : `${count} more buttons only get a new number to make room. They stay where they are.`,
        view: "View",
        extent: "Extent",
        onlyChanges: "Only changes",
        fullXml: "Full XML",
        hiddenLines: (count) => (count === 1 ? "1 unchanged line hidden" : `${count} unchanged lines hidden`),
        modern: "Modern buttons (not in the RibbonDiffXml)",
        sideBySide: "Side by side",
        inline: "Inline",
        inEnvironment: "In the environment",
        draft: "Your draft",
    },
    history: {
        open: "History",
        of: (table) => `History of ${table}`,
        ofWholeApp: "History of the global command bar",
        back: "Back to the buttons",
        none: "There are no earlier states yet. The tool keeps the first one before it publishes something for the first time.",
        failed: "The history cannot be read.",
        original: "Original before the first change",
        neverDeleted: "is never deleted",
        found: "Changed elsewhere",
        now: "What the environment holds now",
        notKept: "Not in the history",
        changed: (first, others) => (others ? `${first} and ${others} more ${others === 1 ? "change" : "changes"}` : first),
        unknown: "Changes unknown",
        same: "No changes",
        unpublished: (changes) => `${changes}, not published yet`,
        unconfirmed: "not confirmed in the app",
        onlySent: "sent, but not confirmed",
        unreadable: "cannot be read",
        lacksModern: "cannot be brought back, because it does not say which modern buttons there were",
        inEnvironment: "in the environment",
        state: (number) => `State ${number}`,
        when: (time) => new Date(time).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" }),
        export: "Export XML",
        notExported: "The file could not be saved.",
        bar: (place) => `The bar with this state: ${place}`,
        appBehind: "The app has not confirmed the current state yet, so old buttons may still show in this bar, and new ones may be missing.",
        effects: "What changes when you go back",
        returns: "Comes back",
        goes: "Goes",
        changes: "Changes",
        dropped: "Dropped",
        openChanges: (count) => (count === 1 ? "Your open change" : `Your ${count} open changes`),
        undoHint: "“Undo” brings them back until you or somebody else publishes.",
        rest: "Everything else stays as it is.",
        asXml: "Compare as XML",
        sameWay: "Going back is a publish like any other, with the same checks. If the old state has errors, you see what to fix first.",
        currentHint: "The environment holds this state right now.",
        unconfirmedHint: "The environment holds this state, but nobody has seen it in the app yet. Publishing it again renews the bar.",
        busy: "Look at the result of the last publish first.",
        repeat: "Publish again",
        openAsDraft: "Load as draft",
        goBack: "Compare and go back",
    },
    publish: {
        open: "Publish",
        review: "Review and publish",
        running: "Publishing …",
        seeResult: "See the result",
        checked: "Checked",
        checks: { schema: "The XML follows the schema", references: "Everything it points to exists", ids: "No id is used twice" },
        problems: "This cannot be published",
        unfinished: (button, what) => `“${button}”: ${what}`,
        safety: "The current state is backed up first",
        safetyHint:
            "Takes 30 to 60 seconds, for modern buttons only a few. If somebody else has changed the buttons since you loaded them, nothing is sent. Other open changes to the table, for example to forms, get published as well.",
        back: "Back to the draft",
        noEnvironment: "The tool does not know which environment it is connected with, so it cannot publish.",
        send: (environment) => `Publish to ${environment}`,
        title: (environment) => `Publishing to ${environment}`,
        seconds: (milliseconds) => `${(milliseconds / 1000).toLocaleString("en", { maximumFractionDigits: milliseconds < 10_000 ? 1 : 0 })} s`,
        since: (time) => `${time} so far. It takes 30 to 60 s in total, for modern buttons only a few.`,
        steps: {
            check: { running: "Checking", done: "Checked and read back", hint: "The import file holds exactly your draft" },
            backup: { running: "Keeping the current state", done: "Current state kept", hint: "Nobody has published anything since you loaded it" },
            commands: { running: "Sending the modern buttons", done: "Modern buttons sent", hint: "All of them or none" },
            import: { running: "Importing", done: "Imported", hint: "Only this ribbon" },
            publish: { running: "Publishing the table", done: "Table published", hint: "With all of its open changes" },
            refresh: { running: "Renewing the bar of the app", done: "Bar of the app renewed", hint: "The app would go on showing the old bar otherwise" },
            prove: { running: "Looking everything up", done: "Looked up", hint: "In the environment and in the app" },
        },
        ofWholeApp: {
            safetyHint:
                "Takes 30 to 90 seconds. If somebody else has changed the buttons since you loaded them, nothing is sent. Your buttons then show in every app. The solution takes along everything somebody has given to the global command bar or to all tables.",
            publish: { running: "Publishing the global command bar", done: "Global command bar published", hint: "For every app" },
        },
        background: "Keep working",
        places: { environment: "Environment", solution: "Solution", app: "App" },
        verdicts: {
            proven: { title: (time) => `Published, after ${time}`, hint: "Every change was found in the environment and in the app." },
            notVisible: {
                title: () => "Published, but the app does not show everything",
                hint: "Nothing is missing. For a part of your changes, the data of the app does not tell whether they have arrived.",
            },
            ownLanguage: {
                title: () => "Published, and seen in the app in your language",
                hint: "Every change is in the environment, also the texts in other languages. But the app only shows your language to the tool.",
            },
            notAllInSolution: {
                title: () => "Published, but the solution does not hold everything",
                hint: "The environment has your state. Try again: that adds the missing parts to the solution.",
            },
            missing: {
                title: () => "Published, but not confirmed in the app",
                hint: "The environment has your state. The bar of the app does not show it yet. Try again: that renews the bar once more.",
            },
            notInEnvironment: {
                title: () => "The environment has another state than your draft",
                hint: "Somebody else may have published at the same time. Try again to see what is different.",
            },
            notRead: {
                title: () => "Sent, but not confirmed",
                hint: "Not everything could be looked up. Try again to be sure.",
            },
        },
        inEnvironment: "The published state is the same as your draft.",
        notInEnvironment: "These parts are not as in your draft:",
        inSolution: (table, solution) => `${table} is part of ${solution}.`,
        partsNotInSolution: "These parts are not in the solution:",
        inApp: "The bar holds all of your changes.",
        notInApp: "The bar does not have these parts, or still has the old ones:",
        notVisible: "Its data does not tell anything about:",
        onlyOwnLanguage: "The bar shows your changes in your language. Only users with another language see these texts, so the tool does not:",
        isRepeat: "The app shows this state. Nobody knows whether it has shown another one before.",
        notRead: "Could not be looked up:",
        failed: {
            title: "Publishing did not work",
            before: "Nothing has changed in the environment. Your draft is still here.",
            after: "The publish broke off on its way. Your draft is still here. Try again to bring it to an end.",
            stored: "The environment already holds your draft, but the app may still show the old bar. Try again to bring it to an end.",
        },
        blocked: { title: "Nothing was sent: the draft has errors", hint: "This ribbon would be broken." },
        notInSolution: {
            title: "Nothing was sent: the table is not in the solution",
            hint: (table, solution) => `${table} is no longer part of ${solution}. Add it again to go on.`,
            add: "Add and publish",
        },
        otherEnvironment: {
            title: "Nothing was sent: the connection does not fit",
            hint: "The tool does not find the environment this window was opened for. It may be connected with another one by now. Connect it again and try once more, or open the tool anew.",
        },
        conflict: {
            title: "Nothing was sent: somebody else has published",
            hint: "Somebody has changed these buttons since you loaded them. This is what is different:",
            overlap: "You both have changed the same part, so your changes do not fit on top of the new state.",
            arrived: (names) => `Of your own changes, these are live already: ${names.join(", ")}.`,
            before: "When you loaded it",
            after: "In the environment now",
            keep: "Put my changes on top",
            drop: "Discard my changes",
        },
        othersHint: "Other users may still see the old bar until their app gets the new one.",
        retry: "Try again",
        goBack: "Take this publish back",
        goOn: "Keep working",
    },
    trial: {
        open: "Try it out",
        title: "Trial run",
        start: "Try it in the real app",
        starting: "Opening …",
        hint: "The app opens in your browser. You click the button there and see what it does. Nothing is saved.",
        withoutDraft: "You try what is published, without the changes in your draft.",
        ownRights: (user) => `You try it with your own privileges, not with those of ${user}.`,
        publishFirst: "The app does not have this button yet. Publish it first, then you can try it here.",
        notInItsApp: (app) => `Only the app “${app}” shows this button, and the table is not part of it.`,
        notInThisApp: (app) => `“${app}” does not show this button at the moment. Choose another app at the top.`,
        everyAppHasOwn: "Every app has its own version of this button. Choose an app at the top to look at the one it shows.",
        onlyDev: "You can only do this in a development environment, because it needs a helper page there.",
        pageTitle: (environment) => `Add a helper page to ${environment}?`,
        page: "The app runs inside this page. It blocks everything that would save something, and shows you step by step what the button does.",
        pageHint:
            "This takes about 10 seconds and is needed only once. The page comes with a solution of its own (cmdkit_open), which you can delete at any time.",
        install: (environment) => `Add it to ${environment} and start`,
        installing: "Adding it …",
    },
    designer: {
        title: "Power Fx formula",
        hint: {
            click: "You write formulas in Microsoft’s command designer, which opens in your browser. Select this button there first, then write the formula for the click at the top, under OnSelect.",
            visibility:
                "You write formulas in Microsoft’s command designer, which opens in your browser. Select this button there first and set its “Visibility” on the right to a formula. Then write the formula at the top, under Visible.",
        },
        publishFirst: "Publish first. The command designer does not know your draft, and what you change there would no longer fit it.",
        open: "Open the command designer",
        opening: "Opening …",
        reloadHint: "Published over there? Then load the bar again to see it here.",
        reload: "Load the bar again",
        notInApp: (table) => `No app contains ${table}. The command designer works for a table of an app, so it may refuse to open.`,
    },
    openApp: {
        open: "See it in the app",
        openIn: (app) => `See it in “${app}”`,
        otherApp: "See it in another app",
        opening: "Opening …",
        where: (table) => `The app opens with the list of ${table}. To see the bar of the form, open a record there.`,
        whereAtTop: "You find your buttons at the top right, on every page of the app.",
        failed: "That did not work.",
        noApp: "There is no app in this environment.",
        noOtherApp: (table) => `No other app contains ${table}.`,
        which: "Which app?",
        notInApp: (table) => `No app holds ${table}. You can still look at its bar in any of them.`,
        oldBar: "If your browser still shows the old bar, clear the site data there: F12, Application, Storage.",
        oldBarTitle: "Does the app still show the old bar?",
    },
    iconMissing: "The icon could not be loaded",
    iconUnknown: "The original icon. It shows again once this is published.",
    load: {
        loading: "Loading …",
        refreshing: "Updating …",
        problems: {
            timeLimit: "No answer within 30 seconds.",
            unreadable: "A part of this ribbon cannot be read. The tool shows none of it, so that nothing goes missing unnoticed.",
            draftUnread: "Your draft cannot be read right now. If you go on without it, your next change replaces it.",
            outdatedPlan: "The ribbon or your draft has changed since this was proposed. Ask your AI to read again and to make a new proposal.",
            failingPlan: "A part of the proposal does not work right now. Try again, or ask your AI for a new one.",
            incomplete: "The answer of Dataverse is incomplete.",
            otherEnvironment: "The tool is no longer connected with the environment this window was opened for. Connect it again, or open the tool anew.",
            noSvg: "This is no SVG the app can draw.",
            nameTaken: "Another web resource already has this name. Rename your file. Taken is:",
            notInSolution: "The web resource exists now, but is not in the solution yet. Upload the same file again.",
            busy: "Dataverse is installing or removing another solution and takes no second one meanwhile. Try again in a minute.",
            noTransactions:
                "This version of the ToolBox cannot send all changes as one, which modern buttons need. Nothing was sent. Publish in the desktop app of the Power Platform ToolBox.",
            noBar: "The app has no bar for this location.",
        },
        retry: "Try again",
    },
    checks: {
        not: (text) => `Not: ${text}`,
        and: " and ",
        or: " or ",
        always: "Always met",
        never: "Never met",
        assumed: (met) => (met ? "Assumed: yes" : "Assumed: no"),
        inRecord: (values) => `In the record: ${values}`,
        nowhere: { form: "on no form", view: "in no view" },
        column: (name) => name,
        formStates: { Create: "Record is new", Existing: "Record is saved and editable", ReadOnly: "Record is read-only", Disabled: "Record is inactive" },
        saved: "Record is saved",
        formState: "Form state",
        selection: (minimum, maximum) => {
            if (maximum === 0) return "No row selected";
            if (minimum === maximum) return minimum === 1 ? "Exactly 1 row selected" : `Exactly ${minimum} rows selected`;
            if (maximum === null) return minimum === 0 ? "Any number of rows selected" : `At least ${minimum} ${minimum === 1 ? "row" : "rows"} selected`;
            return `${minimum} to ${maximum} rows selected`;
        },
        selectionKind: "Selection",
        value: (column, value) => (value ? `${column} is “${value}”` : `${column} is empty`),
        notValue: (column, value) => (value ? `${column} is not “${value}”` : `${column} is not empty`),
        valueKind: "Column value",
        script: "JavaScript",
        privileges: {
            Create: "create",
            Read: "read",
            Write: "edit",
            Delete: "delete",
            Assign: "assign",
            Share: "share",
            Append: "append",
            AppendTo: "append to",
            ActivateBusinessProcessFlow: "activate business process flows",
            AllowQuickCampaign: "create quick campaigns",
            ApproveRejectEmailAddress: "approve email addresses",
            AssignRole: "assign security roles",
            BulkDelete: "delete in bulk",
            BulkEdit: "edit several records at once",
            CreateActivity: "create activities",
            CreateConnection: "create connections",
            DeleteRecordChangeHistory: "delete the audit history of a record",
            DisableUser: "enable and disable users",
            DocumentGeneration: "create documents from templates",
            ExportToExcel: "export to Excel",
            Flow: "run flows",
            GoOffline: "go offline",
            MailMerge: "use mail merge",
            Merge: "merge records",
            Print: "print",
            PromoteToAdmin: "make users administrators",
            PublishArticle: "publish articles",
            PublishKnowledgeArticle: "publish knowledge articles",
            PublishRSReport: "publish reports",
            ReadAsyncOperation: "read system jobs",
            ReparentTeam: "move teams to another business unit",
            ReparentUser: "move users to another business unit",
            RollupGoal: "recalculate goals",
            SearchAvailability: "search for available times",
            SyncToOutlook: "synchronize with Outlook",
            WebMailMerge: "use mail merge on the web",
            WorkflowExecution: "run workflows",
            WriteCustomization: "change customizations",
            WriteKnowledgeArticle: "edit knowledge articles",
        },
        recordPrivileges: {
            Create: "create the record",
            Read: "read the record",
            Write: "edit the record",
            Delete: "delete the record",
            Assign: "assign the record",
            Share: "share the record",
            Append: "append the record",
            AppendTo: "append to the record",
        },
        privilege: (action, depth) => (depth === undefined ? `User may ${action}` : `User may ${action} (${depth})`),
        otherPrivilege: (name) => `User has the privilege “${name}”`,
        depths: { Local: "in the business unit", Deep: "in the business unit and those below", Global: "in the whole organization" },
        privilegeKind: (table) => `Privilege on ${table ?? "the table"}`,
        recordPrivilegeKind: "Privilege on the record",
        otherPrivilegeKind: "Privilege",
        tableProperties: {
            WorksWithQueue: "Table works with queues",
            HasStateCode: "Table has a status",
            GridFiltersEnabled: "Table has filters in its lists",
            IsConnectionsEnabled: "Table allows connections",
            IsActivity: "Table is an activity",
            HasActivities: "Table has activities",
            HasNotes: "Table has notes",
            DuplicateDetectionEnabled: "Table detects duplicates",
            MailMergeEnabled: "Table allows mail merge",
            IsBusinessProcessEnabled: "Table allows business process flows",
            IsBPFEntity: "Table belongs to a business process flow",
        },
        tableName: (name) => `Table is ${name}`,
        tableKind: "Table",
        relationships: { NoRelationship: "List without a relationship", OneToMany: "List of a 1:N relationship", ManyToMany: "List of an N:N relationship" },
        app: {
            modernApp: "Runs in the modern app",
            oldClient: "Runs in the old web client",
            browser: "Runs in the browser",
            outlook: "Runs in Outlook",
            online: "Is online",
            offline: "Is offline",
            phone: "Runs on a phone",
            notTablet: "Does not run on a tablet",
            quickAction: "Is a quick action in a row",
            oldPage: "Is a page of the old web client",
        },
        appKind: "App",
        feature: (name, on) => `Feature flag “${name}” is ${on ? "on" : "off"}`,
        anyOf: "One is enough",
        other: "Rule",
        otherRules: {
            Entity: "Depends on the table and the kind of page",
            EntityProperty: "Depends on a property of the table",
            FormEntityContext: "Depends on the table of the form",
            OrganizationSetting: "Depends on a setting of the environment",
            ReferencingAttributeRequired: "Depends on whether the lookup is required",
            RelationshipType: "Depends on the type of the relationship",
            Sku: "Depends on the edition of Dynamics 365",
        },
        otherRule: (type) => `Rule of the type “${type}”`,
        unexplained: "Not known here",
        formula: "Its Power Fx formula says yes",
    },
    aiGuide: {
        open: "Use with AI",
        close: "Close",
        intro: "Your AI can call these actions. It knows the tool as",
        effects: { reads: "Only reads", confirm: "You decide" },
        actions: {
            read: {
                short: "Explains the custom buttons of a table",
                text: "Texts, conditions and what a click does, together with your draft. It only names all others.",
                ask: ["When does the button Approve show on the account form, and what does a click on it do?"],
            },
            check: {
                short: "Tries out a change",
                text: "Works out on a copy what the change would lead to, and names every mistake.",
                ask: ["What would change if I hide Delete on the account form? Only check it."],
            },
            propose: {
                short: "Proposes changes",
                text: "New buttons and menus, texts, icons, conditions, click actions, order, hiding and deleting. You choose in this window what goes into your draft, and only you publish.",
                ask: [
                    'Add a button "Request approval" to the account form that only shows for saved records.',
                    "Add German texts to all buttons we have added to the opportunity form.",
                ],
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
            "The provider of your AI gets what the AI reads: your buttons and your draft, and names of solutions, tables, columns, scripts and apps. PPTB also tells it the names and addresses of your connections.",
    },
};
