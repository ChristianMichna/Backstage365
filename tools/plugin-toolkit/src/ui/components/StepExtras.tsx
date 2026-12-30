/** For a class that is registered nowhere: what its step will hand to it besides the change, the images and the unsecure configuration. */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { ChangeStep } from "../../core/change";
import type { ReadImage } from "../../core/code";
import { loadImageColumns, type ImageColumn } from "../../core/columns";
import type { DataverseClient } from "../../core/ports";
import { canHave, IMAGE_TYPES, type ImageMoment, type StepImage, type Trigger } from "../../core/steps";
import { useMessages } from "../i18n";
import { useQuery, type Query } from "../query";
import { Icon } from "./Icon";
import { LoadState } from "./LoadState";
import { Picker, SearchBox } from "./Picker";

const MOMENTS: ImageMoment[] = ["PreImage", "PostImage"];

type Columns = Query<ImageColumn[]>;

/** Enter in a field of the form would start the run. */
const startNothing = (event: KeyboardEvent) => event.key === "Enter" && event.preventDefault();

interface ColumnsProps {
    label: string;
    columns: Columns;
    /** Null for all. */
    picked: string[] | null;
    onPick: (columns: string[] | null) => void;
    onClose: () => void;
}

function ColumnList({ label: title, columns: { answer, askAgain }, picked, onPick, onClose }: ColumnsProps) {
    const m = useMessages();
    const [text, setText] = useState("");
    const list = useRef<HTMLDivElement>(null);
    // The panel would cut the list off where it opens near its lower edge.
    useEffect(() => {
        if (answer.status === "ready") list.current?.closest(".search")?.scrollIntoView({ block: "nearest" });
    }, [answer.status]);
    const wanted = text.trim().toLowerCase();
    const found = answer.status === "ready" ? answer.value.filter((each) => each.name.includes(wanted) || each.label.toLowerCase().includes(wanted)) : [];
    const toggle = (name: string, isOn: boolean) => {
        const now = isOn ? [...(picked ?? []), name].sort() : (picked ?? []).filter((each) => each !== name);
        onPick(now.length ? now : null);
    };
    return (
        <SearchBox label={title} placeholder={m.step.searchColumn} text={text} onText={setText} onClose={onClose}>
            <LoadState of={answer} onRetry={askAgain} />
            {answer.status === "ready" && !found.length && <p className="hint">{m.records.nothing}</p>}
            <div className="found" ref={list}>
                {!wanted && answer.status === "ready" && (
                    <label className="row line">
                        <input type="checkbox" checked={picked === null} onChange={() => onPick(null)} onKeyDown={startNothing} />
                        {m.images.allColumns}
                    </label>
                )}
                {found.map(({ name, label }) => (
                    <label key={name} className="row line">
                        <input
                            type="checkbox"
                            aria-label={`${label} (${name})`}
                            checked={picked?.includes(name) ?? false}
                            onChange={({ target }) => toggle(name, target.checked)}
                            onKeyDown={startNothing}
                        />
                        <span className="row-text">
                            <span>{label}</span>
                            <span className="technical">{name}</span>
                        </span>
                    </label>
                ))}
            </div>
        </SearchBox>
    );
}

interface ImageProps {
    image: StepImage;
    columns: Columns;
    /** Another image before it already has its name. */
    isTaken: boolean;
    onChange: (image: StepImage) => void;
    onRemove: () => void;
}

function Image({ image, columns, isTaken, onChange, onRemove }: ImageProps) {
    const m = useMessages().images;
    const id = useId();
    const moment = IMAGE_TYPES[image.type];
    const problem = !image.alias.trim() ? m.nameIt : isTaken ? m.nameTaken(moment) : null;
    return (
        <div className="image" role="group" aria-label={m.group(moment, image.alias)}>
            <span>{moment}</span>
            <input
                className="field"
                aria-label={m.name(moment)}
                aria-invalid={problem !== null}
                aria-describedby={problem ? id : undefined}
                value={image.alias}
                onChange={({ target }) => onChange({ ...image, alias: target.value })}
                onKeyDown={startNothing}
            />
            <button type="button" className="button bare" aria-label={m.remove(moment, image.alias)} title={m.remove(moment, image.alias)} onClick={onRemove}>
                <Icon name="close" />
            </button>
            {problem && (
                <p id={id} className="notice">
                    {problem}
                </p>
            )}
            <Picker label={m.columns(moment)} picked={image.columns?.join(", ") ?? m.allColumns} invitation={m.allColumns} isFloating>
                {(close) => (
                    <ColumnList
                        label={m.columns(moment)}
                        columns={columns}
                        picked={image.columns}
                        onPick={(picked) => onChange({ ...image, columns: picked })}
                        onClose={close}
                    />
                )}
            </Picker>
        </div>
    );
}

