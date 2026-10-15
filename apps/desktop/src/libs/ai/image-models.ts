/*
 * Los modelos que crean imágenes (`image_generate` de Work y la voz): directo
 * con la clave de este equipo, o por May-O Server con la de la cuenta.
 */

export interface ImageModelOption {
  /** "proveedor:modelo", como los de texto. */
  id: string
  name: string
}

export const IMAGE_MODELS: ImageModelOption[] = [
  { id: "openai:gpt-image-1", name: "GPT Image 1 · OpenAI" },
  { id: "openai:dall-e-3", name: "DALL·E 3 · OpenAI" },
  { id: "google:imagen-4.0-generate-001", name: "Imagen 4 · Google" },
  { id: "google:imagen-4.0-fast-generate-001", name: "Imagen 4 Fast · Google" }
]
