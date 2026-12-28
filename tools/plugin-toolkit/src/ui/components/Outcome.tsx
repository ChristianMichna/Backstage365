/** How a run has ended. */
import type { ReactNode, Ref } from "react";

interface Props {
    tone: "idle" | "busy" | "good" | "bad" | "warn";
    title: string;
    /** To put the focus there, when what had it is gone. */
    titleRef?: Ref<HTMLHeadingElement>;
    children?: ReactNode;
    /** What the user can do from here. */
    actions?: ReactNode;
}

export const Outcome = ({ tone, title, titleRef, children, actions }: Props) => (
    <div className="outcome">
        <div className="outcome-text" role="status">
            <span className={`light ${tone}`} />
            <div>
                <h2 ref={titleRef} tabIndex={titleRef ? -1 : undefined}>
                    {title}
                </h2>
                {children}
            </div>
        </div>
        {actions && <div className="line wrap">{actions}</div>}
    </div>
);
