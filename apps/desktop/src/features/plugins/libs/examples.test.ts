import { lintSkill } from "@may-o/agent/protocol"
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

    // Las oficiales son el modelo a seguir: formato v2 sin avisos.
    it(`${file} sigue el formato v2 de skills`, () => {
      const result = parseManifest(readFileSync(join(EXAMPLES, file), "utf8"))
      if (!("manifest" in result)) return
      const warnings = result.manifest.skills.flatMap((skill) =>
        lintSkill({
          name: skill.name,
          description: skill.description,
          body: skill.instructions,
          files: skill.files.map((item) => item.path)
        }).map((warning) => `${skill.name}: ${warning}`)
      )
      expect(warnings).toEqual([])
    })
  }
})
