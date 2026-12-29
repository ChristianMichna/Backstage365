/** The bar as the app would draw it in the chosen situation. */
import { useCallback, useId, useMemo, useState, type DragEvent } from "react";
import type { Loadable } from "../../app/ribbonStore";
import type { BarControl } from "../../core/ribbon/appBar";
import type { BarLocation } from "../../core/ribbon/location";
import type { Movable } from "../../core/ribbon/movingOriginals";
import type { Place } from "../../core/ribbon/placing";
import type { PreviewButton, Situation } from "../../core/ribbon/preview";
import { aimsAtMenus, dragSource, depthIn, gapIn, hasLeft, type Dragged, type Dropping } from "../dragging";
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
    onDrag: (dragged: Dragged | null) => void;
    dropping: Dropping;
    onRetry: () => void;
}

/** The button the user has the mouse at, and what would happen there. */
interface Over {
    dragged: Dragged;
    id: string;
    at: "before" | "after" | "into";
    /** Null when it cannot go there. */
    place: Place | null;
    /** Why the menu there does not take the button. */
    refused: string | null;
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

function Preview({
    app,
    loading,
    buttons,
    menus,
    chains,
    situation,
    record,
    selection,
    onSituation,
    onSelect,
    movable,
    onDrag,
    dropping: { dragged, landing, onDrop },
    onRetry,
}: Props) {
    const m = useMessages();
    const isAtTop = situation.location === "top";
    const [expanded, setExpanded] = useState(false);
    const showsHidden = useLayout((layout) => layout.showsHidden);
    const showHidden = useLayout((layout) => layout.showHidden);
    const situationId = useId();
    const isShown = useCallback(({ visibility }: PreviewButton) => showsHidden || visibility.visible, [showsHidden]);
    const inBar = useMemo(() => buttons.filter(isShown), [buttons, isShown]);
    const { ref, hidden: overflow } = useMeasuredOverflow<HTMLDivElement>(inBar);
    const cutOff = inBar.slice(inBar.length - overflow).find(({ control }) => control.id === selection?.button)?.control.label ?? null;
    const ownIds = new Set(chains?.map(({ chain }) => chain.button.id));
    const hidden = buttons.filter(({ visibility }) => !visibility.visible);
    const inSight = new Set([...inBar, ...menus.flatMap(({ entries }) => entries.filter(isShown))].map(({ control }) => control.id));
    /** Those the user does not find in the bar or in an open menu. */
    const others = hidden.filter(({ control: { id } }) => !inSight.has(id) && !ownIds.has(id)).length;
    const ownHidden = chains?.filter(({ chain, status }) => (status === "hidden" || status === "missing") && !inSight.has(chain.button.id)) ?? [];
    /** The menus with own entries. */
    const withOwn = new Set(chains?.flatMap(({ chain }) => chain.menus.map((menu) => menu.id)));
    const menuRef = useUnderOpener<HTMLDivElement>();
    const [seen, setSeen] = useState<Over | null>(null);
    const over = dragged && seen?.dragged === dragged ? seen : null;
    const hint = showsHidden ? m.preview.hintHidden : isAtTop ? m.preview.hintAtTop : m.preview.hint;

    /** No menu goes into itself, and a new one only into the bar. */
    const isAllowedIn = (index: number) =>
        dragged !== null && aimsAtMenus(dragged) && !("button" in dragged && menus.slice(0, index + 1).some(({ menu }) => menu.id === dragged.button.id));
    /**
     * Where it would go: into a menu the user has the mouse on, or beside the button there. In a menu that is above or below.
     * @param depth How far into the button the mouse is, from 0 to 1.
     */
    function overAt(depth: number, { id, label, menu: lists }: BarControl, menuIndex: number | null): Over | null {
        if (!dragged || (menuIndex !== null && !isAllowedIn(menuIndex))) return null;
        const around = menuIndex === null ? undefined : menus[menuIndex]?.menu;
        const list = lists?.at(-1)?.id;
        const isOnMenu = list !== undefined && aimsAtMenus(dragged) && depth > 0.25 && depth < 0.75;
        const side = depth < 0.5 ? "before" : "after";
        const at = isOnMenu ? "into" : side;
        if (over?.id === id && over.at === at) return over;
        const place = isOnMenu ? { into: list } : ({ beside: id, side } as const);
        const listAround = around?.menu?.at(-1)?.id;
        const menu = isOnMenu ? { id, label, list } : around && listAround !== undefined ? { id: around.id, label: around.label, list: listAround } : undefined;
        const lands = landing(dragged, place, menu);
        return { dragged, id, at, place: lands === "goes" ? place : null, refused: typeof lands === "string" ? null : lands.refused };
    }
    /** What to do when the user goes over something, and when they let go. They may do so at once. */
    const dropZone = (overOf: (event: DragEvent) => Over | null) => ({
        onDragOver: (event: DragEvent) => {
            event.stopPropagation();
            const next = overOf(event);
            if (next?.place) event.preventDefault();
            if (next !== over) setSeen(next);
        },
        onDrop: (event: DragEvent) => {
            if (!dragged) return;
            event.stopPropagation();
            event.preventDefault();
            const { place } = overOf(event) ?? {};
            if (place) onDrop(dragged, place);
        },
    });
    /** For a bar or a menu, so that the space between the buttons counts too. */
    const areaOf = (shown: PreviewButton[], menuIndex: number | null) => ({
        ...dropZone((event) => {
            const menu = menuIndex === null ? undefined : menus[menuIndex]?.menu;
            if (menu && !shown.length) {
                const inMenu = overAt(0.5, menu, null);
                return inMenu?.at === "into" ? inMenu : null;
            }
            const gap = gapIn(event, menuIndex === null ? "row" : "column");
            const button = gap && shown[gap.index];
            return button ? overAt(gap.side === "before" ? 0 : 1, button.control, menuIndex) : over;
        }),
        onDragLeave: (event: DragEvent) => {
            if (hasLeft(event)) setSeen(null);
        },
    });

    const entry = ({ control, visibility }: PreviewButton, menuIndex: number | null = null) => {
        const { id, label, icon, menu } = control;
        const isIconOnly = isAtTop && menuIndex === null;
        const button = movable.get(id);
        const whyHidden = visibility.visible ? undefined : hiddenText(visibility.reason, m);
        return (
            <button
                key={id}
                type="button"
                className={[
                    ownIds.has(id) || withOwn.has(id) ? "own" : "",
                    visibility.visible ? "" : "unseen",
                    over?.place && over.id === id ? `drop-${over.at}` : "",
                ].join(" ")}
                {...dragSource(button ? { button, label } : null, onDrag)}
                {...dropZone((event) => overAt(depthIn(event, menuIndex === null ? "row" : "column"), control, menuIndex))}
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
                        <div className="bar-buttons" ref={ref} role="group" aria-label={m.preview.bar} {...areaOf(inBar, null)}>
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
                                    <div key={menu.id} className="open-menu" role="group" aria-label={m.preview.menu(menu.label)} {...areaOf(shown, index)}>
                                        {shown.map((each) => entry(each, index))}
                                        {!shown.length && <span>{menu.menu?.length || menu.modern ? m.preview.noOptions : m.chain.filledByApp}</span>}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                    {over?.refused && (
                        <p className="notice refused" role="status">
                            {over.refused}
                        </p>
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
