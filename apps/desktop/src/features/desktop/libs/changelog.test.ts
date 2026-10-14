import { describe, expect, it } from "vitest"
import changelog from "../../../../CHANGELOG.md"
import { compareVersions, notesBetween, parseChangelog } from "./changelog"

const SAMPLE = `# Changelog

## [Unreleased]

- Algo sin publicar

## [0.10.0] - 2026-11-01

### Added

- Diez

## [0.9.0] - 2026-10-20

- Nueve

## [0.4.0] - 2026-10-12

- Cuatro
`

describe("parseChangelog", () => {
  it("reads every released version and skips Unreleased", () => {
    const releases = parseChangelog(SAMPLE)
    expect(releases.map((release) => release.version)).toEqual([
      "0.10.0",
      "0.9.0",
      "0.4.0"
    ])
    expect(releases[0]).toMatchObject({ date: "2026-11-01" })
    expect(releases[0].body).toBe("### Added\n\n- Diez")
    expect(SAMPLE).toContain("sin publicar")
    expect(releases.some((r) => r.body.includes("sin publicar"))).toBe(false)
  })

  it("parses the real CHANGELOG", () => {
    const releases = parseChangelog(changelog)
    expect(releases.length).toBeGreaterThan(3)
    expect(releases.find((r) => r.version === "0.4.0")?.body).toContain("macOS")
  })
})

describe("notesBetween", () => {
  const releases = parseChangelog(SAMPLE)

  it("shows every version skipped by the update", () => {
    expect(
      notesBetween(releases, "0.4.0", "0.10.0").map((r) => r.version)
    ).toEqual(["0.10.0", "0.9.0"])
  })

  it("without a previous version shows only the target", () => {
    expect(notesBetween(releases, "", "0.9.0").map((r) => r.version)).toEqual([
      "0.9.0"
    ])
  })
})

describe("compareVersions", () => {
  it("compares numerically", () => {
    expect(compareVersions("0.10.0", "0.9.2")).toBeGreaterThan(0)
    expect(compareVersions("1.0.0", "1.0")).toBe(0)
    expect(compareVersions("0.4.0", "0.5.0")).toBeLessThan(0)
  })
})
