import type { Request, Response } from "express"
import { z } from "zod"
import { SITE } from "@/config/site"
import { availableProviders } from "@/libs/ai/providers"
import { ALL_SCOPE, PAID_PROVIDERS } from "@/libs/ai/spend"
import { SAVE_ERROR } from "@/libs/errors/http-error"
import { formatCost } from "@/libs/format"
import { listCloudVoices } from "@/libs/voice/cloud-voices"
import { AttachmentModel } from "@/models/attachment.model"
import { MessageModel } from "@/models/message.model"
import { ProviderKeyModel } from "@/models/provider-key.model"
import { SpendLimitModel } from "@/models/spend-limit.model"
import { UsageEventModel } from "@/models/usage-event.model"
import { VoiceRoutineModel } from "@/models/voice-routine.model"
import type { Json } from "@/types/database.types"
import { getMonthSpend } from "@/utils/credentials"
import { getAuth } from "@/utils/http"
import { recordUsage } from "@/utils/usage"

const { prefix: PREFIX } = SITE.storage

/*
 * La forma de una rutina de voz (copia de may-o-desktop/src/features/
 * assistant/libs/routines.ts). Los nombres de las acciones del computador los
 * conoce solo el escritorio: aquí basta con que sea un nombre; el escritorio
 * vuelve a validar cada paso al leerla.
 */
const routineSchema = z.object({
  name: z.string().trim().min(1).max(60),
  phrases: z.array(z.string().trim().min(2).max(80)).min(1).max(10),
  steps: z
    .array(
      z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("say"), text: z.string().min(1).max(300) }),
        z.object({
          kind: z.literal("action"),
          tool: z.string().min(1).max(64),
          input: z.record(z.string(), z.unknown()).default({})
        }),
        z.object({ kind: z.literal("ask"), prompt: z.string().min(1).max(600) })
      ])
    )
    .min(1)
    .max(12),
  enabled: z.boolean().default(true)
})

/*
 * Lo de la cuenta en Configuración: claves de proveedores, límites de gasto,
 * uso, archivos enviados, voces de la nube y las rutinas de voz del escritorio.
 */
export class AccountController {
  /** PUT /api/provider-keys/:provider — `{ apiKey, baseUrl }`; los locales piden su dirección. */
  static async saveProviderKey(req: Request, res: Response) {
    // Los modelos del navegador no usan clave.
    const provider = availableProviders().find(
      (item) => item.id === req.params.provider && item.kind !== "browser"
    )
    if (!provider)
      return res.json({ error: "Ese proveedor no está disponible." })

    const apiKey = req.body.apiKey.trim()
    const baseUrl = req.body.baseUrl.trim()
    if (provider.kind === "local" && !/^https?:\/\/[^\s]+$/.test(baseUrl)) {
      return res.json({
        error:
          "Escribe la dirección del servidor, p. ej. http://localhost:11434/v1"
      })
    }
    if (provider.kind !== "local" && !apiKey) {
      return res.json({ error: `Pega tu clave de ${provider.name}.` })
    }
    if (provider.id === "openrouter" && !apiKey.startsWith("sk-or-")) {
      return res.json({ error: "La clave de OpenRouter empieza por sk-or-." })
    }

    const saved = await ProviderKeyModel.save(
      getAuth(req),
      provider.id,
      apiKey,
      provider.kind === "local" ? baseUrl.replace(/\/$/, "") : null
    )
    res.json(
      saved ? { message: `${provider.name} conectado.` } : { error: SAVE_ERROR }
    )
  }

  /** DELETE /api/provider-keys/:provider */
  static async removeProviderKey(req: Request, res: Response) {
    const removed = await ProviderKeyModel.delete(
      getAuth(req),
      req.params.provider as string
    )
    res.json(
      removed ? { message: "Proveedor desconectado." } : { error: SAVE_ERROR }
    )
  }

  /** GET /api/spend-limits — lo gastado este mes y cada límite. */
  static async spendLimits(req: Request, res: Response) {
    res.json(await getMonthSpend(getAuth(req)))
  }

