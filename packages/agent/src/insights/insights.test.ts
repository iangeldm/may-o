import { mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { closeStores, openStore } from "../session/store"
import { computeInsights, formatInsights } from "./insights"

const dir = mkdtempSync(path.join(os.tmpdir(), "mayo-insights-"))
afterAll(() => {
  closeStores()
  rmSync(dir, { recursive: true, force: true })
})

const NOW = new Date("2026-10-15T12:00:00Z")
const at = (daysAgo: number, hour = 10) =>
  new Date(Date.UTC(2026, 9, 15 - daysAgo, hour)).toISOString()

describe("computeInsights", () => {
  it("cuenta conversaciones, modelos, tokens, costo, herramientas y proyectos", () => {
    const store = openStore(dir)
    store.insertProject({
      id: "p1",
      name: "web",
      folder: dir,
      createdAt: at(10)
    })
    for (const [id, projectId] of [
      ["t1", "p1"],
      ["t2", null],
      ["viejo", null]
    ] as const) {
      store.insertThread({
        id,
        projectId,
        title: id,
        permissionMode: "manual",
        pinned: false,
        profile: null,
        createdAt: at(10),
        updatedAt: at(10)
      })
    }
    const user = (thread: string, n: number, daysAgo: number, hour = 10) =>
      store.saveMessage(thread, {
        id: `${thread}-u${n}`,
        role: "user",
        parts: [{ type: "text", text: "hola" }],
        metadata: { createdAt: at(daysAgo, hour) }
      })
    const answer = (
      thread: string,
      n: number,
      daysAgo: number,
      meta: object,
      parts: unknown[] = []
    ) =>
      store.saveMessage(thread, {
        id: `${thread}-a${n}`,
        role: "assistant",
        parts: [{ type: "text", text: "ok" }, ...parts],
        metadata: { createdAt: at(daysAgo), ...meta }
      })

    user("t1", 1, 1, 9)
    answer(
      "t1",
      1,
      1,
      {
        model: "anthropic:claude",
        usage: { inputTokens: 100, outputTokens: 20 },
        cost: 0.5
      },
      [
        { type: "tool-fs_read", state: "output-available" },
        { type: "tool-fs_read", state: "output-error" },
        {
          type: "dynamic-tool",
          toolName: "local_db__query",
          state: "output-available"
        }
      ]
    )
    user("t2", 1, 2, 9)
    user("t2", 2, 2, 15)
    answer("t2", 1, 2, {
      model: "ollama:qwen",
      usage: { inputTokens: 50, outputTokens: 5 }
    })
    // Fuera de los 7 días: no cuenta.
    user("viejo", 1, 20)
    store.addEvent({
      threadId: "t1",
      turnId: "x",
      kind: "command",
      detail: "pnpm test",
      undoable: false
    })

    const insights = computeInsights(store, { days: 7, now: NOW })
    expect(insights.conversations).toBe(2)
    expect(insights.messages).toEqual({ user: 3, assistant: 2 })
    expect(insights.activeDays).toBe(2)
    expect(insights.tokens).toEqual({ input: 150, output: 25 })
    expect(insights.cost).toBe(0.5)
    expect(insights.models).toEqual([
      { id: "anthropic:claude", turns: 1, tokens: 120, cost: 0.5 },
      { id: "ollama:qwen", turns: 1, tokens: 55, cost: null }
    ])
    expect(insights.tools[0]).toEqual({ name: "fs_read", calls: 2, failed: 1 })
    expect(insights.tools.map((tool) => tool.name)).toContain("local_db__query")
    expect(insights.projects).toEqual([{ name: "web", conversations: 1 }])
    expect(insights.busiestHour).toBe(new Date(at(1, 9)).getHours())

    const text = formatInsights(insights)
    expect(text).toContain("últimos 7 días")
    expect(text).toContain("fs_read: 2 (1 con error)")
    expect(text).toContain("US$0.50")
  })

  it("sin actividad lo dice", () => {
    const empty = computeInsights(
      openStore(mkdtempSync(path.join(dir, "vacio-"))),
      { now: NOW }
    )
    expect(formatInsights(empty)).toBe("Sin actividad en los últimos 30 días.")
  })
})
