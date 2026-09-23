import nextVitals from "eslint-config-next/core-web-vitals"
import nextTs from "eslint-config-next/typescript"
import prettier from "eslint-config-prettier/flat"
import { defineConfig, globalIgnores } from "eslint/config"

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
