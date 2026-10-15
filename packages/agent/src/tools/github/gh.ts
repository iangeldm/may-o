import { execFile } from "node:child_process"
import { onPath } from "../bins"

/*
 * GitHub con el `gh` de la persona (GitHub CLI): su sesión, sus permisos y
 * su token, que el agente nunca ve. Leer (PR, issues, checks, diff) y
 * publicar (subir la rama y abrir un PR, comentar). Cada función devuelve
 * datos, no prosa; los errores de `gh` se traducen a uno que se entienda.
 */

const TIMEOUT_MS = 60_000
const MAX_BODY = 20_000
const MAX_COMMENTS = 30

export class GithubError extends Error {
  override name = "GithubError"
}

/** ¿Está `gh` en este equipo? (sin él, no hay herramientas de GitHub). */
export function hasGh(): boolean {
  return onPath("gh") !== null
}

export interface GhRunner {
  (args: string[], options?: { cwd: string; input?: string }): Promise<string>
}

/** `gh` (o `git`) sin consola, sin preguntas y sin colores. */
export function runProgram(program: "gh" | "git"): GhRunner {
  return (args, options) =>
    new Promise((resolve, reject) => {
      const child = execFile(
        program === "gh" ? (onPath("gh") ?? "gh") : "git",
        args,
        {
          cwd: options?.cwd,
          timeout: TIMEOUT_MS,
          windowsHide: true,
          maxBuffer: 16 * 1024 * 1024,
          env: {
            ...process.env,
            GH_PROMPT_DISABLED: "1",
            GH_NO_UPDATE_NOTIFIER: "1",
            GH_SPINNER_DISABLED: "1",
            NO_COLOR: "1",
            GIT_TERMINAL_PROMPT: "0"
          }
        },
        (error, stdout, stderr) => {
          if (error) {
            const missing = (error as NodeJS.ErrnoException).code === "ENOENT"
            reject(
              new GithubError(
                explain(missing ? "ENOENT" : stderr || error.message)
              )
            )
          } else resolve(stdout)
        }
      )
      if (options?.input !== undefined) child.stdin?.end(options.input)
    })
}

/** Los errores de `gh` que más salen, dichos para la persona. */
function explain(raw: string): string {
  const text = raw.trim()
  if (text === "ENOENT") {
    return "No encontré GitHub CLI (gh). Instálalo e inicia sesión con `gh auth login`."
  }
  if (/gh auth login|not logged in|authentication/i.test(text)) {
    return "gh no tiene sesión: corre `gh auth login` en una terminal."
  }
  if (/not a git repository/i.test(text)) {
    return "La carpeta de trabajo no es un repo de git."
  }
  if (/no git remotes|none of the git remotes/i.test(text)) {
    return "El repo no tiene un remoto de GitHub (git remote add origin …)."
  }
  return text.split("\n").slice(0, 6).join("\n") || "gh falló."
}

export interface Github {
  gh: GhRunner
  git: GhRunner
  cwd: string
}

export function github(cwd: string): Github {
  return { gh: runProgram("gh"), git: runProgram("git"), cwd }
}

const PR_FIELDS = [
  "number",
  "title",
  "state",
  "isDraft",
  "url",
  "author",
  "baseRefName",
  "headRefName",
  "reviewDecision",
  "mergeable",
  "additions",
  "deletions",
  "changedFiles",
  "createdAt",
  "updatedAt"
].join(",")

/** El repo, la rama actual y su PR abierto (si tiene). */
export async function repoStatus({ gh, git, cwd }: Github) {
  const repo = await json<{
    nameWithOwner: string
    url: string
    defaultBranchRef: { name: string } | null
    viewerPermission: string
  }>(gh, cwd, [
    "repo",
    "view",
    "--json",
    "nameWithOwner,url,defaultBranchRef,viewerPermission"
  ])
  const branch = (await git(["branch", "--show-current"], { cwd })).trim()
  const pr = branch
    ? await json<Record<string, unknown>>(gh, cwd, [
        "pr",
        "view",
        branch,
        "--json",
        PR_FIELDS
      ]).catch(() => null)
    : null
  return {
    repo: repo.nameWithOwner,
    url: repo.url,
    defaultBranch: repo.defaultBranchRef?.name ?? null,
    permission: repo.viewerPermission,
    branch: branch || null,
    pullRequest: pr ? flattenPr(pr) : null
  }
}

