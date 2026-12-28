/** The own buttons as chains: button, conditions, click. Only the selected chain is open, the others say the one thing that matters. */
import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { RibbonState } from "../../app/ribbonStore";
import { entriesIn, type BarControl } from "../../core/ribbon/appBar";
import { isMisfit, type Fit, type Misfit } from "../../core/ribbon/menuKinds";
import { conditionKey, type Condition } from "../../core/ribbon/conditions";
import type { Finding } from "../../core/ribbon/check";
import type { BarLocation } from "../../core/ribbon/location";
import type { Offer } from "../../core/ribbon/offers";
import type { OwnButton } from "../../core/ribbon/ownButtons";
import type { Action } from "../../core/ribbon/ownChains";
import { conditionText, reasonText, recordText, screenAt, shortFunction } from "../ribbonText";
import { focusAround } from "../focusAround";
import { useMessages, type Messages } from "../i18n";
import {
    boardRows,
    canAct,
    canHaveConditions,
    findingsOf,
    lackOf,
    missingParameters,
    type BoardRow,
    type ChainState,
    type ConditionState,
    type Selection,
} from "../workspace";
import { ButtonIcon } from "./ButtonIcon";
import { OfferButton } from "./ConditionPicker";
import { Icon } from "./Icon";

const TYPES = ["display", "enable"] as const;

function statusText({ status, visibility }: ChainState, barLoading: boolean, m: Messages["chain"]): string {
    const visible = visibility.visible && visibility.isAssumed ? m.probablyVisible : m.visible;
    return { visible, hidden: m.hidden, missing: m.notInBar, unknown: barLoading ? m.barLoading : m.unknown }[status];
}

function actionText(action: Action, m: Messages["details"]): { title: string; hint: string } {
    if (action.kind === "javascript") return { title: shortFunction(action.functionName), hint: action.library };
    if (action.kind === "url") return { title: action.address, hint: m.address };
    if (action.kind === "formula") return { title: m.formula, hint: m.formulaHint };
    return { title: action.name, hint: "" };
}

const Connector = ({ broken }: { broken: boolean }) => <span className={broken ? "connector broken" : "connector"} aria-hidden="true" />;

interface ConditionButtonProps {
    state: ConditionState;
    location: BarLocation | null;
    selected: boolean;
    onSelect: () => void;
}

function ConditionButton({ state, location, selected, onSelect }: ConditionButtonProps) {
    const m = useMessages();
    const { text, kind } = conditionText(state.condition, m);
    const notes = [recordText(state.values, m) ?? kind];
    if (state.nowhere.length) notes.push(m.checks.nowhere[screenAt(location)]);
    // First, because the rest may not fit.
    if (state.assumed) notes.unshift(m.checks.assumed(state.answer !== "no"));
    const hint = notes.join(", ");
    return (
        <button type="button" className={`condition ${state.answer}`} aria-pressed={selected} title={`${text}\n${hint}`} onClick={onSelect}>
            <Icon name={state.answer === "no" ? "close" : "check"} />
            <span className={state.values.size ? "row-text wrap" : "row-text"}>
                <span>{text}</span>
                <span className="secondary">{hint}</span>
            </span>
        </button>
    );
}

/** A reason that stands alone. */
const asSentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What a closed chain says about its conditions. */
function briefText({ chain, status, visibility, conditions }: ChainState, barLoading: boolean, m: Messages): string {
    if (status === "missing") return m.chain.notInBarBrief;
    if (status === "unknown") return barLoading ? m.chain.needsBar : m.chain.needsUnknown;
    if (!visibility.visible) return asSentence(reasonText(visibility.reason, m));
    if (conditions.length) return m.chain.allMet(conditions.filter(({ assumed }) => assumed).length, conditions.length);
    // The app hides a button without conditions as soon as a row is selected.
    if (chain.button.location === "form" || chain.button.location === "top") return visibility.isAssumed ? m.chain.likeItsMenu : m.chain.noConditions;
    return chain.button.menu ? m.chain.menuWithoutConditions : m.chain.onlyWithoutSelection;
}

