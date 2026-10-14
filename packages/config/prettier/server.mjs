/** Express (apps/server). */
import { base } from "./base.mjs"

const {
  jsxSingleQuote,
  singleAttributePerLine,
  htmlWhitespaceSensitivity,
  vueIndentScriptAndStyle,
  insertPragma,
  requirePragma,
  ...rest
} = base

export default {
  ...rest,
  importOrder: ["^node:(.*)$", "<THIRD_PARTY_MODULES>", "^@/(.*)$", "^[./]"]
}