/** Un PR con su descripción, revisiones y comentarios (los últimos). */
export async function viewPr(github: Github, number?: number) {
  const pr = await json<Record<string, unknown>>(github.gh, github.cwd, [
    "pr",
    "view",
    ...(number ? [String(number)] : []),
    "--json",
    `${PR_FIELDS},body,comments,reviews,files,labels`
  ])
  return {
    ...flattenPr(pr),
    body: clip(pr.body),
    labels: names(pr.labels),
    files: (
      (pr.files as { path: string; additions: number; deletions: number }[]) ??
      []
    ).map((file) => ({
      path: file.path,
      additions: file.additions,
      deletions: file.deletions
    })),
    reviews: comments(pr.reviews, "state"),
    comments: comments(pr.comments)
  }
}

export async function listPrs(
  { gh, cwd }: Github,
  state: "open" | "closed" | "merged" | "all",
  limit: number
) {
  const prs = await json<Record<string, unknown>[]>(gh, cwd, [
    "pr",
    "list",
    "--state",
    state,
    "--limit",
    String(limit),
    "--json",
    "number,title,state,isDraft,author,headRefName,url,updatedAt"
  ])
  return { pullRequests: prs.map(flattenPr) }
}

/** Los checks (CI) de un PR. */
export async function prChecks({ gh, cwd }: Github, number?: number) {
  const target = number ? [String(number)] : []
  // `gh pr checks` sale con 8 si hay checks pendientes: igual trae la lista.
  const raw = await gh(
    [
      "pr",
      "checks",
      ...target,
      "--json",
      "name,state,bucket,workflow,link,completedAt"
    ],
    { cwd }
  ).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : ""
    if (/no checks reported/i.test(message)) return "[]"
    throw error
  })
  const checks = parse<
    {
      name: string
      state: string
      bucket: string
      workflow: string
      link: string
    }[]
  >(raw)
  const count = (bucket: string) =>
    checks.filter((check) => check.bucket === bucket).length
  return {
    passed: count("pass"),
    failed: count("fail"),
    pending: count("pending"),
    checks
  }
}

/** El diff de un PR (unificado). */
export async function prDiff({ gh, cwd }: Github, number?: number) {
  const diff = await gh(
    ["pr", "diff", ...(number ? [String(number)] : []), "--color", "never"],
    { cwd }
  )
  return { diff }
}

export async function viewIssue({ gh, cwd }: Github, number: number) {
  const issue = await json<Record<string, unknown>>(gh, cwd, [
    "issue",
    "view",
    String(number),
    "--json",
    "number,title,state,url,author,body,labels,comments,createdAt"
  ])
  return {
    number: issue.number,
    title: issue.title,
    state: issue.state,
    url: issue.url,
    author: login(issue.author),
    labels: names(issue.labels),
    body: clip(issue.body),
    comments: comments(issue.comments)
  }
}

export async function listIssues(
  { gh, cwd }: Github,
  state: "open" | "closed" | "all",
  limit: number
) {
  const issues = await json<Record<string, unknown>[]>(gh, cwd, [
    "issue",
    "list",
    "--state",
    state,
    "--limit",
    String(limit),
    "--json",
    "number,title,state,author,labels,url,updatedAt"
  ])
  return {
    issues: issues.map((issue) => ({
      number: issue.number,
      title: issue.title,
      state: issue.state,
      author: login(issue.author),
      labels: names(issue.labels),
      url: issue.url
    }))
  }
}

/**
 * Sube la rama actual (si hace falta) y abre un PR contra `base` (la rama
 * principal del repo si no se dice).
 */
