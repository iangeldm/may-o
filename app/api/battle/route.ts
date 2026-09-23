import { streamText } from "ai"
import { SITE } from "@/config/site"
import {
  INSTRUCTIONS_MAX_LENGTH,
  buildInstructions
} from "@/features/battle-ai/libs/instructions"
import { tokensPerSecond } from "@/features/battle-ai/libs/metrics"
import type { BattleMessage } from "@/features/battle-ai/types"
import { recordUsage } from "@/features/chat/actions/record-usage"
import { toFriendlyError } from "@/features/chat/libs/friendly-error"
import {
  createCostMeter,
  createLanguageModel
} from "@/features/chat/libs/language-model"
import { availableProviders, findProvider, parseModelId } from "@/features/user"
import { getProfile } from "@/features/user/actions/get-profile"
import { getProviderCredentials } from "@/features/user/libs/provider-credentials"

// Hasta 60 s por respuesta. Next.js exige aquí un número escrito, no `SITE`.
export const maxDuration = 60

/** Lo que manda cada carril de la batalla. */
interface BattleRequest {
  /** "<proveedor>:<modelo>". */
  model: string
  prompt: string
  webMode?: boolean
  /** Instrucciones avanzadas (vacío = las de siempre). */
  instructions?: string
}

/**
 * Responde el prompt de una batalla con un modelo, sin guardar conversación.
 * Al terminar manda el uso, el costo y los tokens por segundo (medidos aquí,
 * desde el primer token). Si el navegador corta (Detener), se corta también
 * la petición al proveedor. Sin reintentos automáticos: gastarían el cupo
 * gratis (cada uno cuenta) y falsearían el tiempo; para eso está Reintentar. Los tiempos de cada fase los mide la card en vivo.
 * El uso cuenta en la pestaña Uso.
 */
export async function POST(request: Request) {
  const profile = await getProfile()
  if (!profile) {
    return new Response("Inicia sesión para usar la batalla.", { status: 401 })
  }

  const { model, prompt, webMode, instructions }: BattleRequest =
    await request.json()
  const text = String(prompt ?? "").trim()
  const custom = String(instructions ?? "")
  if (!text || text.length > SITE.limits.battle.promptMaxLength) {
    return new Response("Escribe un prompt más corto.", { status: 400 })
  }
  if (custom.length > INSTRUCTIONS_MAX_LENGTH) {
    return new Response("Las instrucciones son demasiado largas.", {
      status: 400
    })
  }

  const { source, modelId } = parseModelId(model)
  const credentials = await getProviderCredentials()
  const credential = credentials.find((item) => item.provider === source)
  const allowed = availableProviders().some((item) => item.id === source)
  if (!credential || !allowed) {
    const name = findProvider(source)?.name ?? "ese proveedor"
    return new Response(
      `Conecta tu clave de ${name} en Configuración → Proveedores.`,
      { status: 400 }
    )
  }

  let firstTokenAt: number | null = null
  const cost = createCostMeter(source, model)

  const result = streamText({
    model: createLanguageModel(credential, modelId),
    system: buildInstructions(custom, Boolean(webMode)),
    prompt: text,
    abortSignal: request.signal,
    maxRetries: 0,
    onChunk: ({ chunk }) => {
      const writes =
        chunk.type === "text-delta" || chunk.type === "reasoning-delta"
      if (writes && firstTokenAt === null) firstTokenAt = Date.now()
    }
  })

  return result.toUIMessageStreamResponse<BattleMessage>({
    messageMetadata: ({ part }) => {
      if (part.type === "start") return { model }
      if (part.type === "finish-step") cost.addStep(part.providerMetadata)
      if (part.type === "finish") {
        return {
          usage: part.totalUsage,
          cost: cost.total(part.totalUsage),
          finishReason: part.finishReason,
          tokensPerSecond: tokensPerSecond({
            firstTokenAt,
            finishedAt: Date.now(),
            outputTokens: part.totalUsage.outputTokens ?? 0
          })
        }
      }
    },
    onFinish: async ({ responseMessage, isAborted }) => {
      if (!isAborted) await recordUsage(model, responseMessage.metadata)
    },
    onError: toFriendlyError
  })
}