interface Props {
    client: DataverseClient;
    step: ChangeStep;
    /** As the user has described it, also with what the message or the stage cannot have now. */
    trigger: Trigger;
    reads: ReadImage[];
    onTrigger: (trigger: Trigger) => void;
}

export function StepExtras({ client, step, trigger, reads, onTrigger }: Props) {
    const m = useMessages().images;
    const id = useId();
    const can = canHave(step);
    const images = trigger.images ?? [];
    const columns = useQuery((table: string) => loadImageColumns(client, table), images.length ? step.table : null);
    const section = useRef<HTMLElement>(null);
    /** The user has just added an image, and may want to name it. */
    const isAdded = useRef(false);
    useEffect(() => {
        if (!isAdded.current) return;
        isAdded.current = false;
        const names = section.current?.querySelectorAll<HTMLInputElement>(".image > input");
        const last = names?.[names.length - 1];
        last?.focus();
        last?.select();
    });
    const setImages = (changed: StepImage[]) => onTrigger({ ...trigger, images: changed });
    const has = (moment: ImageMoment, alias?: string) =>
        images.some(({ type, alias: own }) => (type === 2 || IMAGE_TYPES[type] === moment) && (alias === undefined || own.trim() === alias));
    const add = (moment: ImageMoment, alias: string) => {
        isAdded.current = true;
        setImages([...images, { alias, type: moment === "PreImage" ? 0 : 1, columns: null }]);
    };
    const lacking = reads.filter(({ moment, alias }) => can[moment] && !has(moment, alias));
    return (
        <>
            {(can.PreImage || can.PostImage) && (
                <section ref={section} className="stack tight" role="group" aria-label={m.title}>
                    <h3>{m.title}</h3>
                    {images.map(
                        (image, index) =>
                            (image.type === 2 || can[IMAGE_TYPES[image.type]]) && (
                                <Image
                                    key={index}
                                    image={image}
                                    columns={columns}
                                    isTaken={images.slice(0, index).some((other) => other.type === image.type && other.alias.trim() === image.alias.trim())}
                                    onChange={(changed) => setImages(images.with(index, changed))}
                                    onRemove={() => setImages(images.toSpliced(index, 1))}
                                />
                            ),
                    )}
                    {lacking.map(({ moment, alias }) => (
                        <div key={`${moment} ${alias}`} className="stack tight">
                            <p className="notice">
                                {m.codeReads}{" "}
                                <code>
                                    {moment.replace("Image", "EntityImages")}["{alias}"]
                                </code>
                                , {m.isLacking}
                            </p>
                            <button type="button" className="button" onClick={() => add(moment, alias)}>
                                <Icon name="plus" />
                                {m.addNamed(moment, alias)}
                            </button>
                        </div>
                    ))}
                    {MOMENTS.filter((moment) => can[moment] && !has(moment) && !lacking.some((each) => each.moment === moment)).map((moment) => (
                        <button key={moment} type="button" className="button" onClick={() => add(moment, moment)}>
                            <Icon name="plus" />
                            {m.add(moment)}
                        </button>
                    ))}
                </section>
            )}
            <div className="stack tight">
                <h3>
                    <label htmlFor={id}>{m.configuration}</label>
                </h3>
                <textarea
                    id={id}
                    className="field code"
                    rows={4}
                    placeholder={m.configurationHint}
                    value={trigger.configuration ?? ""}
                    onChange={({ target }) => onTrigger({ ...trigger, configuration: target.value })}
                />
            </div>
        </>
    );
}
