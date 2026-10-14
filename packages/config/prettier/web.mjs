/**
 * Next + Tailwind (apps/web, apps/desktop). Cada app agrega su
 * `tailwindStylesheet` (la ruta es relativa a su prettier.config.mjs).
 */
import { base } from "./base.mjs"

export default {
  ...base,
  plugins: [...base.plugins, "prettier-plugin-tailwindcss"],
  importOrder: [
    "^react$",
    "^react/(.*)$",
    "^next$",
    "^next/(.*)$",
    "<THIRD_PARTY_MODULES>",
    "^@/(.*)$",
    "^(?!.*\.css$)[./]",
    "^.+\.css$"
  ]
}
