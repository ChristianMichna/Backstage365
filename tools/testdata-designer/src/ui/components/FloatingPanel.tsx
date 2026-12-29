import { useEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { overlayHost } from "../overlayHost";
import type { Placement } from "../useFloatingList";

interface FloatingPanelProps {
    /** From `useFloatingList`, which places the panel and closes it when the user turns to something else. */
    list: RefObject<HTMLDivElement | null>;
    placement: Placement | null;
    /** The button that opened the panel: it gets the focus back. */
    opener: RefObject<HTMLButtonElement | null>;
    label: string;
    className: string;
    onClose: () => void;
    children: ReactNode;
}

/**
 * A small panel that belongs to a value box, such as its calendar. Escape closes it, and so does Tab past its last or first control:
 * the panel is drawn at the end of the window, so the focus goes on from the button that opened it. When the focus goes anywhere else,
 * such as back into the box, the panel closes too, because it no longer gets the keys.
 */
export function FloatingPanel({ list, placement, opener, label, className, onClose, children }: FloatingPanelProps) {
    const latestClose = useRef(onClose);
    useEffect(() => {
        latestClose.current = onClose;
    });
    useEffect(() => {
        const moved = ({ target }: FocusEvent) => {
            if (target instanceof Node && !list.current?.contains(target) && !opener.current?.contains(target)) latestClose.current();
        };
        document.addEventListener("focusin", moved);
        return () => document.removeEventListener("focusin", moved);
    }, [list, opener]);
    const close = () => {
        onClose();
        opener.current?.focus();
    };
    const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
        if (event.key === "Escape") {
            // Only the panel closes, not the dialog or drawer the key would otherwise reach.
            event.stopPropagation();
            event.preventDefault();
            close();
        } else if (event.key === "Tab") {
            const stops = event.currentTarget.querySelectorAll('button:not([tabindex="-1"]), input');
            if (document.activeElement === stops[event.shiftKey ? 0 : stops.length - 1]) close();
        }
    };
    return createPortal(
        <div
            ref={list}
            role="dialog"
            aria-label={label}
            // A press on its texts moves the focus to the panel and not out of the box it belongs to.
            tabIndex={-1}
            data-floating-panel=""
            // "nokey": the keys belong to the panel, not to the card it was opened from.
            className={`${className} nokey`}
            style={placement ?? { visibility: "hidden" }}
            onKeyDown={onKeyDown}
        >
            {children}
        </div>,
        overlayHost(opener.current),
    );
}
