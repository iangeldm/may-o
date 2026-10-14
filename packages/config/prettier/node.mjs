/** Node sin UI web (packages/agent, apps/cli). */
import { base } from "./base.mjs"

export default {
  ...base,
  importOrder: ["<THIRD_PARTY_MODULES>", "^@may-o/(.*)$", "^[./]"]
}
