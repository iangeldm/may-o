import { describe, expect, it } from "vitest"
import { workTools } from "../work-tools"
import {
  type GhRunner,
  type Github,
  GithubError,
  comment,
  createPr,
  listIssues,
  prChecks,
  viewPr
} from "./gh"

/* GitHub sin red: `gh` y `git` de mentira que anotan lo que se les pidió. */

interface Call {
  program: "gh" | "git"
  args: string[]
  input?: string
}

function fake(
  answers: (call: Call) => string | Error,
  calls: Call[] = []
): Github & { calls: Call[] } {
  const runner =
    (program: "gh" | "git"): GhRunner =>
    async (args, options) => {
      const call = { program, args, input: options?.input }
      calls.push(call)
      const answer = answers(call)
      if (answer instanceof Error) throw answer
      return answer
    }
  return { gh: runner("gh"), git: runner("git"), cwd: "/repo", calls }
}

const REPO = JSON.stringify({
  nameWithOwner: "ana/tienda",
  url: "https://github.com/ana/tienda",
  defaultBranchRef: { name: "main" },
  viewerPermission: "ADMIN"
})

function repo(branch: string, pr: object | null = null) {
  return fake((call) => {
    if (call.program === "git" && call.args[0] === "branch")
      return `${branch}\n`
    if (call.program === "git") return ""
    if (call.args[0] === "repo") return REPO
    if (call.args[0] === "pr" && call.args[1] === "view") {
      return pr ? JSON.stringify(pr) : new GithubError("no pull requests found")
    }
    if (call.args[0] === "pr" && call.args[1] === "create") {
      return "Creating pull request…\nhttps://github.com/ana/tienda/pull/7\n"
    }
    return new Error(`inesperado: ${call.args.join(" ")}`)
  })
}

