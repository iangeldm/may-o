import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { parseManifest } from "./manifest"

const EXAMPLES = join(process.cwd(), "plugins", "examples")

describe("plugins/examples", () => {
  for (const file of readdirSync(EXAMPLES)) {
    it(`${file} es un manifiesto válido`, () => {
      const result = parseManifest(readFileSync(join(EXAMPLES, file), "utf8"))
      expect("errors" in result ? result.errors : []).toEqual([])
    })
  }
})