  /** PUT /api/spend-limits — `{ scope, amount }`: el total o el de un proveedor. */
  static async saveSpendLimit(req: Request, res: Response) {
    const { scope } = req.body
    const raw = req.body.amount.trim()
    const amount = Number(raw.replace(",", "."))
    const fields = { scope, amount: raw }
    const { maxAmount } = SITE.limits.spend

    const validScope =
      scope === ALL_SCOPE || PAID_PROVIDERS.some((item) => item.id === scope)
    if (!validScope) {
      return res.json({ error: "Elige a qué aplica el límite.", fields })
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > maxAmount) {
      return res.json({
        error: `Escribe un monto entre $0.01 y ${formatCost(maxAmount)}.`,
        fields
      })
    }

    const saved = await SpendLimitModel.save(
      getAuth(req),
      scope,
      Math.round(amount * 100) / 100
    )
    res.json(
      saved ? { message: "Límite guardado." } : { error: SAVE_ERROR, fields }
    )
  }

  /** DELETE /api/spend-limits/:scope */
  static async removeSpendLimit(req: Request, res: Response) {
    const removed = await SpendLimitModel.delete(
      getAuth(req),
      req.params.scope as string
    )
    res.json(removed ? { message: "Límite quitado." } : { error: SAVE_ERROR })
  }

  /** GET /api/usage — por modelo, del más usado al menos usado. */
  static async usage(req: Request, res: Response) {
    res.json(await UsageEventModel.byModel(getAuth(req)))
  }

  /** GET /api/usage/work — lo sumado de Work del escritorio (Uso → May-O Work). */
  static async workUsage(req: Request, res: Response) {
    res.json(await UsageEventModel.bySource(getAuth(req), "work"))
  }

  /** POST /api/usage — `{ model, usage, cost }` de una respuesta de Work (solo cifras). */
  static async recordUsage(req: Request, res: Response) {
    const { model, usage, cost } = req.body
    await recordUsage(getAuth(req), model, { usage, cost }, "work")
    res.json({})
  }

  /** GET /api/sent-files — los archivos enviados en el chat, firmados en una llamada. */
  static async sentFiles(req: Request, res: Response) {
    const auth = getAuth(req)
    const rows = await MessageModel.listWithFiles(auth, SITE.limits.sentFiles)

    const files = rows.flatMap((row) =>
      (
        row.parts as {
          type: string
          url?: string
          filename?: string
          mediaType?: string
        }[]
      )
        .filter((part) => part.type === "file" && part.url?.startsWith(PREFIX))
        .map((part) => ({
          chatId: row.chat_id,
          chatTitle: row.chats?.title ?? "Conversación",
          filename: part.filename ?? "archivo",
          mediaType: part.mediaType ?? "",
          createdAt: row.created_at,
          path: (part.url ?? "").slice(PREFIX.length)
        }))
    )
    if (files.length === 0) return res.json([])

    const urls = await AttachmentModel.signMany(
      auth,
      files.map((file) => file.path)
    )
    res.json(
      files.map(({ path: _path, ...file }, index) => ({
        ...file,
        url: urls[index]
      }))
    )
  }

  /** GET /api/voices — las de OpenAI y ElevenLabs que permiten sus claves. */
  static async voices(req: Request, res: Response) {
    res.json(await listCloudVoices(await ProviderKeyModel.list(getAuth(req))))
  }

  /** GET /api/routines — las rutinas de voz del escritorio. */
  static async routines(req: Request, res: Response) {
    res.json(await VoiceRoutineModel.list(getAuth(req)))
  }

  /** POST /api/routines (nueva) o PUT /api/routines/:id — `{ routine }`. */
  static async saveRoutine(req: Request, res: Response) {
    const parsed = routineSchema.safeParse(req.body.routine)
    if (!parsed.success) {
      return res.json({ error: "Revisa el nombre, las frases y los pasos." })
    }

    const saved = await VoiceRoutineModel.save(
      getAuth(req),
      (req.params.id as string | undefined) ?? null,
      // Ya validado por zod: es JSON.
      { ...parsed.data, steps: parsed.data.steps as Json }
    )
    res.json(saved ? { message: "Rutina guardada." } : { error: SAVE_ERROR })
  }

  /** DELETE /api/routines/:id */
  static async removeRoutine(req: Request, res: Response) {
    const deleted = await VoiceRoutineModel.delete(
      getAuth(req),
      req.params.id as string
    )
    res.json(deleted ? {} : { error: "No pudimos borrar la rutina." })
  }
}
