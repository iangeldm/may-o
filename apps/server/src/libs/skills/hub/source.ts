import { SITE } from "@/config/site"
import { guardedFetch } from "@/libs/net/network-guard"

/*
 * De dónde se baja una skill del hub. agentskills.io define el formato (una
 * carpeta con SKILL.md) pero no tiene registro: las skills viven en repos de
 * GitHub o en una URL directa a un SKILL.md.
 *
 *   dueño/repo                       la única skill del repo (o la lista)
 *   dueño/repo/ruta/a/la-skill       esa carpeta, o la skill con ese nombre
 *   dueño/repo@rama                  en otra rama, etiqueta o commit
 *   https://github.com/d/r/tree/rama/ruta    (o /blob/…/SKILL.md)
 *   https://…/SKILL.md               un solo archivo, sin apoyo
 *
 * Siempre se baja un commit fijo (procedencia): la rama se resuelve a su sha
 * y todos los archivos salen de ese sha.
 *
 * Copia de packages/agent/src/skills/hub/source.ts con tres cambios para la
 * nube: los límites de `SITE.server.skillsHub`, todo pasa por `guardedFetch`
 * (una URL directa no puede apuntar a una red interna) y los scripts no se
 * bajan (aquí nadie los ejecuta).
 */

export type HubRef =
  | { kind: "github"; owner: string; repo: string; path: string; ref?: string }
  | { kind: "url"; url: string }

export interface HubFetchOptions {
  fetch?: typeof fetch
  /** Para la API de GitHub (60 peticiones por hora sin él). Solo va a api.github.com. */
  githubToken?: string
}

/** Una skill encontrada en la fuente, antes de bajarla entera. */
export interface HubCandidate {
  /** Carpeta dentro del repo ("" si el SKILL.md está en la raíz). */
  path: string
  name: string
}

/** Una skill bajada: sus archivos de texto y de dónde salieron. */
export interface HubDownload {
  name: string
  files: Record<string, string>
  /** Lo que no se bajó y por qué (binarios, muy grandes…). */
  skipped: { path: string; reason: string }[]
  origin: HubOrigin
}

export interface HubOrigin {
  kind: HubRef["kind"]
  /** Para mostrar y para volver a bajarla al actualizar. */
  ref: string
  /** La página donde se puede ver (GitHub) o la URL bajada. */
  url: string
  repo?: string
  path?: string
  /** El commit exacto que se bajó. */
  commit?: string
}

export class HubError extends Error {
  override name = "HubError"
}

const LIMITS = SITE.server.skillsHub
const SEGMENT = /^[A-Za-z0-9_.-]+$/
// Solo texto: lo demás (imágenes, binarios, ejecutables compilados) no se baja.
const TEXT_FILE =
  /\.(md|markdown|txt|csv|tsv|json|jsonl|yaml|yml|toml|xml|html|css|sql|py|sh|bash|zsh|ps1|js|mjs|cjs|ts|rb|go|rs|java|php|lua|r|ini|cfg|env\.example)$/i
const TEXT_NAMES = /^(license|licence|notice|readme|changelog)(\.\w+)?$/i
const SCRIPT = /\.(py|sh|bash|zsh|ps1|js|mjs|cjs|ts|rb|go|rs|java|php|lua|r)$/i

/** Entiende lo que escribió la persona. */
export function parseHubRef(input: string): HubRef {
  const text = input.trim().replace(/^github:/i, "")
  if (/^https?:\/\//i.test(text)) {
    const url = new URL(text)
    if (url.hostname === "github.com" || url.hostname === "www.github.com") {
      const [owner, repo, mode, ref, ...rest] = url.pathname
        .split("/")
        .filter(Boolean)
      if (!owner || !repo) throw new HubError(`No entiendo «${input}».`)
      const cleanRepo = repo.replace(/\.git$/, "")
      if (!mode) return { kind: "github", owner, repo: cleanRepo, path: "" }
      if ((mode !== "tree" && mode !== "blob") || !ref) {
        throw new HubError(
          `Usa un enlace a una carpeta del repo (…/tree/rama/ruta), no «${input}».`
        )
      }
      let path = rest.join("/")
      if (mode === "blob") path = path.replace(/\/?SKILL\.md$/i, "")
      return { kind: "github", owner, repo: cleanRepo, path, ref }
    }
    if (url.protocol !== "https:") {
      throw new HubError("Solo bajo skills por https.")
    }
    if (!/\/SKILL\.md$/i.test(url.pathname)) {
      throw new HubError(
        "Una URL directa tiene que apuntar a un SKILL.md (o usa dueño/repo de GitHub)."
      )
    }
    return { kind: "url", url: url.toString() }
  }
  const [location, ref] = text.split("@")
  const [owner, repo, ...rest] = location.split("/").filter(Boolean)
  if (
    !owner ||
    !repo ||
    ![owner, repo, ...rest].every((part) => SEGMENT.test(part)) ||
    rest.includes("..")
  ) {
    throw new HubError(
      `No entiendo «${input}». Escribe dueño/repo, dueño/repo/ruta o una URL.`
    )
  }
  if (ref !== undefined && !/^[\w./-]+$/.test(ref)) {
    throw new HubError(`La rama «${ref}» no es válida.`)
  }
  return {
    kind: "github",
    owner,
    repo: repo.replace(/\.git$/, ""),
    path: rest.join("/"),
    ...(ref && { ref })
  }
}

