/** What has to be answered before the app opens: which one it shall be, and whether the environment gets the page for a trial run. */
import { useEffect, useRef } from "react";
import type { OpenAppState } from "../../app/openAppStore";
import { useMessages } from "../i18n";
import { Icon } from "./Icon";
import { LoadState } from "./LoadState";

export const OpenApp = ({ question, ...actions }: OpenAppState) => (question?.isAsked ? <Asking question={question} {...actions} /> : null);

function Asking({ question, look, install, open }: OpenAppState & { question: NonNullable<OpenAppState["question"]> }) {
    const { openApp: m, trial: t, designer, load } = useMessages();
    const section = useRef<HTMLElement>(null);
    const { table, environment, goal, apps, page, isOpening, failure } = question;
    const nowhere = () => {
        if (goal.kind === "app") return m.noApp;
        if (goal.kind === "otherApp") return m.noOtherApp(table.displayName);
        if (goal.onlyInApp) return t.notInItsApp(goal.onlyInApp.name);
        if (goal.workedOn) return t.notInThisApp(goal.workedOn.name);
        return goal.notInApps.length ? t.everyAppHasOwn : m.noApp;
    };
    const isInstalling = page === "installing";
    const isAboutPage = page === "missing" || isInstalling;
    // The button that led here is out of use now.
    useEffect(() => section.current?.focus(), [isAboutPage]);
    return (
        <section
            ref={section}
            tabIndex={-1}
            className="open-app"
            aria-label={{ app: m.open, otherApp: m.otherApp, trial: t.title, designer: designer.title }[goal.kind]}
        >
            <LoadState of={apps} onRetry={() => void look(table, environment, goal)} />
            {failure && (
                <p className="failure" role="alert">
                    {m.failed} <span>{failure.reason === "error" ? failure.message : load.problems[failure.reason]}</span>
                </p>
            )}
            {apps.status === "ready" && !apps.value.apps.length && <p>{nowhere()}</p>}
            {apps.status === "ready" && apps.value.apps.length > 0 && isAboutPage && (
                <>
                    <h2>{t.pageTitle(environment.name)}</h2>
                    <p>{t.page}</p>
                    <p className="hint">{t.pageHint}</p>
                    <div className="choices">
                        <button type="button" className="button primary" disabled={isInstalling} onClick={() => void install()}>
                            {isInstalling ? t.installing : t.install(environment.name)}
                        </button>
                    </div>
                </>
            )}
            {page === "impossible" && <p>{t.onlyDev}</p>}
            {apps.status === "ready" && apps.value.apps.length > 0 && page === "ready" && (
                <>
                    <h2>{m.which}</h2>
                    {!apps.value.isTableInApp && <p>{(goal.kind === "designer" ? designer : m).notInApp(table.displayName)}</p>}
                    <div className="choices">
                        {apps.value.apps.map((app) => (
                            <button key={app.id} type="button" className="button" disabled={isOpening} onClick={() => void open(app)}>
                                <Icon name="open" />
                                {app.name}
                            </button>
                        ))}
                    </div>
                </>
            )}
        </section>
    );
}
