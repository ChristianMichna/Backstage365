/** How much of the tool the user wants to see. */
import { useEffect, useState, type ReactNode } from "react";
import { FEATURES, isShown, type Feature, type SettingsState } from "../../app/settingsStore";
import { CATALOGS, useMessages } from "../i18n";

const GROUP_OF: Record<Feature, "daily" | "rare"> = {
    languages: "daily",
    combining: "daily",
    actions: "daily",
    trial: "daily",
    technicalNames: "daily",
    classicButtons: "rare",
    noAnswer: "rare",
};
const featuresIn = (group: "daily" | "rare") => FEATURES.filter((feature) => GROUP_OF[feature] === group);

interface Props {
    settings: SettingsState;
    onDone: () => void;
    /** Stands below the features. */
    children: ReactNode;
}

export function SettingsView({ settings, onDone, children }: Props) {
    const { settings: m, locale } = useMessages();
    const { features } = settings;
    const [isDark, setDark] = useState(document.documentElement.dataset.theme === "graphit");
    useEffect(() => {
        document.documentElement.dataset.theme = isDark ? "graphit" : "studio";
    }, [isDark]);
    const modes = [
        { ...m.simple, isOn: !features.length, choose: () => settings.show([]) },
        { ...m.expert, isOn: features === "all", choose: () => settings.show("all") },
    ];
    return (
        <main className="panel settings">
            <div className="settings-head">
                <div>
                    <h1>{m.title}</h1>
                    <p className="hint">{m.hint}</p>
                </div>
                <div className="window-choices">
                    <button type="button" role="switch" aria-checked={isDark} onClick={() => setDark(!isDark)}>
                        <span className="switch" />
                        {locale === "de" ? "Dunkelmodus" : "Dark mode"}
                    </button>
                    <div className="segments" role="group" aria-label={m.language}>
                        {Object.values(CATALOGS).map(({ locale: code, settings: { ownName } }) => (
                            <button key={code} type="button" lang={code} aria-pressed={code === locale} onClick={() => settings.speak(code)}>
                                {ownName}
                            </button>
                        ))}
                    </div>
                </div>
            </div>
            {settings.failure !== null && (
                <p className="failure" role="alert">
                    {m.notKept} {settings.failure}
                </p>
            )}
            <div className="modes">
                {modes.map(({ name, hint, isOn, choose }) => (
                    <button key={name} type="button" className="mode" aria-pressed={isOn} onClick={choose}>
                        <strong>
                            {name} {isOn && <span className="pill">{m.active}</span>}
                        </strong>
                        <span className="hint">{hint}</span>
                    </button>
                ))}
            </div>
            <div className="feature-groups">
                {(["daily", "rare"] as const).map((group) => (
                    <section key={group}>
                        <h2>{m.groups[group]}</h2>
                        {featuresIn(group).map((feature) => {
                            const { name, hint, term } = m.features[feature];
                            return (
                                <button
                                    key={feature}
                                    type="button"
                                    role="switch"
                                    className="feature"
                                    aria-checked={isShown(settings, feature)}
                                    aria-label={name}
                                    onClick={() => settings.toggle(feature)}
                                >
                                    <span className="row-text wrap">
                                        <strong>{name}</strong>
                                        <span className="secondary">{hint}</span>
                                    </span>
                                    <span className="technical">{term}</span>
                                    <span className="switch" />
                                </button>
                            );
                        })}
                    </section>
                ))}
            </div>
            {children}
            <button type="button" className="button primary" onClick={onDone}>
                {m.done}
            </button>
        </main>
    );
}