export async function createPr(
  github: Github,
  input: { title: string; body: string; base?: string; draft?: boolean }
) {
  const { gh, git, cwd } = github
  const status = await repoStatus(github)
  const branch = status.branch
  if (!branch) {
    throw new GithubError(
      "HEAD está suelta: crea una rama antes (git switch -c …)."
    )
  }
  const base = input.base ?? status.defaultBranch
  if (!base) throw new GithubError("No sé contra qué rama abrirlo: di `base`.")
  if (branch === base) {
    throw new GithubError(
      `Estás en ${base}: crea una rama para el PR antes (git switch -c …).`
    )
  }
  if (status.pullRequest && status.pullRequest.state === "OPEN") {
    return {
      created: false,
      pushed: false,
      reason: "La rama ya tiene un PR abierto.",
      ...status.pullRequest
    }
  }
  await git(["push", "--set-upstream", "origin", `HEAD:${branch}`], { cwd })
  const url = (
    await gh(
      [
        "pr",
        "create",
        "--base",
        base,
        "--head",
        branch,
        "--title",
        input.title,
        "--body-file",
        "-",
        ...(input.draft ? ["--draft"] : [])
      ],
      { cwd, input: input.body }
    )
  )
    .trim()
    .split("\n")
    .at(-1)
  const number = Number(/\/pull\/(\d+)/.exec(url ?? "")?.[1]) || null
  return { created: true, pushed: true, url, number, branch, base }
}

/** Un comentario en un PR o un issue (mismo número en GitHub). */
export async function comment(
  { gh, cwd }: Github,
  number: number,
  body: string
) {
  const result = await json<{ html_url: string; id: number }>(
    gh,
    cwd,
    [
      "api",
      "--method",
      "POST",
      `repos/{owner}/{repo}/issues/${number}/comments`,
      "--input",
      "-"
    ],
    JSON.stringify({ body })
  )
  return { commented: true, number, url: result.html_url }
}

// --- Piezas ---------------------------------------------------------------------

async function json<T>(
  gh: GhRunner,
  cwd: string,
  args: string[],
  input?: string
): Promise<T> {
  return parse<T>(await gh(args, { cwd, input }))
}

function parse<T>(raw: string): T {
  try {
    return JSON.parse(raw) as T
  } catch {
    throw new GithubError("gh devolvió algo que no es JSON.")
  }
}

function flattenPr(pr: Record<string, unknown>) {
  return {
    number: pr.number as number,
    title: pr.title as string,
    state: pr.state as string,
    draft: pr.isDraft ?? false,
    url: pr.url as string,
    author: login(pr.author),
    base: pr.baseRefName,
    head: pr.headRefName,
    ...(pr.reviewDecision !== undefined && {
      reviewDecision: pr.reviewDecision || null
    }),
    ...(pr.mergeable !== undefined && { mergeable: pr.mergeable }),
    ...(pr.changedFiles !== undefined && {
      changedFiles: pr.changedFiles,
      additions: pr.additions,
      deletions: pr.deletions
    }),
    updatedAt: pr.updatedAt
  }
}

function login(author: unknown) {
  return (author as { login?: string } | null)?.login ?? null
}

function names(labels: unknown) {
  return ((labels as { name: string }[] | null) ?? []).map(
    (label) => label.name
  )
}

function clip(text: unknown) {
  const value = typeof text === "string" ? text : ""
  return value.length > MAX_BODY
    ? `${value.slice(0, MAX_BODY)}\n… (recortado)`
    : value
}

function comments(list: unknown, extra?: "state") {
  return (
    (list as
      | {
          author: unknown
          body: string
          createdAt?: string
          submittedAt?: string
          state?: string
        }[]
      | null) ?? []
  )
    .slice(-MAX_COMMENTS)
    .map((item) => ({
      author: login(item.author),
      ...(extra && { state: item.state }),
      body: clip(item.body),
      at: item.createdAt ?? item.submittedAt ?? null
    }))
}
