import { expect, test } from "vitest";
import { createPptbLook } from "../../src/adapters/pptb/pptbHost";

test("takes over the look of PPTB, calling it on its host", async () => {
    const utils = {
        look: "dark" as const,
        getCurrentTheme() {
            return Promise.resolve(this.look);
        },
    };
    expect(await createPptbLook(utils)()).toBe("dark");
});