function Conditions({
    chain,
    barLoading,
    open,
    selection,
    onSelect,
    canEdit,
    offers,
    onTake,
}: {
    chain: ChainState;
    barLoading: boolean;
    open: boolean;
} & Pick<Props, "selection" | "onSelect" | "canEdit" | "offers" | "onTake">) {
    const m = useMessages();
    const { conditions, visibility } = chain;
    const id = chain.chain.button.id;
    const canTake = canEdit && canHaveConditions(chain.chain);
    if (!open || (!conditions.length && !canTake)) {
        const brief = briefText(chain, barLoading, m);
        return (
            <button type="button" className="card brief" aria-label={`${m.chain.appearsWhen}: ${brief}`} onClick={() => onSelect({ button: id })}>
                <span>{brief}</span>
            </button>
        );
    }
    return (
        <div className="card conditions" role="group" aria-label={m.chain.appearsWhen}>
            {!conditions.length && <strong>{briefText(chain, barLoading, m)}</strong>}
            {TYPES.filter((type) => conditions.some((each) => each.condition.type === type)).map((type) => {
                const ofType = conditions.filter((each) => each.condition.type === type);
                const met = ofType.filter((each) => each.answer !== "no").length;
                const { title, term } = m.conditionGroups[type];
                return (
                    <div key={type} className="condition-group" role="group" aria-label={title}>
                        <span className="group-head secondary">
                            <span>
                                <strong>{title}</strong> {term}
                            </span>
                            {chain.status !== "unknown" && (
                                <span className={met < ofType.length ? "count unmet" : "count"}>{m.chain.met(met, ofType.length)}</span>
                            )}
                        </span>
                        {ofType.map((state) => {
                            const key = conditionKey(state.condition);
                            return (
                                <ConditionButton
                                    key={key}
                                    state={state}
                                    location={chain.chain.button.location}
                                    selected={selection?.condition === key}
                                    onSelect={() => onSelect({ button: id, condition: key })}
                                />
                            );
                        })}
                    </div>
                );
            })}
            {conditions.length > 0 && !visibility.visible && visibility.reason.kind !== "condition" && chain.status === "hidden" && (
                <p className="notice">{asSentence(reasonText(visibility.reason, m))}</p>
            )}
            {canTake && (
                <>
                    {/* The usual ones are one click away. */}
                    {!conditions.length && offers.length > 0 && (
                        <div className="condition-group" role="group" aria-label={m.chain.takeOver}>
                            <span className="secondary">{m.chain.takeOver}</span>
                            {offers.slice(0, 2).map((offer) => (
                                <OfferButton key={conditionKey(offer.condition)} offer={offer} onTake={() => onTake(offer.condition)} />
                            ))}
                        </div>
                    )}
                    <button
                        type="button"
                        className="button dashed"
                        aria-pressed={selection?.choosing === "condition"}
                        onClick={() => onSelect({ button: id, choosing: "condition" })}
                    >
                        <Icon name="plus" />
                        {m.chain.addCondition}
                    </button>
                </>
            )}
        </div>
    );
}

function ActionCard({
    chain,
    entries,
    onAddEntry,
    open,
    choosing,
    missing,
    onChoose,
}: {
    chain: ChainState["chain"];
    /** How many parameters its functions still lack, as far as the tool has seen them. */
    missing: number;
    /** How many the menu has. */
    entries: number;
    /** Null when the menu cannot get any. */
    onAddEntry: (() => void) | null;
    open: boolean;
    choosing: boolean;
    /** Null when the user cannot choose what a click does. */
    onChoose: (() => void) | null;
}) {
    const { chain: m, details } = useMessages();
    const { menu, command } = chain.button;
    const actions = chain.unknownCommand ? [{ title: m.foreignCommand, hint: command ?? "" }] : chain.actions.map((action) => actionText(action, details));
    // Without an entry nobody sees the menu, so that is what comes next.
    const onAddFirst = entries === 0 ? onAddEntry : null;
    if (menu) actions.push({ title: m.opensMenu, hint: onAddFirst ? m.addFirst : menu.length ? m.entries(entries) : m.filledByApp });
    /** Something is still missing, and a click adds it. */
    const isInviting = onAddFirst !== null || (open && !actions.length);
    const nothing = open && onChoose ? { title: m.whatHappens, hint: m.pickAction } : { title: m.noAction, hint: "" };
    const content = (
        <>
            {(actions.length ? actions : [nothing]).map(({ title, hint }, index) => (
                <span key={index} className="card-head">
                    <span className="badge">
                        <Icon name={menu && index === actions.length - 1 ? "menu" : "bolt"} size={17} />
                    </span>
                    <span className={isInviting ? "row-text wrap" : "row-text"}>
                        <span title={title}>{title}</span>
                        <span className="secondary" title={hint}>
                            {hint}
                        </span>
                    </span>
                </span>
            ))}
            {missing > 0 && <span className="pill missing">{m.parametersMissing(missing)}</span>}
        </>
    );
    const onClick = onAddFirst ?? onChoose;
    if (!onClick) return <div className="card action">{content}</div>;
    return (
        <button type="button" className={isInviting ? "card action dashed" : "card action"} aria-pressed={choosing} onClick={onClick}>
            {content}
        </button>
    );
}

