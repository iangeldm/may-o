import nextVitals from "eslint-config-next/core-web-vitals"
import nextTs from "eslint-config-next/typescript"
import prettier from "eslint-config-prettier/flat"
import { defineConfig, globalIgnores } from "eslint/config"
import { readdirSync } from "node:fs"

/*
 * Cómo se conectan las features (ver docs/arquitectura.md):
 * - una feature solo importa su carpeta y la base (src/components, libs,
 *   hooks, config, types);
 * - la base no importa features ni conectores;
 * - solo src/connectors y app/ unen features, y solo por sus puertas:
 *   `@/features/x` o `@/features/x/server`.
 */
const FEATURES = readdirSync("src/features")
const USE_A_CONNECTOR =
  "Una feature no importa otra: únelas con un conector (src/connectors)."
const USE_THE_DOOR =
  "Importa la feature por su puerta: @/features/<x> o @/features/<x>/server."

const featureRules = FEATURES.map((feature) => ({
  files: [`src/features/${feature}/**`],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          {
            regex: `^@/features/(?!${feature}(/|$))`,
            message: USE_A_CONNECTOR
          },
          { regex: "^@/connectors", message: USE_A_CONNECTOR }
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
              regex: "^@/(features|connectors)",
              message: "La base no importa features ni conectores."
            }
          ]
        }
      ]
    }
  },
  {
    files: ["src/connectors/**", "app/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^@/features/[^/]+/(?!server$).+",
              message: USE_THE_DOOR
            }
          ]
        }
      ]
    }
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".claude/**",
    ".agents/**",
    ".impeccable/**"
  ])
])

export default eslintConfig
