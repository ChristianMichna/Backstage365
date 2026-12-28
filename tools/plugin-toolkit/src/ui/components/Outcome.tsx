/** How a run has ended. */
import type { ReactNode } from "react";

interface Props {
    tone: "idle" | "busy" | "good" | "bad" | "warn";
    title: string;
    children?: ReactNode;
    /** What the user can do from here. */
    actions?: ReactNode;
}

export const Outcome = ({ tone, title, children, actions }: Props) => (
    <div className="outcome">
        <div className="outcome-text" role="status">
            <span className={`light ${tone}`} />
            <div>
                <h2>{title}</h2>
                {children}
            </div>
        </div>
        {actions && <div className="line wrap">{actions}</div>}
    </div>
);