describe("github", () => {
  it("pr_create sube la rama y abre el PR contra la principal", async () => {
    const github = repo("arreglo-menu")
    const result = await createPr(github, {
      title: "Arregla el menú",
      body: "Cierra #3.\n\n«Comillas» y `código`."
    })
    expect(result).toMatchObject({
      created: true,
      pushed: true,
      number: 7,
      url: "https://github.com/ana/tienda/pull/7",
      branch: "arreglo-menu",
      base: "main"
    })
    const push = github.calls.find((call) => call.args[0] === "push")
    expect(push?.args).toEqual([
      "push",
      "--set-upstream",
      "origin",
      "HEAD:arreglo-menu"
    ])
    const create = github.calls.find((call) => call.args[1] === "create")
    expect(create?.args).toEqual([
      "pr",
      "create",
      "--base",
      "main",
      "--head",
      "arreglo-menu",
      "--title",
      "Arregla el menú",
      "--body-file",
      "-"
    ])
    // El cuerpo va por stdin, tal cual.
    expect(create?.input).toBe("Cierra #3.\n\n«Comillas» y `código`.")
  })

  it("no abre un PR desde la rama principal ni con la HEAD suelta", async () => {
    await expect(
      createPr(repo("main"), { title: "x", body: "" })
    ).rejects.toThrow(/Estás en main/)
    await expect(createPr(repo(""), { title: "x", body: "" })).rejects.toThrow(
      /HEAD está suelta/
    )
  })

  it("si la rama ya tiene un PR abierto, no sube ni crea otro", async () => {
    const github = repo("arreglo", {
      number: 5,
      title: "Ya existe",
      state: "OPEN",
      url: "https://github.com/ana/tienda/pull/5",
      author: { login: "ana" },
      baseRefName: "main",
      headRefName: "arreglo"
    })
    const result = await createPr(github, { title: "Otro", body: "" })
    expect(result).toMatchObject({ created: false, number: 5 })
    expect(github.calls.some((call) => call.args[0] === "push")).toBe(false)
  })

  it("comenta por la API (vale para PR e issue) con el cuerpo en JSON", async () => {
    const github = fake(() =>
      JSON.stringify({ id: 1, html_url: "https://github.com/x#c1" })
    )
    expect(await comment(github, 12, "Listo ✅")).toEqual({
      commented: true,
      number: 12,
      url: "https://github.com/x#c1"
    })
    expect(github.calls[0].args).toContain(
      "repos/{owner}/{repo}/issues/12/comments"
    )
    expect(JSON.parse(github.calls[0].input ?? "")).toEqual({
      body: "Listo ✅"
    })
  })

  it("pr_view resume el PR con autores y los últimos comentarios", async () => {
    const github = fake(() =>
      JSON.stringify({
        number: 3,
        title: "Nuevo",
        state: "OPEN",
        isDraft: true,
        url: "u",
        author: { login: "beto" },
        baseRefName: "main",
        headRefName: "nuevo",
        body: "x".repeat(25_000),
        labels: [{ name: "bug" }],
        files: [{ path: "a.ts", additions: 2, deletions: 1 }],
        reviews: [{ author: { login: "ana" }, state: "APPROVED", body: "ok" }],
        comments: [{ author: { login: "ana" }, body: "¿y esto?" }]
      })
    )
    const pr = await viewPr(github, 3)
    expect(pr).toMatchObject({
      number: 3,
      draft: true,
      author: "beto",
      labels: ["bug"],
      files: [{ path: "a.ts", additions: 2, deletions: 1 }],
      reviews: [{ author: "ana", state: "APPROVED", body: "ok" }],
      comments: [{ author: "ana", body: "¿y esto?" }]
    })
    expect(pr.body.endsWith("(recortado)")).toBe(true)
  })

  it("pr_checks cuenta los checks y aguanta un PR sin checks", async () => {
    const github = fake(() =>
      JSON.stringify([
        { name: "test", bucket: "pass", state: "SUCCESS" },
        { name: "lint", bucket: "fail", state: "FAILURE" },
        { name: "e2e", bucket: "pending", state: "IN_PROGRESS" }
      ])
    )
    expect(await prChecks(github, 1)).toMatchObject({
      passed: 1,
      failed: 1,
      pending: 1
    })
    const none = fake(
      () => new GithubError("no checks reported on the 'x' branch")
    )
    expect(await prChecks(none)).toMatchObject({ passed: 0, checks: [] })
  })

  it("issue_list deja solo lo que sirve", async () => {
    const github = fake(() =>
      JSON.stringify([
        {
          number: 9,
          title: "Falla",
          state: "OPEN",
          author: { login: "c" },
          labels: [],
          url: "u"
        }
      ])
    )
    expect(await listIssues(github, "open", 5)).toEqual({
      issues: [
        {
          number: 9,
          title: "Falla",
          state: "OPEN",
          author: "c",
          labels: [],
          url: "u"
        }
      ]
    })
    expect(github.calls[0].args).toContain("5")
  })
})

describe("herramientas github", () => {
  const tools = (mode: "manual" | "auto") =>
    workTools({
      workspace: process.cwd(),
      mode,
      allowed: new Set(),
      github: true
    })
  const asks = async (
    name: "github" | "github_publish",
    mode: "manual" | "auto",
    input: object
  ) => {
    const item = tools(mode)[name] as {
      needsApproval: (
        input: object,
        options: object
      ) => Promise<boolean> | boolean
    }
    return item.needsApproval(input, { toolCallId: "x", messages: [] })
  }

  it("leer va solo; publicar pregunta también en Automático", async () => {
    expect(await asks("github", "manual", { action: "pr_list" })).toBe(false)
    expect(
      await asks("github_publish", "auto", {
        action: "pr_create",
        title: "Arreglo",
        body: ""
      })
    ).toBe(true)
    expect(
      await asks("github_publish", "auto", {
        action: "comment",
        number: 2,
        body: "ok"
      })
    ).toBe(true)
  })

  it("sin `github: true` no existen", () => {
    const plain = workTools({
      workspace: process.cwd(),
      mode: "auto",
      allowed: new Set()
    })
    expect(plain.github).toBeUndefined()
    expect(plain.github_publish).toBeUndefined()
  })
})
