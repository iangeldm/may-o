import js from "@eslint/js"
import prettier from "eslint-config-prettier/flat"
import { defineConfig, globalIgnores } from "eslint/config"
import globals from "globals"
import tseslint from "typescript-eslint"

/*
 * Las capas solo miran hacia abajo: routes → controllers → services → models.
 * Un model no conoce Express, un service no conoce req/res y libs no importa
 * ninguna capa. Ver AGENTS.md.
 */
const LAYERS = {
  "src/libs/**": [
    "@/routes",
    "@/controllers",
    "@/services",
    "@/models",
    "@/middlewares"
  ],
  "src/models/**": [
    "@/routes",
    "@/controllers",
    "@/services",
    "@/middlewares",
    "express"
  ],
  "src/services/**": ["@/routes", "@/controllers", "@/middlewares", "express"],
  "src/controllers/**": ["@/routes", "@/models"]
}

const layerRules = Object.entries(LAYERS).map(([files, blocked]) => ({
  files: [files],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: blocked.map((group) => ({
          group: [group, `${group}/**`],
          message:
            "Respeta las capas: routes → controllers → services → models."
        }))
      }
    ]
  }
}))

export default defineConfig([
  globalIgnores([
    "dist/**",
    ".vercel/**",
    "coverage/**",
    "src/types/database.types.ts"
  ]),
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }
      ],
      "no-console": "error"
    }
  },
  ...layerRules,
  prettier
])
