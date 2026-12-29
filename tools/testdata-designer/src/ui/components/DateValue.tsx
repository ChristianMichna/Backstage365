import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { isRealDate, isRelativeDate, resolveRelativeDate } from "../../core/plan";
import { useMessages } from "../i18n/useMessages";
import { useFloatingList } from "../useFloatingList";
import { DraftInput } from "./DraftInput";
import { FloatingPanel } from "./FloatingPanel";
import { Icon } from "./Icon";
import { ValueBox } from "./ValueBox";

/** Everything here is in UTC, like the dates of the plan. A day is written "YYYY-MM-DD". */
const dayOf = (date: Date) => date.toISOString().slice(0, 10);
const dateOf = (day: string) => new Date(`${day}T00:00Z`);
const plusDays = (day: string, days: number) => {
    const date = dateOf(day);
    date.setUTCDate(date.getUTCDate() + days);
    return dayOf(date);
};
/** The same day of another month, or the last one of a month that is too short. */
const plusMonths = (day: string, months: number) => {
    const date = dateOf(`${day.slice(0, 7)}-01`);
    date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
    date.setUTCDate(Math.min(Number(day.slice(8)), date.getUTCDate()));
    return dayOf(date);
};

/** The days Dataverse can store. Written like this they compare as texts, and a year with more digits begins with a sign. */
const isDay = (day: string) => day >= "1753-01-01" && day <= "9999-12-31";

/** Six weeks always, so the calendar keeps its height from month to month. */
const WEEKS = [0, 1, 2, 3, 4, 5];
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
/** Noon is the same day in nearly every time zone, so the day the user picked is the day they see in Dynamics. */
const NOON = "12:00";
/** The days counted from the run that are one click away; any other is typed. */
const RELATIVE_DAYS = [0, 7, 30, -30];
const relativeText = (days: number) => (days === 0 ? "today" : `today${days > 0 ? "+" : "-"}${String(Math.abs(days))}d`);

interface DateValueProps {
    dateOnly: boolean;
    className: string;
    /** The name of the column. */
    column: string;
    label: string;
    /** Says what can be typed besides a date. */
    hint: string;
    placeholder: string;
    value: string;
    onCommit: (text: string) => void;
    commitOnUnmount?: boolean;
}

/** The button at the end of a box for dates and the calendar it opens. `control` is the box, which the calendar is placed at. */
export function useCalendar({ column, value, dateOnly, onPick }: { column: string } & Pick<CalendarProps, "value" | "dateOnly" | "onPick">) {
    const { calendar: m, withShortcut } = useMessages().fieldValue;
    const button = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    const close = () => setOpen(false);
    const { control, list, placement } = useFloatingList<HTMLSpanElement, HTMLDivElement>(open, close, true);
    const calendar = (
        <>
            <button
                ref={button}
                type="button"
                tabIndex={-1}
                className="value-more nokey"
                aria-label={m.open(column)}
                aria-keyshortcuts="Alt+ArrowDown"
                title={withShortcut(m.open(column))}
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
            >
                <Icon name="calendar" size={14} />
            </button>
            {open && (
                <FloatingPanel list={list} placement={placement} opener={button} label={m.open(column)} className="calendar" onClose={close}>
                    <Calendar
                        value={value}
                        dateOnly={dateOnly}
                        ready={placement !== null}
                        onPick={(text, done) => {
                            onPick(text, done);
                            if (!done) return;
                            close();
                            button.current?.focus();
                        }}
                    />
                </FloatingPanel>
            )}
        </>
    );
    return { control, calendar };
}

/**
 * The value of a date column: a text box, because it also takes relative dates and ranges, with a calendar beside it. The browser's own
 * date input can do neither, and its picker ignores the theme.
 */