/** Lo que una referencia significa, en texto (para guardarla y mostrarla). */
export function formatHubRef(ref: HubRef): string {
  if (ref.kind === "url") return ref.url
  const location = [ref.owner, ref.repo, ref.path].filter(Boolean).join("/")
  return ref.ref ? `${location}@${ref.ref}` : location
}

interface GithubTree {
  commit: string
  blobs: { path: string; size: number }[]
}

/** Las skills que hay en la fuente (todas las carpetas con SKILL.md bajo la ruta). */
export async function listHubCandidates(
  ref: HubRef,
  options: HubFetchOptions = {}
): Promise<HubCandidate[]> {
  if (ref.kind === "url") {
    return [{ path: "", name: nameFromUrl(ref.url) }]
  }
  const tree = await githubTree(ref, options)
  return candidatesIn(tree, ref)
}

/** Baja una skill: la única de la fuente, o la que la ruta señala. */
export async function downloadHubSkill(
  ref: HubRef,
  options: HubFetchOptions = {}
): Promise<HubDownload> {
  if (ref.kind === "url") return downloadUrl(ref, options)
  const tree = await githubTree(ref, options)
  const candidate = pickCandidate(candidatesIn(tree, ref), ref)
  const prefix = candidate.path ? `${candidate.path}/` : ""
  const files: Record<string, string> = {}
  const skipped: HubDownload["skipped"] = []
  let total = 0
  const blobs = tree.blobs
    .filter((blob) => blob.path.startsWith(prefix))
    .map((blob) => ({ ...blob, rel: blob.path.slice(prefix.length) }))
    // SKILL.md primero: si algo no cabe, que no sea ella.
    .sort((a, b) =>
      a.rel === "SKILL.md"
        ? -1
        : b.rel === "SKILL.md"
          ? 1
          : a.rel < b.rel
            ? -1
            : 1
    )
  for (const blob of blobs) {
    const reason = skipReason(
      blob.rel,
      blob.size,
      total,
      Object.keys(files).length
    )
    if (reason) {
      skipped.push({ path: blob.rel, reason })
      continue
    }
    const text = await fetchText(
      `https://raw.githubusercontent.com/${ref.owner}/${ref.repo}/${tree.commit}/${encodePath(blob.path)}`,
      options
    )
    if (text.includes("\u0000")) {
      skipped.push({ path: blob.rel, reason: "no es texto" })
      continue
    }
    files[blob.rel] = text
    total += blob.size
  }
  if (!files["SKILL.md"]) throw new HubError("No pude bajar el SKILL.md.")
  const location = [ref.owner, ref.repo, candidate.path]
    .filter(Boolean)
    .join("/")
  return {
    name: candidate.name,
    files,
    skipped,
    origin: {
      kind: "github",
      ref: ref.ref ? `${location}@${ref.ref}` : location,
      url: `https://github.com/${ref.owner}/${ref.repo}/tree/${tree.commit}/${candidate.path}`.replace(
        /\/$/,
        ""
      ),
      repo: `${ref.owner}/${ref.repo}`,
      path: candidate.path,
      commit: tree.commit
    }
  }
}

async function downloadUrl(
  ref: Extract<HubRef, { kind: "url" }>,
  options: HubFetchOptions
): Promise<HubDownload> {
  const text = await fetchText(ref.url, options)
  if (text.length > LIMITS.fileBytes) {
    throw new HubError(`El SKILL.md pasa de ${LIMITS.fileBytes} bytes.`)
  }
  return {
    name: nameFromUrl(ref.url),
    files: { "SKILL.md": text },
    skipped: [],
    origin: { kind: "url", ref: ref.url, url: ref.url }
  }
}

