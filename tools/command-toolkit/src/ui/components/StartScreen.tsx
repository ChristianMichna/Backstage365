/** The way to a ribbon: solution, table, place. The bar at the very top needs no table. */
import { useState } from "react";
import type { Loadable, RibbonState } from "../../app/ribbonStore";
import { BAR_LOCATIONS, type BarLocation } from "../../core/ribbon/location";
import { isWholeApp, WHOLE_APP } from "../../core/ribbon/wholeApp";
import type { TableState } from "../../app/tableStore";
import type { Solution, Table } from "../../core/solutions";
import { useMessages } from "../i18n";
import { AddTable } from "./AddTable";
import { Icon } from "./Icon";
import { LoadState } from "./LoadState";
import { PickList } from "./PickList";

const rowsOf = <T,>(loadable: Loadable<T[]>): T[] => (loadable.status === "ready" ? loadable.value : []);

/** The unique name of the solution that has all tables of an environment. */
const EVERYTHING = "Default";

interface Props {
    state: RibbonState;
    tables: TableState;
    onAddTable: (solution: Solution, table: Table) => Promise<boolean>;
    onOpen: (table: Table, location: BarLocation) => void;
}

export function StartScreen({ state, tables: tableStore, onAddTable, onOpen }: Props) {
    const m = useMessages();
    const [picked, setPicked] = useState<Table | null>(state.table && !isWholeApp(state.table.name) ? state.table : null);
    /** "back": the user has just come back from adding a table. */
    const [mode, setMode] = useState<"pick" | "add" | "back">("pick");
    const { solution, solutions, tables } = state;
    // The one from before is out of sight while the user adds another one.
    const chosen = mode === "add" ? null : picked;
    return (
        <main className="start">
            <h1>{m.start.title}</h1>
            <div className="panel start-columns">
                <PickList
                    title={m.start.solutions}
                    search={m.start.findSolution}
                    entries={rowsOf(solutions).map((each) => ({
                        key: each.id,
                        name: each.displayName,
                        technicalName: each.name,
                        selected: each.id === solution?.id,
                        pick: () => {
                            setPicked(null);
                            setMode("pick");
                            // Only where the user could see that it failed.
                            if (mode === "add" && tableStore.adding?.solution === solution?.id) tableStore.dismiss();
                            void state.selectSolution(each);
                        },
                    }))}
                >
                    <LoadState of={solutions} onRetry={() => void state.loadSolutions()} />
                </PickList>
                {solution && mode === "add" ? (
                    <AddTable
                        key={solution.id}
                        solution={solution}
                        tables={tableStore}
                        onAdd={(table) => onAddTable(solution, table)}
                        onLeave={(added) => {
                            if (added) setPicked(added);
                            setMode("back");
                            if (added || tableStore.adding?.solution !== solution.id) return;
                            // It may have arrived after all.
                            tableStore.dismiss();
                            void state.selectSolution(solution);
                        }}
                    />
                ) : (
                    <PickList
                        key={`${solution?.id}|${mode}`}
                        isFresh={mode === "back"}
                        title={m.start.tables}
                        footer={
                            solution &&
                            tables.status === "ready" &&
                            solution.name !== EVERYTHING && (
                                <button type="button" className="button" onClick={() => setMode("add")}>
                                    <Icon name="plus" />
                                    {m.addTable.open}
                                </button>
                            )
                        }
                        search={m.start.findTable}
                        entries={rowsOf(tables).map((each) => ({
                            key: each.name,
                            name: each.displayName,
                            technicalName: each.name,
                            selected: each.name === picked?.name,
                            pick: () => setPicked(each),
                        }))}
                    >
                        {tables.status === "ready" && !tables.value.length && <p className="hint">{m.start.noTables}</p>}
                        {solution ? (
                            <LoadState of={tables} onRetry={() => void state.selectSolution(solution)} />
                        ) : (
                            <p className="hint">{m.start.pickSolution}</p>
                        )}
                    </PickList>
                )}
                <div className="start-column">
                    <section aria-label={m.start.place}>
                        <h2>{m.start.place}</h2>
                        <p className="hint">{chosen ? m.start.placeHint : m.start.pickTable}</p>
                        {BAR_LOCATIONS.map((location) => (
                            <PlaceButton key={location} location={location} onOpen={chosen && (() => onOpen(chosen, location))} />
                        ))}
                    </section>
                    <section aria-label={m.start.withoutTable}>
                        <h2>{m.start.withoutTable}</h2>
                        <PlaceButton location="top" onOpen={solution && mode !== "add" ? () => onOpen(WHOLE_APP, "top") : null} />
                    </section>
                </div>
            </div>
        </main>
    );
}

/** @param props.onOpen Null while something else has to be chosen first. */
function PlaceButton({ location, onOpen }: { location: BarLocation; onOpen: (() => void) | null }) {
    const { name, hint } = useMessages().places[location];
    return (
        <button type="button" className="row place" disabled={!onOpen} onClick={() => onOpen?.()}>
            <Icon name={location} size={18} />
            <span className="row-text">
                <span>{name}</span>
                <span className="secondary">{hint}</span>
            </span>
        </button>
    );
}
