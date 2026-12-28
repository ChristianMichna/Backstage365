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
    /** The chains of the draft with this one among them, at its place in the bar. */
    all: Chain[];
}

/**
 * @param id Null while none is open.
 * @param ownOnes The chains of the draft.
 */
export function useOpened(state: RibbonState, id: string | null, ownOnes: Chain[]): Opened | null {
    const { own, edits, bar, originals, location, surroundings, withCustomized } = state;
    const draft = draftOf({ own, edits });
    return useMemo(() => {
        // Until the surroundings are known, nothing about a command can change.
        const ribbon = draft && surroundings && id !== null ? withCustomized(id) : null;
        if (!ribbon) return null;
        const isVersion = ownVersions(ribbon);
        const chains = ownChains(ribbon, barWithDraft({ own, bar, originals, location }, ribbon));
        const chain = chains.find(({ button }) => button.id === id && isVersion(button));
        if (!chain) return null;
        // In the copy of a menu its entries are other parts than in the draft, so only the ids tell which own chain comes next.
        const following = chains.slice(chains.indexOf(chain) + 1).map(({ button }) => button);
        const next = following.flatMap((each) => ownOnes.filter(({ button }) => button.id === each.id && button.location === each.location))[0];
        const place = next ? ownOnes.indexOf(next) : ownOnes.length;
        return { ribbon, chain, all: [...ownOnes.slice(0, place), chain, ...ownOnes.slice(place)] };
    }, [draft, id, withCustomized, surroundings, own, bar, originals, location, ownOnes]);
}
