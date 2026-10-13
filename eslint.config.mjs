import nextVitals from "eslint-config-next/core-web-vitals"
import nextTs from "eslint-config-next/typescript"
import prettier from "eslint-config-prettier/flat"
import { defineConfig, globalIgnores } from "eslint/config"
import { readdirSync } from "node:fs"

/*
 * Una feature usa otra solo por su puerta: @/features/<x>, @/features/<x>/server
 * o una acción (@/features/<x>/actions/...). La base no importa features.
 * Ver docs/arquitectura.md.
 */
const FEATURES = readdirSync("src/features")
const USE_THE_DOOR =
  "Importa otra feature por su puerta: @/features/<x>, @/features/<x>/server o una acción."

const featureRules = FEATURES.map((feature) => ({
  files: [`src/features/${feature}/**`],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          {
            regex: `^@/features/(?!${feature}/)[^/]+/(?!server$|actions/).+`,
            message: USE_THE_DOOR
          }
        ]
      }
    ]
  }
}))

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  // Componentes generados (shadcn / AI Elements): vienen de sus registros y
  // usan patrones que las reglas del React Compiler marcan. Nuestro código
  // (src/features, app) sigue con las reglas completas.
  {
    files: ["src/components/ui/**", "src/components/ai-elements/**"],
    rules: {
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/refs": "off",
      "react-hooks/immutability": "off",
      "@next/next/no-img-element": "off",
      "@typescript-eslint/no-unused-vars": "off"
    }
  },
  ...featureRules,
  {
    files: [
      "src/components/**",
      "src/libs/**",
      "src/hooks/**",
      "src/config/**",
      "src/types/**"
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^@/features",
              message: "La base no importa features."
            }
          ]
        }
      ]
    }
  },
  // El motor del agente (src/agent) no sabe qué cara lo usa: ni Next, ni
  // React, ni Electron, ni features. Ver mayo-agent-plan.md §14.
  {
    files: ["src/agent/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(next|react|react-dom|electron|server-only)(/|$)",
              message: "El motor no importa caras (Next, React, Electron)."
            },
            {
              regex: "^@/(features|components|hooks)(/|$)",
              message: "El motor no importa features ni componentes."
            }
          ]
        }
      ]
    }
  },
  {
    files: ["app/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^@/features/[^/]+/(?!server$|actions/).+",
              message: USE_THE_DOOR
            }
          ]
        }
      ]
    }
  },
  // Los scripts de electron-builder son CommonJS (afterPack los carga con require).
  {
    files: ["**/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" }
  },
  // Las pruebas e2e: el `use` de los fixtures de Playwright no es el hook de React.
  {
    files: ["e2e/**"],
    rules: { "react-hooks/rules-of-hooks": "off" }
  },
  globalIgnores([
    "test-results/**",
    ".next/**",
    "dist-electron/**",
    "release/**",
    "out/**",
    "build/**",
    "vendor/**",
    "public/ort/**",
    "next-env.d.ts",
    ".claude/**",
    ".agents/**",
    ".impeccable/**"
  ])
])

export default eslintConfig
