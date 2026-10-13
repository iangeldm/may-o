import { describe, expect, it } from "vitest"
import { readWorkRequest } from "./work-request"

function post(body: unknown) {
  return new Request("http://127.0.0.1/api/work", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body)
  })
}

const VALID = {
  id: "abc-123",
  message: { id: "m1", role: "user", parts: [{ type: "text", text: "hola" }] },
  trigger: "submit-message",
  model: "ollama:qwen3:8b"
}

describe("readWorkRequest", () => {
  it("accepts a normal turn and keeps optional fields", async () => {
    const result = await readWorkRequest(
      post({ ...VALID, permissionMode: "plan", voice: true, projectId: null })
    )
    expect(result).toEqual({
      body: { ...VALID, permissionMode: "plan", voice: true, projectId: null }
    })
  })

  it("broken JSON is a 400 message, not a crash", async () => {
    expect(await readWorkRequest(post("{nope"))).toEqual({
      error: "La petición no es un JSON válido."
    })
  })

  it("says which field is wrong", async () => {
    expect(await readWorkRequest(post({ ...VALID, id: "../etc" }))).toEqual({
      error: "Petición no válida (id)."
    })
    expect(
      await readWorkRequest(post({ ...VALID, trigger: "delete-everything" }))
    ).toEqual({ error: "Petición no válida (trigger)." })
    expect(
      await readWorkRequest(post({ ...VALID, permissionMode: "yolo" }))
    ).toEqual({ error: "Petición no válida (permissionMode)." })
    expect(
      await readWorkRequest(
        post({ ...VALID, message: { ...VALID.message, role: "system" } })
      )
    ).toEqual({ error: "Petición no válida (message.role)." })
  })

  it("caps sizes (model id, workspace path)", async () => {
    expect(
      await readWorkRequest(post({ ...VALID, model: "x".repeat(301) }))
    ).toHaveProperty("error")
    expect(
      await readWorkRequest(post({ ...VALID, workspace: "C:\\".repeat(600) }))
    ).toHaveProperty("error")
  })
})
