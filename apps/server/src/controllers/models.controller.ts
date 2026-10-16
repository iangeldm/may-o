import type {
  LanguageModelV4,
  LanguageModelV4CallOptions
} from "@ai-sdk/provider"
import { APICallError, generateImage, wrapLanguageModel } from "ai"
import type { Request, Response } from "express"
import { createImageModel, createLanguageModel } from "@/libs/ai/language-model"
import { listModels } from "@/libs/ai/provider-models"
import { fromWire } from "@/libs/ai/wire"
import { HttpError } from "@/libs/errors/http-error"
import { abortOnClose } from "@/libs/stream"
import { ProfileModel } from "@/models/profile.model"
import { ProviderKeyModel } from "@/models/provider-key.model"
import { getModelCredential } from "@/utils/credentials"
import { getAuth, sendLines } from "@/utils/http"

/** /api/models: la lista, y usar un modelo desde el equipo (Work del escritorio). */
export class ModelsController {
  /** GET /api/models — `{ models, failed }` de todas las claves de quien llama. */
  static async list(req: Request, res: Response) {
    const auth = getAuth(req)
    const [profile, credentials] = await Promise.all([
      ProfileModel.find(auth),
      ProviderKeyModel.list(auth)
    ])
    if (!profile) return res.json({ models: [], failed: [] })
    res.json(await listModels(credentials, profile.show_paid_models))
  }

  /** POST /api/models/check — `{ source, modelId, spendWarning }` o `{ error }` (sin la clave). */
  static async check(req: Request, res: Response) {
    const key = await getModelCredential(getAuth(req), req.body.model)
    if ("error" in key) return res.json({ error: key.error })
    res.json({
      source: key.source,
      modelId: key.modelId,
      spendWarning: key.spendWarning
    })
  }

  /**
   * POST /api/models/stream — un paso del modelo para Work: las herramientas
   * corren en el equipo, pero la clave nunca sale de aquí. Llegan las opciones
   * de la llamada y sale cada parte del stream, una por línea (`libs/ai/wire.ts`).
   * Cada paso vuelve a revisar la clave y el límite de gasto.
   */
  static async stream(req: Request, res: Response) {
    const key = await getModelCredential(getAuth(req), req.body.model)
    if ("error" in key) throw HttpError.badRequest(key.error)

    // Sin middleware: solo lleva el modelo de su proveedor a la versión actual.
    const model = wrapLanguageModel({
      model: createLanguageModel(
        key.credential,
        key.modelId
      ) as LanguageModelV4,
      middleware: []
    })
    const { stream } = await Promise.resolve(
      model.doStream({
        ...(fromWire(req.body.options) as LanguageModelV4CallOptions),
        abortSignal: abortOnClose(res)
      })
    ).catch(toProviderError)
    await sendLines(res, stream)
  }

  /**
   * POST /api/models/image — una imagen para `image_generate` de Work, con la
   * clave de la cuenta (OpenAI o Google). Vuelve `{ mediaType, base64 }`.
   * Una imagen no trae uso en tokens: no suma al gasto del mes, pero sí
   * revisa el límite (`getModelCredential`).
   */
  static async image(req: Request, res: Response) {
    const key = await getModelCredential(getAuth(req), req.body.model)
    if ("error" in key) throw HttpError.badRequest(key.error)
    const model = createImageModel(key.credential, key.modelId)
    if (!model) {
      throw HttpError.badRequest(
        "Ese proveedor no crea imágenes: usa uno de OpenAI o Google."
      )
    }
    const { image } = await generateImage({
      model,
      prompt: req.body.prompt,
      aspectRatio: req.body.aspectRatio,
      abortSignal: abortOnClose(res)
    }).catch(toProviderError)
    res.json({ mediaType: image.mediaType, base64: image.base64 })
  }
}

/*
 * Si el proveedor rechaza la llamada (límite diario, clave, saldo…), su motivo
 * va al escritorio tal cual, con su código: allá `toFriendlyError` lo traduce.
 * Sin esto salía "Algo falló en el servidor" y no se sabía por qué.
 */
function toProviderError(error: unknown): never {
  if (!APICallError.isInstance(error)) throw error
  const status = error.statusCode ?? 502
  throw new HttpError(
    status >= 400 && status < 600 ? status : 502,
    error.message
  )
}
