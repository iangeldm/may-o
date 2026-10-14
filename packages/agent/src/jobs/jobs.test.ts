import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { type ScriptStep, scriptedModel } from "../evals/scripted-model"
import type { AgentHost } from "../host"
import { closeStores, openStore } from "../session/store"
import { createJob, dueJobs, finishJob, listJobs, updateJob } from "./jobs"
import { preScriptRefusal, runDueJobs } from "./runner"
import { nextRun, parseSchedule } from "./schedule"

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-jobs-"))
afterAll(() => {
  closeStores()
  rmSync(root, { recursive: true, force: true })
})

let counter = 0
function freshStore() {
  counter += 1
  const dataDir = path.join(root, `d${counter}`)
  const workspace = path.join(root, `w${counter}`)
  mkdirSync(workspace, { recursive: true })
  return { dataDir, workspace, store: openStore(dataDir) }
}

function baseJob(
  overrides: Partial<Parameters<typeof createJob>[1]> = {}
): Parameters<typeof createJob>[1] {
  return {
    title: "Resumen",
    prompt: "Resume mis notas",
    schedule: "every 1h",
    profile: "asistente",
    skills: [],
    preScript: null,
    workspace: null,
    deliver: "notify",
    model: "guion:pruebas",
    ...overrides
  }
}

describe("parseSchedule", () => {
  it("entiende intervalos en inglés y español", () => {
    expect(parseSchedule("every 30m")).toMatchObject({
      kind: "every",
      expression: "every 30m",
      label: "cada 30 minutos"
    })
    expect(parseSchedule("cada 2 horas").expression).toBe("every 2h")
    expect(parseSchedule("every 1d").label).toBe("cada 1 días")
  })

  it("no deja intervalos de menos de 5 minutos", () => {
    expect(() => parseSchedule("every 1m")).toThrow(/mínimo/)
    expect(() => parseSchedule("every 0h")).toThrow()
  })

  it("entiende cron con etiqueta legible", () => {
    expect(parseSchedule("0 8 * * 1").label).toBe("lunes a las 8:00")
    expect(parseSchedule("30 7 * * *").label).toBe("cada día a las 7:30")
    expect(parseSchedule("0 9 * * 1-5").label).toContain("viernes")
  })

  it("rechaza cron y textos inválidos", () => {
    expect(() => parseSchedule("61 8 * * *")).toThrow(/cron/)
    expect(() => parseSchedule("mañana temprano")).toThrow(/No entendí/)
  })

  it("entiende una fecha única", () => {
    expect(parseSchedule("2026-10-12T09:00").kind).toBe("once")
  })
})

describe("nextRun", () => {
  const from = new Date(2026, 9, 12, 7, 59, 30) // domingo 12 oct 2026

  it("cron: el próximo minuto que coincide", () => {
    const next = nextRun(parseSchedule("0 8 * * 1"), from)!
    expect(next.getDay()).toBe(1)
    expect(next.getHours()).toBe(8)
    expect(next.getMinutes()).toBe(0)
  })

  it("every: desde la última vez (o desde ahora)", () => {
    const every = parseSchedule("every 2h")
    expect(nextRun(every, from)!.getTime() - from.getTime()).toBe(7_200_000)
    const last = new Date(from.getTime() - 3_600_000)
    expect(nextRun(every, from, last)!.getTime() - last.getTime()).toBe(
      7_200_000
    )
  })

  it("una vez: después de correr, ya no", () => {
    const once = parseSchedule("2026-10-20T09:00")
    expect(nextRun(once, from)).not.toBeNull()
    expect(nextRun(once, from, from)).toBeNull()
  })
})

describe("jobs", () => {
  it("crea, lista, pausa y reanuda", () => {
    const { store } = freshStore()
    const job = createJob(store, baseJob())
    expect(listJobs(store).map((item) => item.id)).toEqual([job.id])
    expect(updateJob(store, job.id, { enabled: false })?.enabled).toBe(false)
    const resumed = updateJob(store, job.id, { enabled: true })!
    expect(resumed.enabled).toBe(true)
    expect(resumed.nextRun).not.toBeNull()
    expect(updateJob(store, "no-existe", { enabled: true })).toBeNull()
  })

  it("dueJobs: solo los activos que vencieron (una vez aunque se perdieran varias)", () => {
    const { store } = freshStore()
    const job = createJob(store, baseJob())
    const later = new Date(Date.now() + 5 * 3_600_000)
    expect(dueJobs(store)).toEqual([])
    expect(dueJobs(store, later).map((item) => item.id)).toEqual([job.id])
    finishJob(store, job, "ok", later)
    expect(dueJobs(store, later)).toEqual([])
  })

  it("un trabajo de una vez se apaga al terminar", () => {
    const { store } = freshStore()
    const job = createJob(store, baseJob({ schedule: "2026-01-01T09:00" }))
    finishJob(store, job, "ok")
    expect(listJobs(store)[0]).toMatchObject({
      enabled: false,
      nextRun: null,
      lastStatus: "ok"
    })
  })
})

