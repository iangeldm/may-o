import { describe, expect, it } from "vitest"
import { createImageModel } from "./language-model"

describe("createImageModel", () => {
  it("crea el modelo de imágenes de OpenAI y Google", () => {
    const openai = createImageModel(
      { provider: "openai", apiKey: "sk-x", baseUrl: null } as never,
      "gpt-image-1"
    )
    expect(openai).toMatchObject({ modelId: "gpt-image-1" })
    const google = createImageModel(
      { provider: "google", apiKey: "x", baseUrl: null } as never,
      "imagen-4.0-generate-001"
    )
    expect(google).toMatchObject({ modelId: "imagen-4.0-generate-001" })
  })

  it("los demás proveedores no crean imágenes", () => {
    expect(
      createImageModel(
        { provider: "anthropic", apiKey: "x", baseUrl: null } as never,
        "claude"
      )
    ).toBeNull()
  })
})
