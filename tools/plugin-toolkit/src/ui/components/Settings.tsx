/** What the user chooses once for the window. A choice applies at once, and the owner of the state keeps it. */
import { useEffect, useRef, useState } from "react";
import { CATALOGS, isLocale, useMessages, type Locale } from "../i18n";
import { Icon } from "./Icon";

export interface Choices {
    locale: Locale;
    onLocale: (locale: Locale) => void;
    isDark: boolean;
    onDark: (isDark: boolean) => void;
}

export function Settings(choices: Choices) {
    const { settings: m } = useMessages();
    const [isOpen, setOpen] = useState(false);
    return (
        <>
            <button type="button" className="tile quiet" onClick={() => setOpen(true)}>
                <Icon name="gear" size={18} />
                {m.open}
            </button>
            {isOpen && <SettingsDialog {...choices} onClose={() => setOpen(false)} />}
        </>
    );
}

function SettingsDialog({ locale, onLocale, isDark, onDark, onClose }: Choices & { onClose: () => void }) {
    const { settings: m, language } = useMessages();
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        if (!dialog.current?.open) dialog.current?.showModal();
    }, []);
    return (
        <dialog ref={dialog} className="dialog" aria-labelledby="settings-title" onClose={onClose}>
            <div className="settings">
                <h1 id="settings-title">{m.open}</h1>
                <fieldset>
                    <legend>{language}</legend>
                    {Object.keys(CATALOGS)
                        .filter(isLocale)
                        .map((code) => (
                            <label key={code} lang={code}>
                                <input type="radio" name="language" checked={locale === code} onChange={() => onLocale(code)} />
                                {CATALOGS[code].name}
                            </label>
                        ))}
                </fieldset>
                <label>
                    <input type="checkbox" role="switch" className="switch" checked={isDark} onChange={({ target }) => onDark(target.checked)} />
                    {m.darkMode}
                </label>
                <button type="button" className="button primary" onClick={() => dialog.current?.close()}>
                    {m.close}
                </button>
            </div>
        </dialog>
    );
}