describe("preScriptRefusal", () => {
  it("deja correr lo de solo lectura", () => {
    expect(preScriptRefusal("Get-ChildItem C:\\Notas")).toBeNull()
  })

  it("niega lo peligroso sin persona presente", () => {
    expect(preScriptRefusal("Remove-Item -Recurse C:\\Notas")).toMatch(
      /peligroso/
    )
    expect(preScriptRefusal("Stop-Computer -Force")).not.toBeNull()
  })
})

describe("runDueJobs", () => {
  function dueJob(
    store: ReturnType<typeof openStore>,
    overrides: Partial<Parameters<typeof createJob>[1]> = {}
  ) {
    const job = createJob(store, baseJob(overrides))
    const due = { ...job, nextRun: new Date(Date.now() - 1000).toISOString() }
    store.saveJob(due)
    return job
  }

  function hostFor(dataDir: string, workspace: string, script: ScriptStep[]) {
    const model = scriptedModel(script)
    return async (): Promise<AgentHost> => ({
      surface: "headless",
      platform: "windows",
      workspace,
      dataDir,
      globalInstructions: null,
      interactive: true,
      model,
      modelId: "anthropic:claude-test",
      auxModel: () => model,
      extraTools: {},
      hiddenTools: [],
      extraPrompt: { stable: [], volatile: [] },
      rules: [],
      smartReview: false,
      emit: () => {}
    })
  }

  it("corre el trabajo, guarda el resultado y calcula la próxima vez", async () => {
    const { store, dataDir, workspace } = freshStore()
    const job = dueJob(store)
    const saved: string[] = []
    const outcomes = await runDueJobs(
      dataDir,
      hostFor(dataDir, workspace, [{ text: "Tienes 3 notas nuevas." }]),
      async (_job, _prompt, answer) => {
        saved.push(answer)
      }
    )
    expect(outcomes).toHaveLength(1)
    expect(outcomes[0]).toMatchObject({
      status: "ok",
      text: "Tienes 3 notas nuevas."
    })
    expect(saved).toEqual(["Tienes 3 notas nuevas."])
    const after = listJobs(store).find((item) => item.id === job.id)!
    expect(after.lastStatus).toBe("ok")
    expect(new Date(after.nextRun!).getTime()).toBeGreaterThan(Date.now())
  })

  it("[SILENT] no avisa ni guarda", async () => {
    const { store, dataDir, workspace } = freshStore()
    dueJob(store)
    const saved: string[] = []
    const outcomes = await runDueJobs(
      dataDir,
      hostFor(dataDir, workspace, [{ text: "Nada nuevo. [SILENT]" }]),
      async (_job, _prompt, answer) => {
        saved.push(answer)
      }
    )
    expect(outcomes[0]).toMatchObject({ status: "silent", text: "" })
    expect(saved).toEqual([])
  })

  it("aunque el host diga que hay persona, corre sin persona: lo que preguntaría se niega", async () => {
    const { store, dataDir, workspace } = freshStore()
    dueJob(store, { workspace })
    const outcomes = await runDueJobs(
      dataDir,
      hostFor(dataDir, workspace, [
        {
          tools: [
            { name: "fs_write", input: { path: "C:\\fuera.txt", content: "x" } }
          ]
        },
        { text: "No pude escribir fuera de la carpeta." }
      ]),
      async () => {}
    )
    expect(outcomes[0].status).toBe("ok")
    expect(existsSync("C:\\fuera.txt")).toBe(false)
  })

  it("un script previo peligroso no corre: el trabajo queda con error", async () => {
    const { store, dataDir, workspace } = freshStore()
    dueJob(store, { preScript: "Remove-Item -Recurse -Force C:\\Notas" })
    const outcomes = await runDueJobs(
      dataDir,
      hostFor(dataDir, workspace, [{ text: "no debería llegar" }]),
      async () => {}
    )
    expect(outcomes[0].status).toBe("error")
    expect(outcomes[0].text).toMatch(/peligroso/)
    expect(listJobs(store)[0].lastStatus).toBe("error")
  })
})
