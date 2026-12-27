/** Where the column list stands beside its card, and how far a new card may push the view while the list is open. */
import { describe, expect, it } from "vitest";
import { listPlace, panWithList } from "../../src/ui/canvas/columnListPlace";

const room = { width: 1280, height: 800 };

describe("the place of the column list", () => {
    it("is right of the card, or left of it where the window ends, and always inside the window", () => {
        expect(listPlace({ left: 400, right: 700, top: 200 }, room)).toEqual({ left: 712, top: 200 });
        expect(listPlace({ left: 700, right: 1000, top: 200 }, room)).toEqual({ left: 348, top: 200 });
        expect(listPlace({ left: 100, right: 1200, top: 700 }, room)).toEqual({ left: 8, top: 332 });
    });

    it("stays on its side of the card when the view moves to show a new card", () => {
        const card = { right: 790 };
        // The whole way would bring the list to the other side, on top of the new card.
        expect(panWithList(217, card, room.width)).toBe(130);
        expect(listPlace({ left: 490 + 130, right: 790 + 130, top: 200 }, room).left).toBe(932);
        expect(panWithList(60, card, room.width)).toBe(60);
        expect(panWithList(-60, card, room.width)).toBe(-60);
        // Already left of the card: nothing to keep.
        expect(panWithList(50, { right: 1100 }, room.width)).toBe(50);
    });
});
