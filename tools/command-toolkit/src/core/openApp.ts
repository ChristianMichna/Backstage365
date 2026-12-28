/**
 * The way from the tool to the real app. For a trial run the tool can bring a small page into the environment (src/helper), which lets the user
 * try a button in the real app without saving anything.
 */
import page from "virtual:helper-page";
import type { App } from "./apps";
import type { DataverseActions, DataverseClient } from "./ports";
import { importSolution, OWN_SOLUTIONS, packageFile } from "./solutionPackage";
import { contextOf, type BarLocation } from "./ribbon/location";
import { isWholeApp } from "./ribbon/wholeApp";
import type { Table } from "./solutions";
import { collectionUrl, getRows, getWith, textLiteral } from "./webApi";

/** The apps that show a button, and the one the user works on, if any. They want to see that one. */
export interface ShownIn {
    /** The only one, or null. */
    onlyInApp: App | null;
    /** Those that show a version of their own instead. */
    notInApps: App[];
    workedOn: App | null;
}

/** A button to try in the app, as it is published. */
export interface Trial extends ShownIn {
    /** What the app calls it on the page. */
    button: string;
    label: string;
    /** The bar it sits in. */
    place: BarLocation;
    /** Null for the list of the table. */
    record: string | null;
    /** The functions its conditions ask, and those its click runs. */
    rules: string[];
    actions: string[];
    /** The language the window speaks, so that the page speaks it too. */
    language: string;
}

/** What the user wants to open in the browser. */
export type Goal =
    /** The app the user works on, or any other one. */
    | { kind: "app"; workedOn: App | null; isOther?: boolean }
    | ({ kind: "trial" } & Trial)
    /** Microsoft's command designer, for a bar in one app. */
    | ({ kind: "designer"; place: BarLocation } & ShownIn);

/** To be raised with every change of the page. An environment with a newer one keeps it. */
const VERSION = 9;
const PAGE = "cmdkit_/open.html";
const PAGE_ID = "5f0b3c0e-6a0f-4c0d-9a52-3f3a5f6f7a10";

/** Whether the environment has the page for trial runs, in this version or a newer one. */
export async function hasPage(client: DataverseClient): Promise<boolean> {
    const installed = await getRows<{ version: string }>(
        client,
        collectionUrl("solutions", { select: ["version"], filter: `uniquename eq ${textLiteral(OWN_SOLUTIONS.page)}` }),
    );
    return installed.some(({ version }) => Number.parseInt(version) >= VERSION);
}

/** Brings the page into the environment, as a managed solution of its own. Whoever deletes that solution removes the page with it. */
export function installPage(actions: DataverseActions): Promise<unknown> {
    const path = `WebResources/cmdkit_open${PAGE_ID}.html`;
    return importSolution(
        actions,
        packageFile({
            name: OWN_SOLUTIONS.page,
            title: "Command Toolkit (tries buttons without saving)",
            version: VERSION,
            isManaged: true,
            component: `<RootComponent type="61" schemaName="${PAGE}" behavior="0" />`,
            content: `<WebResources>
<WebResource>
<WebResourceId>{${PAGE_ID}}</WebResourceId>
<Name>${PAGE}</Name>
<DisplayName>Command Toolkit</DisplayName>
<WebResourceType>1</WebResourceType>
<IntroducedVersion>1.0</IntroducedVersion>
<IsEnabledForMobileClient>0</IsEnabledForMobileClient>
<IsAvailableForMobileOffline>0</IsAvailableForMobileOffline>
<IsCustomizable>0</IsCustomizable>
<CanBeDeleted>1</CanBeDeleted>
<IsHidden>0</IsHidden>
<FileName>/${path}</FileName>
</WebResource>
</WebResources>`,
            files: { [path]: page },
        }),
    );
}

/** The address of the list of a table in an app, or of the app itself for the bar at the very top. */
export const appUrl = (environmentUrl: string, app: App, table: Pick<Table, "name">): string =>
    `${environmentUrl}/main.aspx?appid=${app.id}${isWholeApp(table.name) ? "" : `&pagetype=entitylist&etn=${table.name}`}`;

/** The solution every environment has for what somebody makes in Power Apps. The command designer wants one in its address. */
const DEFAULT_SOLUTION = "00000001-0000-0000-0001-00000000009b";

/**
 * The address of Microsoft's command designer for a bar of a table in an app. It is the only place that writes Power Fx formulas. Microsoft documents
 * no address for it. This is the one the browser shows there, so it can change.
 */
export async function designerUrl(client: DataverseClient, app: App, table: Pick<Table, "name">, place: BarLocation): Promise<string> {
    const url = "RetrieveCurrentOrganization(AccessType=@p)?@p=Microsoft.Dynamics.CRM.EndpointAccessType'Default'";
    const { Detail } = await getWith<{ Detail: { EnvironmentId: string } }>(client, url, "Detail");
    const parts = { e: Detail.EnvironmentId, s: DEFAULT_SOLUTION, n: table.name, a: app.id, l: contextOf(place) };
    return `https://make.powerapps.com/${Object.entries(parts).flat().join("/")}/command`;
}

/** The address at which the page runs the app for a trial. */
export function trialUrl(
    environmentUrl: string,
    app: App,
    table: Pick<Table, "name">,
    { button, label, place, record, rules, actions, language }: Trial,
): string {
    // The bar at the very top is on every page of the app.
    const list = { app: app.id, ...(!isWholeApp(table.name) && { table: table.name }), ...(record !== null && { record }) };
    const data = { ...list, button, label, place, rules: rules.join(","), actions: actions.join(","), language };
    // Dataverse lets a page have no parameter but this one.
    return `${environmentUrl}/WebResources/${PAGE}?data=${encodeURIComponent(new URLSearchParams(data).toString())}`;
}
