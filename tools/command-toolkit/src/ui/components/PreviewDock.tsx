/** The bar as the app would draw it in the chosen situation. */
import { useId, useMemo, useState, type DragEvent } from "react";
import type { Loadable } from "../../app/ribbonStore";
import type { BarControl } from "../../core/ribbon/appBar";
import type { BarLocation } from "../../core/ribbon/location";
import type { Movable } from "../../core/ribbon/movingOriginals";
import type { Place } from "../../core/ribbon/placing";
import type { PreviewButton, Situation } from "../../core/ribbon/preview";
import { hiddenText, reasonText } from "../ribbonText";
import { useMessages, type Messages } from "../i18n";
import { useIsClosed, useLayout } from "../layout";
import { useMeasuredOverflow } from "../useMeasuredOverflow";
import { useUnderOpener } from "../useUnderOpener";
import type { ChainState, Selection } from "../workspace";
import { AppHeader } from "./AppHeader";
import { ButtonIcon } from "./ButtonIcon";
import { Icon } from "./Icon";
import { LoadState } from "./LoadState";
import { PanelToggle } from "./PanelToggle";
import { RecordPicker, type RecordChoice } from "./RecordPicker";

export const situationsAt = (location: BarLocation): [Situation, ...Situation[]] =>
    location === "form"
        ? [
              { location, record: "existing" },
              { location, record: "new" },
              { location, record: "inactive" },
          ]
        : location === "top"
          ? [{ location }]
          : [
                { location, selectedRows: 0 },
                { location, selectedRows: 1 },
                { location, selectedRows: 2 },
                // Stands for all above it.
                { location, selectedRows: 3 },
            ];

const situationName = (situation: Situation, m: Messages["preview"]) =>
    situation.location === "form" ? m.records[situation.record] : "selectedRows" in situation ? m.selectedRows(situation.selectedRows) : m.bar;

interface Props {
    /** The name of the app whose bar this is. Null for what all apps share. */
    app: string | null;
    loading: Loadable<unknown>;
    buttons: PreviewButton[];
    /** The menus that are open, the outermost first, each with its entries. While the preview shows what is hidden, a hidden menu opens too. */
    menus: Array<{ menu: BarControl; entries: PreviewButton[] }>;
    /** Null until the own ribbon is there. */
    chains: ChainState[] | null;
    situation: Situation;
    /** Null where the tool does not know what the app takes from a record. */
    record: RecordChoice | null;
    selection: Selection | null;
    onSituation: (situation: Situation) => void;
    onSelect: (selection: Selection) => void;
    /** The buttons the user can drag, by their ids. */
    movable: ReadonlyMap<string, Movable>;
    onMove: (button: Movable, place: Place) => void;
    /** Whether a button would go anywhere. */
    canMove: (button: Movable, place: Place) => boolean;
    onRetry: () => void;
}

/** The button the user is dragging, and where it would go now. */
interface Drag {
    button: Movable;
    target: Extract<Place, { beside: string }> | null;
    /** The button and the side of it the user has the mouse at. */
    over: string;
}

export function PreviewDock(props: Props) {
    const { preview: m, apps } = useMessages();
    if (!useIsClosed("preview")) return <Preview {...props} />;
    return (
        <section className="panel dock closed" aria-label={m.title}>
            <h2>{props.app === null ? m.title : apps.previewIn(props.app)}</h2>
            <PanelToggle panel="preview" />
        </section>
    );
}

