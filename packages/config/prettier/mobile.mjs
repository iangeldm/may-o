/** Expo / React Native (apps/mobile). */
import { base } from "./base.mjs"

export default {
  ...base,
  importOrder: [
    "^react$",
    "^react-native$",
    "^react/(.*)$",
    "<THIRD_PARTY_MODULES>",
    "^@/(.*)$",
    "^[./]"
  ]
}
