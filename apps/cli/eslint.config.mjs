import js from "@eslint/js"
import prettier from "eslint-config-prettier/flat"
import { defineConfig, globalIgnores } from "eslint/config"
import tseslint from "typescript-eslint"

export default defineConfig([
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }
      ]
    }
  },
  {
    // La TUI solo dibuja: hablar con el motor o el modelo pasa por src/*.ts.
    files: ["src/tui/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^@ai-sdk/|^@openrouter/",
              message: "Los modelos se crean en src/models.ts."
            }
          ]
        }
      ]
    }
  },
  {
    files: ["scripts/**"],
    languageOptions: { globals: { process: "readonly", console: "readonly" } }
  },
  globalIgnores(["node_modules/**", "coverage/**", "dist/**"])
])
