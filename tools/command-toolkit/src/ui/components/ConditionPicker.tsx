/** Lets the user choose a condition: a new one, or one of the other buttons in the bar. */
import { useState, type ReactNode } from "react";
import { conditionKey, PRIVILEGES, type Condition } from "../../core/ribbon/conditions";
import type { SingleDemand } from "../../core/ribbon/conditionEditing";
import type { Offer, offersFor } from "../../core/ribbon/offers";
import { useFeature } from "../features";
import { useMessages } from "../i18n";
import { conditionText } from "../ribbonText";
import { FeatureHint } from "./FeatureHint";
import { DoneButton, Panel } from "./Details";
import { focusAround } from "../focusAround";
import { Icon } from "./Icon";
import { KINDS, NewDemand, type Asking, type Sources } from "./NewDemand";

interface OfferProps {
    offer: Offer;
    /** Stands under a title that says what kind of condition it is. */
    isGrouped?: boolean;
    /** Another one in the list reads the same, such as a function that gets something else. */
    hasDouble?: boolean;
    onTake: () => void;
}

export function OfferButton({ offer: { condition }, isGrouped, hasDouble, onTake }: OfferProps) {
    const m = useMessages();
    const { text, kind } = conditionText(condition, m);
    return (
        <button
            type="button"
            className="condition offer"
            title={condition.id}
            onClick={(event) => {
                focusAround(event);
                onTake();
            }}
        >
            <Icon name="plus" />
            <span className="row-text wrap">
                <span>{text}</span>
                {!isGrouped && <span className="secondary">{kind}</span>}
                {hasDouble && <span className="secondary">{condition.id}</span>}
            </span>
        </button>
    );
}

const GROUPS = ["formState", "selection", "record", "table", "other"] as const;

/** The kind of a condition of Microsoft, of which there are only simple ones. */
function groupOf({ condition: { checks } }: Offer): (typeof GROUPS)[number] {
    const [check] = checks;
    if (check?.kind === "formState") return "formState";
    if (check?.kind !== "privilege") return "selection";
    if (check.ofRecord) return "record";
    return PRIVILEGES.includes(check.privilege) ? "table" : "other";
}

/** The place of a privilege in the usual order: create, read, write, delete and so on. The other conditions keep theirs. */
const rankOf = ({ condition: { checks } }: Offer) => (checks[0]?.kind === "privilege" ? PRIVILEGES.indexOf(checks[0].privilege) : 0);

interface Props {
    button: string;
    /** Whether the button has a condition that a new one could stand beside with an "or". */
    canJoin: boolean;
    offers: ReturnType<typeof offersFor>;
    sources: Sources;
    onNew: (demand: SingleDemand) => void;
    onTake: (condition: Condition) => void;
    onDone: () => void;
    /** The way to the place that writes formulas. */
    designer: ReactNode;
}

export function ConditionPicker({ button, canJoin, offers, sources, onNew, onTake, onDone, designer }: Props) {
    const [asking, setAsking] = useState<Asking | null>(null);
    const messages = useMessages();
    const { conditionPicker: m } = messages;
    const canCombine = useFeature("combining");
    const { own, microsofts } = asking ? { own: [], microsofts: [] } : offers;
    const groups = GROUPS.map((group) => ({
        title: m.groups[group],
        entries: microsofts.filter((offer) => groupOf(offer) === group).sort((a, b) => rankOf(a) - rankOf(b)),
    })).filter(({ entries }) => entries.length);
    const textOf = ({ condition }: Offer) => conditionText(condition, messages).text;
    const buttons = (entries: Offer[], isGrouped: boolean) =>
        entries.map((offer) => (
            <OfferButton
                key={conditionKey(offer.condition)}
                offer={offer}
                isGrouped={isGrouped}
                hasDouble={entries.some((each) => each !== offer && textOf(each) === textOf(offer))}
                onTake={() => onTake(offer.condition)}
            />
        ));
    return (
        <Panel kicker={m.kicker(button)} title={asking ? m.kinds[asking].title : m.title}>
            <section className="offers" aria-label={m.new}>
                {!asking && <span className="label">{m.new}</span>}
                <NewDemand kinds={KINDS[sources.location]} sources={sources} onAsk={setAsking} onNew={onNew} />
            </section>
            {canJoin && !asking && (canCombine ? <p className="hint">{m.allMustHold}</p> : <FeatureHint feature="combining" text={m.allMustHoldSimple} />)}
            {own.length + microsofts.length > 0 && <p className="hint">{m.hint}</p>}
            {own.length > 0 && (
                <section className="offers" aria-label={m.own}>
                    <span className="label">{m.own}</span>
                    {buttons(own, false)}
                </section>
            )}
            {groups.length > 0 && (
                <section className="offers" aria-label={m.microsofts}>
                    <span className="label">{m.microsofts}</span>
                    {groups.map(({ title, entries }) => (
                        <section key={title} className="offers" aria-label={title}>
                            <span className="secondary">{title}</span>
                            {buttons(entries, true)}
                        </section>
                    ))}
                </section>
            )}
            {!asking && designer}
            <DoneButton onDone={onDone} />
        </Panel>
    );
}
