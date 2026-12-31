import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "./ui/theme/studio.css";
import "./ui/theme/graphit.css";
import "./ui/app.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { demoWorld, inBothApps } from "./adapters/fake/fakeDataverseClient";
import { createFakeHost } from "./adapters/fake/fakeHost";
import { createFakeLocalStore } from "./adapters/fake/fakeLocalStore";
import {
    createPptbCopyText,
    createPptbDataverseActions,
    createPptbDataverseClient,
    createPptbLocalStore,
    createPptbLook,
    createPptbOpenPage,
    createPptbSaveFile,
    hasPptbHost,
    pptbEnvironment,
} from "./adapters/pptb/pptbHost";
import { startDark, startLanguage } from "./app/settingsStore";
import { App, type WindowHost } from "./ui/App";

const inPptb = hasPptbHost();

const root = document.getElementById("root");
if (!root) throw new Error("#root is missing in index.html");

const loadAddress = async () => (await pptbEnvironment(window.toolboxAPI.connections))?.url;

const createPptbHost = (): WindowHost => ({
    client: createPptbDataverseClient(window.dataverseAPI, loadAddress),
    actions: createPptbDataverseActions(window.dataverseAPI, loadAddress),
    localStore: createPptbLocalStore(window.toolboxAPI.settings),
    saveFile: createPptbSaveFile(window.toolboxAPI.fileSystem),
    copyText: createPptbCopyText(window.toolboxAPI.utils),
    openPage: createPptbOpenPage(window.toolboxAPI.utils),
    loadEnvironment: () => pptbEnvironment(window.toolboxAPI.connections),
});

if (import.meta.env.PROD && !inPptb) {
    root.textContent = "D365 Command Toolkit runs inside the Power Platform ToolBox.";
} else {
    // Outside PPTB (`npm run dev`) the window works on the demo environment. The build holds no demo data. A draft is still there after a reload.
    const host = inPptb || import.meta.env.PROD ? createPptbHost() : createFakeHost(inBothApps(demoWorld()), createFakeLocalStore(sessionStorage));
    const loadLook = inPptb ? createPptbLook(window.toolboxAPI.utils) : () => Promise.resolve("light" as const);
    void Promise.all([startLanguage(host.localStore), startDark(host.localStore, loadLook)]).then(([language, isDark]) =>
        createRoot(root).render(
            <StrictMode>
                <App host={host} language={language} isDark={isDark} />
            </StrictMode>,
        ),
    );
}
