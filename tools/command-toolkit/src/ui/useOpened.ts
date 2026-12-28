/** A button of Microsoft the user has opened, as the own version its first change makes of it. Until then the draft knows nothing about it. */
import { useMemo } from "react";
import { draftOf, type RibbonState } from "../app/ribbonStore";
import { ownVersions } from "../core/ribbon/movingOriginals";
import { ownChains, type Chain } from "../core/ribbon/ownChains";
import type { OwnRibbon } from "../core/ribbon/ownRibbon";
import { barWithDraft } from "./workspace";

interface Opened {
    /** The draft with the own version. */
    ribbon: OwnRibbon;
    chain: Chain;
    /** The own chains with this one among them, in the order of the bar. */
    all: Chain[];
}

const isSame = ({ button }: Chain, other: Chain) => button.id === other.button.id && button.action === other.button.action;

/**
 * @param id Null while none is open.
 * @param ownOnes The chains of the draft.
 */
export function useOpened(state: RibbonState, id: string | null, ownOnes: Chain[]): Opened | null {
    const { own, edits, bar, originals, location, withCustomized } = state;
    const draft = draftOf({ own, edits });
    return useMemo(() => {
        const ribbon = draft && id !== null ? withCustomized(id) : null;
        if (!ribbon) return null;
        const isVersion = ownVersions(ribbon);
        // A menu brings its entries along, and those are not open.
        const chains = ownChains(ribbon, barWithDraft({ own, bar, originals, location }, ribbon));
        const chain = chains.find(({ button }) => button.id === id && isVersion(button));
        return chain ? { ribbon, chain, all: chains.flatMap((each) => (each === chain ? [chain] : ownOnes.filter((other) => isSame(each, other)))) } : null;
    }, [draft, id, withCustomized, own, bar, originals, location, ownOnes]);
}
