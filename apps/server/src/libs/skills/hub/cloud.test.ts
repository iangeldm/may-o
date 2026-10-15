import { describe, expect, it } from "vitest"
import { auditHubSkill } from "./audit"
import {
  diffFiles,
  digestFiles,
  hashFiles,
  originRef,
  pinRef,
  readHubInfo,
  slug,
  toCloudSkill
} from "./cloud"
import { type HubDownload, downloadHubSkill, parseHubRef } from "./source"

const SKILL = `---
name: pdf-tools
description: Úsala cuando la persona pida leer o unir PDFs.
license: MIT
---
# PDF

Lee el PDF y resume.`

function download(files: Record<string, string>): HubDownload {
  return {
    name: "pdf-tools",
    files,
    skipped: [],
    origin: {
      kind: "github",
      ref: "dueno/repo/skills/pdf-tools@abc",
      url: "https://github.com/dueno/repo/tree/abc/skills/pdf-tools",
      repo: "dueno/repo",
      path: "skills/pdf-tools",
      commit: "a".repeat(40)
    }
  }
}

describe("toCloudSkill", () => {
  it("deja SKILL.md sin frontmatter como instrucciones y lo demás como archivos", () => {
    const files = { "SKILL.md": SKILL, "reference.md": "Más detalles." }
    const skill = toCloudSkill(
      "pdf-tools",
      download(files),
      auditHubSkill("pdf-tools", files)
    )
    expect(skill.instructions).toBe("# PDF\n\nLee el PDF y resume.")
    expect(skill.description).toBe(
      "Úsala cuando la persona pida leer o unir PDFs."
    )
    expect(skill.files).toEqual([
      { path: "reference.md", content: "Más detalles." }
    ])
  })

  it("rechaza un SKILL.md sin instrucciones", () => {
    const files = { "SKILL.md": "---\nname: x\n---\n" }
    expect(() =>
      toCloudSkill("x", download(files), auditHubSkill("x", files))
    ).toThrow("no trae instrucciones")
  })
})

describe("digestFiles", () => {
  it("no depende del orden y cambia con el contenido", () => {
    const a = digestFiles({ "SKILL.md": "uno", "b.md": "dos" })
    expect(digestFiles({ "b.md": "dos", "SKILL.md": "uno" })).toBe(a)
    expect(digestFiles({ "SKILL.md": "uno", "b.md": "tres" })).not.toBe(a)
  })
})

describe("diffFiles", () => {
  it("dice qué se agregó, cambió y quitó", () => {
    const before = hashFiles({ "SKILL.md": "uno", "viejo.md": "x" })
    expect(diffFiles(before, { "SKILL.md": "dos", "nuevo.md": "y" })).toEqual({
      added: ["nuevo.md"],
      changed: ["SKILL.md"],
      removed: ["viejo.md"]
    })
  })
})

describe("referencias", () => {
  it("fija el commit al instalar y guarda la rama que se pidió", () => {
    const asked = parseHubRef("dueno/repo/skills/pdf-tools@main")
    expect(pinRef(asked, "a".repeat(40))).toMatchObject({ ref: "a".repeat(40) })
    expect(originRef(download({}), asked)).toBe(
      "dueno/repo/skills/pdf-tools@main"
    )
    expect(originRef(download({}), parseHubRef("dueno/repo"))).toBe(
      "dueno/repo/skills/pdf-tools"
    )
  })

  it("slug como en el motor", () => {
    expect(slug("Facturas Mensuales ñ")).toBe("facturas-mensuales-n")
  })

  it("readHubInfo ignora lo que no tiene forma", () => {
    expect(readHubInfo(null)).toBeNull()
    expect(readHubInfo({ ref: "x" })).toBeNull()
    expect(readHubInfo({ ref: "x", digest: "y" })).toMatchObject({ ref: "x" })
  })
})

describe("downloadHubSkill (nube)", () => {
  it("no baja scripts", async () => {
    const fake: typeof fetch = async (input) => {
      const url = String(input)
      if (url.includes("/commits/")) {
        return Response.json({ sha: "a".repeat(40) })
      }
      if (url.includes("/git/trees/")) {
        return Response.json({
          tree: [
            { path: "SKILL.md", type: "blob", size: 10 },
            { path: "scripts/run.py", type: "blob", size: 10 },
            { path: "reference.md", type: "blob", size: 10 }
          ]
        })
      }
      return new Response(url.endsWith("SKILL.md") ? SKILL : "texto")
    }
    const result = await downloadHubSkill(parseHubRef("dueno/pdf-tools"), {
      fetch: fake
    })
    expect(Object.keys(result.files).sort()).toEqual([
      "SKILL.md",
      "reference.md"
    ])
    expect(result.skipped).toEqual([
      {
        path: "scripts/run.py",
        reason: "es un script: en la nube no se ejecuta"
      }
    ])
  })
})
