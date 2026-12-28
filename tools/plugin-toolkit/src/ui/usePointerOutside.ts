import { useEffect, type RefObject } from "react";

/** Tells when the user presses anywhere else, for what lies over the rest of the window. */
export function usePointerOutside(of: RefObject<HTMLElement | null>, isOpen: boolean, onOutside: () => void): void {
    useEffect(() => {
        if (!isOpen) return;
        const onPointerDown = ({ target }: PointerEvent) => {
            if (target instanceof Node && !of.current?.contains(target)) onOutside();
        };
        document.addEventListener("pointerdown", onPointerDown);
        return () => document.removeEventListener("pointerdown", onPointerDown);
    });
}
