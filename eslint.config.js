// @ts-check
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

/** For the scripts all tools share. Every tool has settings of its own. */
export default defineConfig({ ignores: ["tools", "docs", ".claude", ".agents"] }, js.configs.recommended, ...tseslint.configs.strictTypeChecked, {
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname }, globals: { ...globals.node } },
    rules: { "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }], "@typescript-eslint/no-non-null-assertion": "off" },
});