/** The entries the app has in a menu of its own, each with a switch that hides it for everybody. A modern command has none. */
function AppEntries({
    entries,
    hidden,
    selection,
    onSelect,
    canHide,
    onHide,
    onShowAgain,
}: { entries: BarControl[] } & Pick<Props, "hidden" | "selection" | "onSelect" | "canHide" | "onHide" | "onShowAgain">) {
    const m = useMessages();
    return (
        <div className="card app-entries" role="group" aria-label={m.chain.otherEntries}>
            {entries.map(({ id, label, modern }) => {
                const isHidden = hidden.has(id);
                const toggle = isHidden ? m.details.showThisAgain(label) : m.details.hideThis(label);
                return (
                    <div key={id} className={isHidden ? "app-entry off" : "app-entry"}>
                        <button type="button" className="row" aria-pressed={selection?.button === id} onClick={() => onSelect({ button: id })}>
                            <span className="row-text">{label}</span>
                            {isHidden && <span className="secondary">{m.chain.hiddenForAll}</span>}
                        </button>
                        {!modern && canHide(id) && (
                            <button
                                type="button"
                                className="button"
                                aria-label={toggle}
                                title={toggle}
                                onClick={() => (isHidden ? onShowAgain(id) : onHide(id))}
                            >
                                <Icon name={isHidden ? "hidden" : "visible"} />
                            </button>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

export interface Removal {
    text: string;
    /** A trash can if not given. Null for none. */
    icon?: "hidden" | null;
    run: () => void;
}

/** What a proposal does with a button. */
export type Mark = "new" | "changed";

interface Props {
    chains: ChainState[];
    /** By the ids of the buttons. */
    marks?: ReadonlyMap<string, Mark>;
    /** Only to look at, without the tools above. */
    isReadOnly?: boolean;
    /** The menu of the app the user is working with. */
    openMenu: BarControl | null;
    barLoading: boolean;
    selection: Selection | null;
    onSelect: (selection: Selection) => void;
    /** Null when there is nothing to undo. */
    onUndo: (() => void) | null;
    /** Takes away what is selected, and says what that is. Null when it has to stay. */
    removal: Removal | null;
    /** False until it is known what else needs the commands. */
    canEdit: boolean;
    /** Whether a button can only be looked at, because the user has not said yet for which apps they want to change it. */
    isLocked?: (button: OwnButton) => boolean;
    /** What the user reads about a button because of the apps. */
    appNote?: (button: OwnButton) => string;
    /** The conditions of the other own buttons, for the selected one. */
    offers: Offer[];
    onTake: (condition: Condition) => void;
    /** Adds an entry to a menu. */
    onAddEntry: (list: string) => void;
    /** Takes a button into a menu. */
    onTakeIn: (button: OwnButton, list: string) => void;
    /** Tells whether a button can go into a menu, or why not. */
    fitsInto: (list: string) => (button: OwnButton) => Fit;
    /** Adds a classic menu for buttons that do not fit into another one, beside a button of the bar. Null for the open menu. */
    onAddMenu: (beside: string | null) => void;
    /** What the draft hides for everybody. */
    hidden: ReadonlySet<string>;
    onHide: (id: string) => void;
    onShowAgain: (id: string) => void;
    /** Not when the entry belongs to another bar. */
    canHide: (id: string) => boolean;
    /** Whether the user wants to try buttons in the app. */
    canTry: boolean;
    /** What to say about the last change, and the button the board has gone on with after a delete. */
    done: { text: string; next: string | null } | null;
    findings: Finding[];
    functions?: RibbonState["functions"];
    /** Stands there instead of the chains when there are none. */
    empty: ReactNode;
}

/** The lines that lead from a menu to its entries. */
const Branch = ({ rails }: Pick<BoardRow, "rails">) => (
    <span className="branch" aria-hidden="true">
        {rails.map((goesOn, index) => (
            <span key={index} className={index < rails.length - 1 ? (goesOn ? "rail" : "") : goesOn ? "rail stub" : "rail stub last"} />
        ))}
    </span>
);

/** The start of these lines, below the card of the menu. */
const Trunk = () => <span className="trunk" aria-hidden="true" />;

/** Why classic buttons need another menu. */
const NEED_CLASSIC: ReadonlySet<Misfit> = new Set(["publishedModern", "forOneApp", "holdsModern", "hasVersion"]);

/** More buttons than the user sees at once. */
const MANY = 5;

/**
 * What can come into a menu: a new entry, or a button of the bar.
 * @param inBar The buttons of the bar.
 */
function AddEntry({
    row,
    inBar,
    fitsInto,
    ...props
}: { row: Extract<BoardRow, { kind: "add" }>; inBar: OwnButton[] } & Pick<Props, "onAddEntry" | "onTakeIn" | "onAddMenu" | "fitsInto">) {
    const { chain: m, pickList } = useMessages();
    const [wanted, setWanted] = useState(false);
    const [search, setSearch] = useState("");
    const isFound = ({ label }: OwnButton) => label.toLowerCase().includes(search.trim().toLowerCase());
    const others = row.takesIn ? inBar.filter(({ id }) => id !== row.root) : [];
    const canTakeIn = others.length > 0;
    const isOpen = canTakeIn && (row.isEmpty || wanted);
    // Only then, because a menu that can become a classic one is tried out for the answer.
    const fitOf = isOpen ? fitsInto(row.list) : null;
    const shown = fitOf ? others.filter(isFound).map((button) => ({ button, fit: fitOf(button) })) : [];
    const found = shown.flatMap(({ button, fit }) => (isMisfit(fit) ? [] : [button]));
    /** The names of those that do not fit, by the reason. */
    const refused = new Map<Misfit, string[]>();
    for (const { button, fit } of shown) if (isMisfit(fit)) refused.set(fit, [...(refused.get(fit) ?? []), button.label]);
    const add = (
        <button type="button" className="button dashed" onClick={() => props.onAddEntry(row.list)}>
            <Icon name="plus" />
            {m.addEntry}
        </button>
    );
    if (!isOpen)
        return (
            <div className="add-entry" role="group" aria-label={m.addInto(row.label)}>
                {add}
                {canTakeIn && (
                    <button
                        type="button"
                        className="button dashed"
                        onClick={(event) => {
                            focusAround(event);
                            setWanted(true);
                        }}
                    >
                        <Icon name="plus" />
                        {m.takeIn}
                    </button>
                )}
            </div>
        );
    return (
        <div className="card take-in" role="group" aria-label={m.takeInTitle}>
            {add}
            <strong>{m.takeInTitle}</strong>
            {found.length > 0 && <span className="secondary">{m.takeInHint}</span>}
            {others.length > MANY && (
                <input
                    type="search"
                    className="field"
                    placeholder={m.findButton}
                    aria-label={m.findButton}
                    value={search}
                    onChange={({ target }) => setSearch(target.value)}
                />
            )}
            {!found.length && !refused.size && <p className="hint">{pickList.nothingFound}</p>}
            <div className="offers">
                {found.map((button) => (
                    <button
                        key={button.id}
                        type="button"
                        className="row"
                        onClick={(event) => {
                            focusAround(event);
                            setWanted(false);
                            setSearch("");
                            props.onTakeIn(button, row.list);
                        }}
                    >
                        <ButtonIcon icon={button.icon} />
                        <span className="row-text">{button.label}</span>
                    </button>
                ))}
            </div>
            {[...refused].map(([reason, names]) => (
                <Fragment key={reason}>
                    <p className="secondary">{m.misfits[reason](names)}</p>
                    {NEED_CLASSIC.has(reason) && (
                        <button
                            type="button"
                            className="button"
                            onClick={() => {
                                setWanted(false);
                                setSearch("");
                                props.onAddMenu(row.root);
                            }}
                        >
                            <Icon name="plus" />
                            {m.menuForThem(names.length)}
                        </button>
                    )}
                </Fragment>
            ))}
        </div>
    );
}

export function ChainBoard({
    chains,
    marks,
    isReadOnly = false,
    openMenu,
    barLoading,
    selection,
    onSelect,
    onUndo,
    removal,
    canEdit,
    isLocked = () => false,
    appNote = () => "",
    offers,
    onTake,
    onAddEntry,
    onTakeIn,
    fitsInto,
    onAddMenu,
    hidden,
    canHide,
    onHide,
    onShowAgain,
    canTry,
    done,
    findings,
    functions = {},
    empty,
}: Props) {
    const m = useMessages();
    const [onlySelected, setOnlySelected] = useState(false);
    const selected = chains.filter((each) => each.chain.button.id === selection?.button);
    const openButton = selected[0]?.chain.button;
    const rows = boardRows(chains, canEdit, openMenu);
    // The user may have picked it in the list or in the preview. A new condition makes it taller.
    const openChain = useRef<HTMLElement>(null);
    const openId = selection?.button;
    const conditionCount = selected[0]?.conditions.length;
    useEffect(() => {
        openChain.current?.scrollIntoView({ block: "nearest" });
        // A chain may be taller than the board, and its button stands in the middle of it.
        openChain.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" });
    }, [openId, conditionCount]);
    const isFocused = onlySelected && selected.length > 0;
    /** The chain alone. A menu keeps the place for its next entry. */
    const focused = (row: BoardRow): BoardRow[] => {
        if (row.kind === "chain" && selected.includes(row.chain)) return [{ ...row, rails: [] }];
        return row.kind === "add" && selected.some(({ chain }) => chain.button.menu?.includes(row.list)) ? [{ ...row, rails: [false] }] : [];
    };
    const shown = isFocused ? rows.flatMap(focused) : rows;
    const everyChain = chains.map(({ chain }) => chain);
    const lack = selected[0] && !selected[0].isOriginal ? lackOf(selected[0].chain, everyChain) : null;
    /** The buttons of the bar that can go into a menu. */
    const inBar = rows.flatMap((row) => {
        if (row.kind !== "chain" || row.rails.length) return [];
        const { button } = row.chain.chain;
        return button.canBeEntry && button.list !== null && !isLocked(button) ? [button] : [];
    });
    return (
        <div className="board">
            {!isReadOnly && (
                <div className="board-tools">
                    <button
                        type="button"
                        className="button"
                        aria-disabled={!onUndo}
                        aria-keyshortcuts="Control+Z"
                        title={m.chain.undoWithKey}
                        onClick={() => onUndo?.()}
                    >
                        <Icon name="undo" size={16} />
                        {m.chain.undo}
                    </button>
                    <button
                        type="button"
                        className="button"
                        aria-disabled={!removal}
                        aria-keyshortcuts="Delete"
                        title={removal ? m.chain.withKey(removal.text) : undefined}
                        // The second click of a double click would take the next one.
                        onClick={({ detail }) => detail < 2 && removal?.run()}
                        // Neither does a key that is held down.
                        onKeyDown={(event) => event.repeat && event.preventDefault()}
                    >
                        {removal?.icon !== null && <Icon name={removal?.icon ?? "trash"} size={16} />}
                        {removal?.text ?? m.details.delete}
                    </button>
                    {chains.length > 0 && (
                        <button type="button" className="button" aria-pressed={onlySelected} onClick={() => setOnlySelected(!onlySelected)}>
                            <Icon name="focus" size={16} />
                            {m.chain.onlySelected}
                        </button>
                    )}
                    {canTry && openButton && !openButton.menu && !selected[0]?.isOriginal && (
                        <button
                            type="button"
                            className="button"
                            aria-pressed={selection?.choosing === "trial"}
                            onClick={() => onSelect({ button: openButton.id, choosing: "trial" })}
                        >
                            <Icon name="play" size={16} />
                            {m.trial.open}
                        </button>
                    )}
                    <span role="status">{done !== null && <span className="chip done">{done.text}</span>}</span>
                    {/* What the next one lacks would read like a consequence of the delete. */}
                    {openButton && lack && openButton.id !== done?.next && (
                        <span className="chip warn">{m.publish.unfinished(openButton.label, m.chain[lack])}</span>
                    )}
                </div>
            )}
            {!chains.length && !openMenu && empty}
            <div className="chains">
                {chains.length > 0 && (
                    <div className="chain-heads" aria-hidden="true">
                        <span>{m.chain.button}</span>
                        <span>{m.chain.appearsWhen}</span>
                        <span>{m.chain.onClick}</span>
                    </div>
                )}
                {shown.map((row, index) => {
                    const { rails } = row;
                    const isOpener = (shown[index + 1]?.rails.length ?? 0) > rails.length;
                    const className = rails.length ? "chain entry" : "chain";
                    const style = { "--depth": rails.length } as CSSProperties;
                    if (row.kind === "add")
                        return (
                            <div key={`add ${row.list}`} role="group" aria-label={m.chain.addTo} tabIndex={-1} className={className} style={style}>
                                <Branch rails={rails} />
                                <AddEntry row={row} inBar={inBar} fitsInto={fitsInto} onAddEntry={onAddEntry} onTakeIn={onTakeIn} onAddMenu={onAddMenu} />
                            </div>
                        );
                    if (row.kind === "appEntries")
                        return (
                            <div key={`entries ${row.menu.id}`} tabIndex={-1} className={className} style={style}>
                                <Branch rails={rails} />
                                <AppEntries
                                    entries={row.entries}
                                    hidden={hidden}
                                    selection={selection}
                                    onSelect={onSelect}
                                    onHide={onHide}
                                    onShowAgain={onShowAgain}
                                    canHide={canHide}
                                />
                            </div>
                        );
                    if (row.kind === "menu")
                        return (
                            <article
                                key={`menu ${row.menu.id}`}
                                ref={row.menu.id === selection?.button ? openChain : null}
                                tabIndex={-1}
                                className={className}
                                style={style}
                                aria-label={row.menu.label}
                            >
                                {isOpener && <Trunk />}
                                <button
                                    type="button"
                                    className="card"
                                    aria-pressed={row.menu.id === selection?.button}
                                    onClick={() => onSelect({ button: row.menu.id })}
                                >
                                    <span className="card-head">
                                        <ButtonIcon icon={row.menu.icon} />
                                        <span className="row-text wrap">{row.menu.label}</span>
                                    </span>
                                    <span className={hidden.has(row.menu.id) ? "pill hidden" : "state"}>
                                        {row.menu.modern ? m.details.modernButton : hidden.has(row.menu.id) ? m.chain.hiddenForAll : m.chain.otherMenu}
                                    </span>
                                </button>
                                {row.isOpen && !hidden.has(row.menu.id) && (
                                    <p className="hint">
                                        {row.menu.modern ? m.details.modernHint : entriesIn(row.menu).length ? m.chain.otherMenuHint : m.chain.filledByApp}
                                    </p>
                                )}
                            </article>
                        );
                    const each = row.chain;
                    const { button } = each.chain;
                    const list = button.menu?.at(-1);
                    const open = button.id === selection?.button;
                    const mark = marks?.get(button.id);
                    const problems = findingsOf(each.chain, findings).length;
                    const off = button.isOff || each.status === "hidden" || each.status === "missing";
                    const status = button.isOff ? m.chain.isOff : statusText(each, barLoading, m.chain);
                    const canChange = canEdit && !isLocked(button);
                    const normal = [
                        !off && status,
                        each.isOriginal && m.chain.original,
                        appNote(button) || (button.modern && !isLocked(button) && m.list.modern),
                    ]
                        .filter(Boolean)
                        .join(", ");
                    return (
                        <article
                            key={button.id}
                            ref={open ? openChain : null}
                            tabIndex={-1}
                            className={mark ? `${className} ${mark}` : className}
                            style={style}
                            aria-label={button.label}
                        >
                            {isOpener && <Trunk />}
                            {rails.length > 0 && <Branch rails={rails} />}
                            <button
                                type="button"
                                className={`card ${each.status}`}
                                aria-pressed={open && !selection.condition && !selection.choosing}
                                onClick={() => onSelect({ button: button.id })}
                            >
                                <span className="card-head">
                                    <ButtonIcon icon={button.icon} />
                                    <span className="row-text wrap">{button.label}</span>
                                </span>
                                <span className="pills">
                                    {off && <span className="pill hidden">{status}</span>}
                                    {normal && (
                                        <span className="state" title={button.modern ? m.list.modernHint : undefined}>
                                            {normal}
                                        </span>
                                    )}
                                    {problems > 0 && <span className="pill missing">{m.findings.count(problems)}</span>}
                                </span>
                                {mark && <span className="pill mark">{m.proposal.marks[mark]}</span>}
                            </button>
                            <Connector broken={false} />
                            <Conditions
                                chain={each}
                                barLoading={barLoading}
                                open={open}
                                selection={selection}
                                onSelect={onSelect}
                                canEdit={canChange}
                                offers={offers}
                                onTake={onTake}
                            />
                            <Connector broken={off} />
                            <ActionCard
                                chain={each.chain}
                                entries={row.entries}
                                onAddEntry={canEdit && list !== undefined ? () => onAddEntry(list) : null}
                                open={open}
                                choosing={open && selection.choosing === "action"}
                                missing={missingParameters(each.chain.actions, functions)}
                                onChoose={canChange && canAct(each.chain) ? () => onSelect({ button: button.id, choosing: "action" }) : null}
                            />
                        </article>
                    );
                })}
            </div>
        </div>
    );
}