function Preview({ app, loading, buttons, menus, chains, situation, record, selection, onSituation, onSelect, movable, onMove, canMove, onRetry }: Props) {
    const m = useMessages();
    const isAtTop = situation.location === "top";
    const [expanded, setExpanded] = useState(false);
    const showsHidden = useLayout((layout) => layout.showsHidden);
    const showHidden = useLayout((layout) => layout.showHidden);
    const situationId = useId();
    const isShown = ({ visibility }: PreviewButton) => showsHidden || visibility.visible;
    const inBar = useMemo(() => (showsHidden ? buttons : buttons.filter(({ visibility }) => visibility.visible)), [buttons, showsHidden]);
    const { ref, hidden: overflow } = useMeasuredOverflow<HTMLDivElement>(inBar);
    const cutOff = inBar.slice(inBar.length - overflow).find(({ control }) => control.id === selection?.button)?.control.label ?? null;
    const ownIds = new Set(chains?.map(({ chain }) => chain.button.id));
    const hidden = buttons.filter(({ visibility }) => !visibility.visible);
    /** Those the user does not find in the bar or in an open menu. */
    const others = showsHidden ? 0 : hidden.filter(({ control }) => !ownIds.has(control.id)).length;
    const inSight = new Set((showsHidden ? [...buttons, ...menus.flatMap(({ entries }) => entries)] : []).map(({ control }) => control.id));
    const ownHidden = chains?.filter(({ chain, status }) => (status === "hidden" || status === "missing") && !inSight.has(chain.button.id)) ?? [];
    /** The menus with own entries. */
    const withOwn = new Set(chains?.flatMap(({ chain }) => chain.menus.map((menu) => menu.id)));
    const menuRef = useUnderOpener<HTMLDivElement>();
    const [drag, setDrag] = useState<Drag | null>(null);
    const hint = showsHidden ? m.preview.hintHidden : isAtTop ? m.preview.hintAtTop : m.preview.hint;

    /** Shows where the button would go: beside the one it is over. In a menu that is above or below. */
    function dragOver(event: DragEvent, id: string, isInMenu: boolean) {
        if (!drag) return;
        const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
        const isBefore = isInMenu ? event.clientY < top + height / 2 : event.clientX < left + width / 2;
        const side = isBefore ? "before" : "after";
        if (drag.over === `${id} ${side}`) return;
        const target = { beside: id, side } as const;
        setDrag({ ...drag, over: `${id} ${side}`, target: id !== drag.button.id && canMove(drag.button, target) ? target : null });
    }
    const isAllowedIn = (index: number) => drag?.button.canBeEntry && menus.slice(0, index + 1).every(({ menu }) => menu.id !== drag.button.id);
    /** For a bar or a menu, so that the space between the buttons counts too. */
    const dropZone = {
        onDragOver: (event: DragEvent) => {
            if (drag?.target) event.preventDefault();
        },
        onDrop: (event: DragEvent) => {
            event.preventDefault();
            if (drag?.target) onMove(drag.button, drag.target);
            setDrag(null);
        },
    };

    const entry = ({ control: { id, label, icon, menu }, visibility }: PreviewButton, menuIndex: number | null = null) => {
        const isIconOnly = isAtTop && menuIndex === null;
        const whyHidden = visibility.visible ? undefined : hiddenText(visibility.reason, m);
        return (
            <button
                key={id}
                type="button"
                className={[
                    ownIds.has(id) || withOwn.has(id) ? "own" : "",
                    visibility.visible ? "" : "unseen",
                    drag?.target?.beside === id ? `drop-${drag.target.side}` : "",
                ].join(" ")}
                draggable={movable.has(id)}
                onDragStart={(event) => {
                    const button = movable.get(id);
                    if (!button) return;
                    event.dataTransfer.effectAllowed = "move";
                    setDrag({ button, target: null, over: "" });
                }}
                onDragOver={(event) => {
                    if (menuIndex === null || isAllowedIn(menuIndex)) dragOver(event, id, menuIndex !== null);
                    else if (drag?.target) setDrag({ ...drag, target: null, over: "" });
                }}
                onDragEnd={() => setDrag(null)}
                aria-pressed={selection?.button === id}
                aria-expanded={menu ? menus.some((open) => open.menu.id === id) : undefined}
                onClick={() => onSelect({ button: id })}
                title={isIconOnly ? [label, whyHidden].filter(Boolean).join("\n") : whyHidden}
                {...(isIconOnly && { "aria-label": label })}
            >
                <ButtonIcon icon={icon} />
                {!isIconOnly && label}
                {menu && !isIconOnly && <Icon name="down" size={12} />}
            </button>
        );
    };
    return (
        <section className="panel dock" aria-label={m.preview.title}>
            <div className="dock-head" title={hint}>
                <h2>{app === null ? m.preview.title : m.apps.previewIn(app)}</h2>
                {!isAtTop && (
                    <div className="situation">
                        <span id={situationId} className="secondary">
                            {situation.location === "form" ? m.preview.recordState : m.preview.selected}
                        </span>
                        <div className="segments" role="group" aria-labelledby={situationId}>
                            {situationsAt(situation.location).map((each) => {
                                const name = situationName(each, m.preview);
                                const isChosen = name === situationName(situation, m.preview);
                                return (
                                    <button key={name} type="button" aria-pressed={isChosen} onClick={() => isChosen || onSituation(each)}>
                                        {name}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}
                {record && <RecordPicker {...record} />}
                {loading.status === "ready" && (
                    <button type="button" role="switch" className="show-hidden" aria-checked={showsHidden} onClick={() => showHidden(!showsHidden)}>
                        <span className="switch" />
                        {m.preview.showHidden} <span className="secondary">{hidden.length}</span>
                    </button>
                )}
                {/* Beside the title, so that the bar stays where it is. */}
                {loading.status === "ready" && loading.outdated ? <LoadState of={loading} onRetry={onRetry} /> : <span className="secondary">{hint}</span>}
                <PanelToggle panel="preview" />
            </div>
            {loading.status !== "ready" && (
                <div className={loading.status === "failed" ? undefined : "bar-place"}>
                    <LoadState of={loading} onRetry={onRetry} />
                </div>
            )}
            {loading.status === "ready" && (
                <>
                    <div className={["bar", (expanded || showsHidden) && "expanded", isAtTop && "at-top"].filter(Boolean).join(" ")}>
                        {isAtTop && <AppHeader />}
                        <div className="bar-buttons" ref={ref} role="group" aria-label={m.preview.bar} {...dropZone}>
                            {inBar.map((each) => entry(each))}
                        </div>
                        {overflow > 0 && !showsHidden && (
                            <button type="button" className="bar-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                                {expanded ? m.preview.less : m.preview.more(overflow, cutOff)}
                            </button>
                        )}
                    </div>
                    {menus.length > 0 && (
                        <div className="open-menus" ref={menuRef}>
                            {menus.map(({ menu, entries }, index) => {
                                const shown = entries.filter(isShown);
                                return (
                                    <div key={menu.id} className="open-menu" role="group" aria-label={m.preview.menu(menu.label)} {...dropZone}>
                                        {shown.map((each) => entry(each, index))}
                                        {!shown.length && <span>{menu.menu?.length || menu.modern ? m.preview.noOptions : m.chain.filledByApp}</span>}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                    {chains && (!showsHidden || ownHidden.length > 0) && (
                        <div className="not-visible">
                            <span className="secondary">
                                {m.preview.notVisible} {!ownHidden.length && m.preview.nothingHidden}
                            </span>
                            {ownHidden.map(({ chain: { button }, status, visibility }) => {
                                const reason = status === "missing" || visibility.visible ? m.chain.notInBar : reasonText(visibility.reason, m);
                                return (
                                    <button key={button.id} type="button" className="chip" title={reason} onClick={() => onSelect({ button: button.id })}>
                                        <strong>{button.label}</strong> <span>{reason}</span>
                                    </button>
                                );
                            })}
                            {others > 0 && <span className="secondary">{m.preview.hiddenOthers(others)}</span>}
                        </div>
                    )}
                </>
            )}
        </section>
    );
}