export function DateValue({ dateOnly, className, column, label, hint, placeholder, value, onCommit, commitOnUnmount }: DateValueProps) {
    const m = useMessages().fieldValue.calendar;
    const { control, calendar } = useCalendar({ column, value, dateOnly, onPick: onCommit });
    return (
        <ValueBox
            ref={control}
            className={className}
            label={label}
            hint={hint}
            placeholder={placeholder}
            typing={m.format}
            value={value}
            // A day alone is enough for a column with a time too.
            onCommit={(text) => onCommit(!dateOnly && /^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T${NOON}` : text)}
            commitOnUnmount={commitOnUnmount}
        >
            {calendar}
        </ValueBox>
    );
}

interface CalendarProps {
    value: string;
    dateOnly: boolean;
    /** True once the panel stands where it belongs and can take the focus. */
    ready: boolean;
    /** `done` is false while there may be more to choose: the time of the day that was picked. */
    onPick: (text: string, done: boolean) => void;
}

/** One month to pick a day from: with the mouse, or with the arrows, Page Up and Page Down (a month), Home and End (the week) and Enter. */
function Calendar({ value, dateOnly, ready, onPick }: CalendarProps) {
    const m = useMessages().fieldValue.calendar;
    const [today] = useState(() => dayOf(new Date()));
    const relative = isRelativeDate(value);
    const moment = relative ? resolveRelativeDate(value, new Date(), dateOnly) : /^\d{4}-\d{2}-\d{2}(T|$)/.test(value) && isRealDate(value) ? value : null;
    const picked = moment !== null && isDay(moment.slice(0, 10)) ? moment.slice(0, 10) : null;
    const time = (!relative && moment?.slice(11)) || NOON;
    /** The day the keyboard is on; the calendar shows its month. */
    const [active, setActive] = useState(picked ?? today);
    const goTo = (day: string) => {
        if (isDay(day)) setActive(day);
    };
    /** Only the keys move the focus along: the buttons for the months keep it. */
    const focusDay = useRef(true);
    const grid = useRef<HTMLTableElement>(null);
    useEffect(() => {
        if (!ready || !focusDay.current) return;
        focusDay.current = false;
        grid.current?.querySelector<HTMLElement>('button[tabindex="0"]')?.focus({ preventScroll: true });
    }, [ready, active]);

    const first = `${active.slice(0, 7)}-01`;
    const weekdayOf = (day: string) => (dateOf(day).getUTCDay() - m.firstWeekday + 7) % 7;
    const start = plusDays(first, -weekdayOf(first));
    const pick = (day: string) => {
        setActive(day);
        onPick(dateOnly ? day : `${day}T${time}`, dateOnly);
    };

    const onKeyDown = (event: KeyboardEvent) => {
        const moves: Record<string, () => string> = {
            ArrowLeft: () => plusDays(active, -1),
            ArrowRight: () => plusDays(active, 1),
            ArrowUp: () => plusDays(active, -7),
            ArrowDown: () => plusDays(active, 7),
            PageUp: () => plusMonths(active, -1),
            PageDown: () => plusMonths(active, 1),
            Home: () => plusDays(active, -weekdayOf(active)),
            End: () => plusDays(active, 6 - weekdayOf(active)),
        };
        const move = moves[event.key];
        if (!move) return;
        event.preventDefault();
        focusDay.current = true;
        goTo(move());
    };

    return (
        <>
            <div className="calendar-head">
                <strong aria-live="polite">{m.month(dateOf(first))}</strong>
                <button
                    type="button"
                    className="icon-btn previous"
                    aria-label={m.previousMonth}
                    title={m.previousMonth}
                    onClick={() => goTo(plusMonths(active, -1))}
                >
                    <Icon name="chevron" size={14} />
                </button>
                <button type="button" className="icon-btn" aria-label={m.nextMonth} title={m.nextMonth} onClick={() => goTo(plusMonths(active, 1))}>
                    <Icon name="chevron" size={14} />
                </button>
            </div>
            <table ref={grid} onKeyDown={onKeyDown}>
                <thead>
                    <tr>
                        {WEEKDAYS.map((i) => (
                            <th key={i} scope="col">
                                {m.weekday(dateOf(plusDays(start, i)))}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {WEEKS.map((week) => (
                        <tr key={week}>
                            {WEEKDAYS.map((i) => {
                                const day = plusDays(start, week * 7 + i);
                                if (!isDay(day)) return <td key={i} />;
                                return (
                                    <td key={i}>
                                        <button
                                            type="button"
                                            className={day.startsWith(active.slice(0, 7)) ? undefined : "other-month"}
                                            tabIndex={day === active ? 0 : -1}
                                            aria-label={m.day(dateOf(day))}
                                            aria-pressed={day === picked}
                                            aria-current={day === today ? "date" : undefined}
                                            onClick={() => pick(day)}
                                        >
                                            {Number(day.slice(8))}
                                        </button>
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
            {!dateOnly && (
                <label className="calendar-time">
                    <span>{m.time}</span>
                    {/* With a time, a day counted from the run would become a fixed one. */}
                    <DraftInput
                        commitOnUnmount
                        type="time"
                        className="field-input"
                        disabled={relative}
                        value={relative ? "" : time}
                        onCommit={(text) => text && onPick(`${picked ?? active}T${text}`, false)}
                    />
                </label>
            )}
            <div className="calendar-relative" role="group" aria-label={m.relative}>
                <p>{m.relative}</p>
                {RELATIVE_DAYS.map((days) => (
                    <button
                        key={days}
                        type="button"
                        className="chip"
                        aria-pressed={value === relativeText(days)}
                        onClick={() => onPick(relativeText(days), true)}
                    >
                        {m.relativeDays(days)}
                    </button>
                ))}
            </div>
        </>
    );
}