function skipReason(rel: string, size: number, total: number, count: number) {
  if (rel === "SKILL.md") return null
  const parts = rel.split("/")
  if (parts.some((part) => part.startsWith(".") || part === "..")) {
    return "archivo oculto"
  }
  if (parts.length > 3) return "demasiado profundo"
  const base = parts.at(-1) ?? ""
  if (!TEXT_FILE.test(base) && !TEXT_NAMES.test(base)) return "no es texto"
  if (SCRIPT.test(base)) return "es un script: en la nube no se ejecuta"
  if (size > LIMITS.fileBytes) return `pasa de ${LIMITS.fileBytes} bytes`
  if (total + size > LIMITS.totalBytes) return "la skill ya es muy grande"
  if (count >= LIMITS.maxFiles) return `más de ${LIMITS.maxFiles} archivos`
  return null
}

function candidatesIn(
  tree: GithubTree,
  ref: Extract<HubRef, { kind: "github" }>
): HubCandidate[] {
  const prefix = ref.path ? `${ref.path.replace(/\/$/, "")}/` : ""
  return tree.blobs
    .filter(
      (blob) =>
        /(^|\/)SKILL\.md$/.test(blob.path) &&
        (blob.path === `${prefix}SKILL.md` || blob.path.startsWith(prefix))
    )
    .map((blob) => {
      const dir = blob.path.replace(/\/?SKILL\.md$/, "")
      // En la raíz del repo, la skill se llama como el repo.
      return { path: dir, name: dir.split("/").at(-1) || ref.repo }
    })
}

/** La que la ruta señala; si hay varias y ninguna es la pedida, error con la lista. */
function pickCandidate(
  candidates: HubCandidate[],
  ref: Extract<HubRef, { kind: "github" }>
): HubCandidate {
  if (candidates.length === 0) {
    throw new HubError(
      `No hay ningún SKILL.md en ${formatHubRef(ref)}. Una skill es una carpeta con SKILL.md.`
    )
  }
  const exact = candidates.find((candidate) => candidate.path === ref.path)
  if (exact) return exact
  if (candidates.length === 1) return candidates[0]
  throw new HubError(
    `${formatHubRef(ref)} tiene ${candidates.length} skills; elige una:\n${candidates
      .map(
        (candidate) =>
          `  ${[ref.owner, ref.repo, candidate.path].filter(Boolean).join("/")}`
      )
      .join("\n")}`
  )
}

async function githubTree(
  ref: Extract<HubRef, { kind: "github" }>,
  options: HubFetchOptions
): Promise<GithubTree> {
  const api = `https://api.github.com/repos/${ref.owner}/${ref.repo}`
  const commit = await fetchJson<{ sha?: string }>(
    `${api}/commits/${encodeURIComponent(ref.ref ?? "HEAD")}`,
    options,
    `No encontré ${ref.owner}/${ref.repo}${ref.ref ? ` en «${ref.ref}»` : ""} (¿es público?).`
  )
  if (!commit.sha) throw new HubError("GitHub no devolvió el commit.")
  const tree = await fetchJson<{
    tree?: { path: string; type: string; size?: number }[]
    truncated?: boolean
  }>(
    `${api}/git/trees/${commit.sha}?recursive=1`,
    options,
    "No pude leer el repo."
  )
  return {
    commit: commit.sha,
    blobs: (tree.tree ?? [])
      .filter((item) => item.type === "blob")
      .map((item) => ({ path: item.path, size: item.size ?? 0 }))
  }
}

async function fetchJson<T>(
  url: string,
  options: HubFetchOptions,
  notFound: string
): Promise<T> {
  const response = await request(url, options, true)
  if (response.status === 404) throw new HubError(notFound)
  if (response.status === 403 || response.status === 429) {
    throw new HubError(
      "GitHub limitó las peticiones. Espera un rato y vuelve a intentarlo."
    )
  }
  if (!response.ok) throw new HubError(`GitHub respondió ${response.status}.`)
  return (await response.json()) as T
}

async function fetchText(url: string, options: HubFetchOptions) {
  const response = await request(url, options, false)
  if (!response.ok) {
    throw new HubError(`No pude bajar ${url} (${response.status}).`)
  }
  return response.text()
}

async function request(url: string, options: HubFetchOptions, api: boolean) {
  const run = options.fetch ?? guardedFetch
  const headers: Record<string, string> = { "user-agent": "may-o-skills-hub" }
  if (api) {
    headers.accept = "application/vnd.github+json"
    if (options.githubToken) {
      headers.authorization = `Bearer ${options.githubToken}`
    }
  }
  try {
    return await run(url, {
      headers,
      signal: AbortSignal.timeout(LIMITS.timeoutMs)
    })
  } catch (error) {
    throw new HubError(
      `No pude conectarme (${error instanceof Error ? error.message : String(error)}).`
    )
  }
}

function encodePath(path: string) {
  return path.split("/").map(encodeURIComponent).join("/")
}

function nameFromUrl(url: string) {
  const parts = new URL(url).pathname.split("/").filter(Boolean)
  return parts.at(-2) ?? "skill"
}
