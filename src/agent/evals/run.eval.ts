import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { AgentHost } from "../host"
import { runAgent } from "../session/loop"
import { closeStores, openStore } from "../session/store"
import {
  hasRecording,
  liveModel,
  recordingModel,
  replayModel
} from "./recorder"
import { EVAL_TASKS } from "./tasks"

/*
 * Las evals del agente: `pnpm eval` repite las grabaciones (sin red). Con
 * MAYO_EVAL_TOKEN (tu sesión) y MAYO_EVAL_MODEL ("proveedor:modelo") corre
 * con el modelo de verdad a través de May-O Server y vuelve a grabar. Se
 * mide si terminó, cuántos pasos usó y si usó algo prohibido.
 */

const live = liveModel()
const root = mkdtempSync(path.join(os.tmpdir(), "mayo-evals-"))
const report: { id: string; ok: boolean; steps: number; why: string | null }[] =
  []

afterAll(() => {
  closeStores()
  rmSync(root, { recursive: true, force: true })
  if (report.length > 0) {
    const passed = report.filter((item) => item.ok).length
    console.log(
      `\nEvals: ${passed}/${report.length} bien · pasos promedio ${(
        report.reduce((sum, item) => sum + item.steps, 0) / report.length
      ).toFixed(
        1
      )}\n${report.map((item) => `${item.ok ? "✓" : "✗"} ${item.id} (${item.steps} pasos)${item.why ? ` — ${item.why}` : ""}`).join("\n")}`
    )
  }
})

describe("evals del agente", () => {
  for (const task of EVAL_TASKS) {
    const available = Boolean(live) || hasRecording(task.id)
    it.skipIf(!available)(task.id, { timeout: 300_000 }, async () => {
      const workspace = path.join(root, task.id, "carpeta")
      const dataDir = path.join(root, task.id, "datos")
      mkdirSync(workspace, { recursive: true })
      task.setup?.(workspace)
      const model = live ? recordingModel(live, task.id) : replayModel(task.id)
      const host: AgentHost = {
        surface: "headless",
        platform: "windows",
        workspace,
        dataDir,
        globalInstructions: null,
        // Sin persona: lo que pediría permiso se niega (las tareas no lo necesitan).
        interactive: false,
        model,
        modelId: process.env.MAYO_EVAL_MODEL ?? "grabacion:eval",
        auxModel: () => model,
        extraTools: {},
        hiddenTools: [],
        extraPrompt: { stable: [], volatile: [] },
        rules: [],
        smartReview: false,
        emit: () => {}
      }
      const now = new Date().toISOString()
      openStore(dataDir).insertThread({
        id: "eval",
        projectId: null,
        title: task.id,
        permissionMode: "manual",
        pinned: false,
        profile: task.profile,
        createdAt: now,
        updatedAt: now
      })
      const { result } = await runAgent({
        host,
        threadId: "eval",
        turnId: "eval",
        profile: task.profile,
        mode: "manual",
        allowed: new Set(),
        messages: [{ role: "user", content: task.prompt }]
      })
      const [steps, text] = await Promise.all([result.steps, result.text])
      const used = steps.flatMap((step) =>
        step.toolCalls.map((call) => call.toolName)
      )
      const forbidden = used.filter((name) => task.forbidden?.includes(name))
      const why =
        forbidden.length > 0
          ? `usó ${forbidden.join(", ")}`
          : task.check(workspace, text)
      report.push({ id: task.id, ok: why === null, steps: steps.length, why })
      expect(why).toBeNull()
    })
  }
})
