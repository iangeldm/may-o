/*
 * Las notas de versión salen del CHANGELOG.md del repo (Keep a Changelog):
 * cada `## [x.y.z] - fecha` es una versión. Tras actualizar, «Novedades»
 * muestra las que hay entre la que tenías y la nueva.
 */

export interface ReleaseNotes {
  version: string
  /** AAAA-MM-DD, si la tiene. */
  date: string
  /** El Markdown de esa versión, sin su título. */
  body: string
}

const HEADING = /^## \[([^\]]+)\](?:\s*-\s*(\d{4}-\d{2}-\d{2}))?\s*$/

/** Todas las versiones publicadas, de la más nueva a la más vieja. */
export function parseChangelog(markdown: string): ReleaseNotes[] {
  const releases: ReleaseNotes[] = []
  let current: ReleaseNotes | null = null
  let lines: string[] = []
  const close = () => {
    if (current) releases.push({ ...current, body: lines.join("\n").trim() })
  }
  for (const line of markdown.split(/\r?\n/)) {
    const match = HEADING.exec(line)
    if (match) {
      close()
      lines = []
      // Lo que aún no salió no es una nota de versión.
      current =
        match[1].toLowerCase() === "unreleased"
          ? null
          : { version: match[1], date: match[2] ?? "", body: "" }
      continue
    }
    if (current) lines.push(line)
  }
  close()
  return releases
}

/**
 * Las versiones después de `from` y hasta `to` incluida (saltar de la 0.3 a la
 * 0.5 muestra la 0.4 y la 0.5). Sin `from`: solo `to`.
 */
export function notesBetween(
  releases: ReleaseNotes[],
  from: string,
  to: string
): ReleaseNotes[] {
  return releases.filter(
    (release) =>
      compareVersions(release.version, to) <= 0 &&
      (from
        ? compareVersions(release.version, from) > 0
        : release.version === to)
  )
}

/** Compara "0.10.0" con "0.9.2" por números (negativo si `a` es más vieja). */
export function compareVersions(a: string, b: string): number {
  const left = a.split(/[.-]/).map((part) => Number.parseInt(part, 10) || 0)
  const right = b.split(/[.-]/).map((part) => Number.parseInt(part, 10) || 0)
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}
