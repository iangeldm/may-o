import { afterEach, describe, expect, it, vi } from "vitest"
import { streamTitle } from "./stream-title"

// May-O Server: aquí basta con la ruta y sin token.
vi.mock("@/libs/api", () => ({
  apiUrl: (path: string) => path,
  apiHeaders: async () => ({})
}))

// Una respuesta que llega en trozos, como la de `/api/title`.
function streamed(chunks: string[], ok = true) {
  const encoder = new TextEncoder()
  const body = new ReadableStream({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)))
      controller.close()
    }
  })
  return new Response(body, { status: ok ? 200 : 500 })
}

afterEach(() => vi.unstubAllGlobals())

describe("streamTitle", () => {
  it("entrega el título mientras llega y devuelve el final limpio", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => streamed(['"Detalles ', "para landing", ' page".']))
    )
    const seen: string[] = []

    const title = await streamTitle("c1", "openrouter:x", (text) =>
      seen.push(text)
    )

    expect(seen).toEqual([
      "Detalles",
      "Detalles para landing",
      "Detalles para landing page"
    ])
    expect(title).toBe("Detalles para landing page")
  })

  it("si el servidor falla devuelve null", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => streamed([], false))
    )
    expect(await streamTitle("c1", "openrouter:x", () => {})).toBeNull()
  })
})
