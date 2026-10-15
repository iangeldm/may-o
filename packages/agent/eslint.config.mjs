import js from "@eslint/js"
import prettier from "eslint-config-prettier/flat"
import { defineConfig, globalIgnores } from "eslint/config"
import tseslint from "typescript-eslint"

/*
 * Las reglas de AGENTS.md: el motor no importa caras; el protocolo y
 * /commands no importan nada de Node (se usan también en el navegador). architecture.test.ts
 * revisa lo mismo resolviendo los imports relativos.
 */
const FACES = {
  regex: "^(next|react|react-dom|electron|server-only|express)(/|$)",
  message: "El motor no importa caras (Next, React, Electron, Express)."
}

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
    files: ["src/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [FACES] }]
    }
  },
  {
    files: [
      "src/protocol/**",
      "src/commands.ts",
      "src/permissions/command-*.ts"
    ],
    ignores: ["src/protocol/wire.ts", "**/*.test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            FACES,
            {
              regex: "^(node:|@may-o/agent)|^\\.\\./(?!protocol)",
              message:
                "El protocolo y /commands corren también en el navegador: sin Node ni el resto del motor."
            }
          ]
        }
      ]
    }
  },
  globalIgnores([
    "node_modules/**",
    "coverage/**",
    // Carpetas temporales de format.test.ts y lsp.test.ts.
    ".format-test-*/**",
    ".lsp-test-*/**"
  ])
])
