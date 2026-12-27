import { useMessages } from "../i18n/useMessages";

/** The ways to a plan that do not start with a table. */
export interface PlanStarters {
    /** Opens the dialog that makes a plan from a record of the environment. */
    derive: () => void;
    importFile: () => void;
}

interface EmptyPlanProps {
    starters: PlanStarters;
    /** Shows the saved collections; undefined while there are none. */
    onOpenLibrary?: () => void;
    /** Shows the table list; undefined while it is in sight. */
    onOpenTables?: () => void;
}

/** What the empty canvas says: the three steps to test data, and the other ways to start. It goes away with the first card. */
export function EmptyPlan({ starters, onOpenLibrary, onOpenTables }: EmptyPlanProps) {
    const m = useMessages();
    const t = m.canvas.empty;
    return (
        <section className="stage-empty nokey nopan nowheel" aria-label={t.title}>
            <h2>{t.title}</h2>
            <ol aria-label={t.stepsLabel}>
                {t.steps.map((step, index) => (
                    <li key={step.title}>
                        <strong>{step.title}</strong>
                        <span>{step.text}</span>
                        {index === 0 && onOpenTables && (
                            <button type="button" className="btn" onClick={onOpenTables}>
                                {t.openTables}
                            </button>
                        )}
                    </li>
                ))}
            </ol>
            <div className="stage-empty-starts">
                <span>{t.orStart}</span>
                <button type="button" className="btn" onClick={starters.derive}>
                    {t.fromRecord}
                </button>
                {onOpenLibrary && (
                    <button type="button" className="btn" onClick={onOpenLibrary}>
                        {t.fromLibrary}
                    </button>
                )}
                <button type="button" className="btn" onClick={starters.importFile}>
                    {t.fromFile}
                </button>
            </div>
        </section>
    );
}
