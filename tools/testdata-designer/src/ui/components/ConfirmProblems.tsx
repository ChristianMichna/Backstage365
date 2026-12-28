import { Icon } from "./Icon";

interface ConfirmProblemsProps {
    heading: string;
    /** One per card and problem; without any, nothing is shown. */
    lines: ReadonlyArray<{ key: string; text: string }>;
}

/** What keeps a run from being started or continued, in its confirmation. */
export function ConfirmProblems({ heading, lines }: ConfirmProblemsProps) {
    if (lines.length === 0) return null;
    return (
        <div className="confirm-warning confirm-automation blocks" role="alert">
            <Icon name="alert" size={14} />
            <div>
                <p>{heading}</p>
                <ul>
                    {lines.map(({ key, text }) => (
                        <li key={key}>{text}</li>
                    ))}
                </ul>
            </div>
        </div>
    );
}
