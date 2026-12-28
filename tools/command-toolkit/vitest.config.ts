import { defineConfig } from "vitest/config";

/** A whole way through the tool takes some seconds, and longer on a busy computer. GitHub needs up to one and a half times as long for the same tests. */
const SLOW_COMPUTER = 20_000;

export default defineConfig({
    test: {
        projects: [
            {
                extends: "./vite.config.ts",
                test: {
                    name: "core",
                    include: ["tests/integration/**/*.test.ts", "tests/properties/**/*.test.ts", "tests/contract/fake.contract.test.ts"],
                    environment: "node",
                    testTimeout: SLOW_COMPUTER,
                },
            },
            {
                extends: "./vite.config.ts",
                test: {
                    name: "ui",
                    include: ["tests/ui/**/*.test.tsx", "tests/helper/**/*.test.ts"],
                    environment: "jsdom",
                    setupFiles: ["tests/support/uiSetup.ts"],
                    testTimeout: SLOW_COMPUTER,
                },
            },
            {
                extends: "./vite.config.ts",
                test: { name: "live", include: ["tests/contract/live.contract.test.ts"], environment: "node", testTimeout: 60_000 },
            },
        ],
    },
});
