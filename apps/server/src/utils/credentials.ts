import {
  type ProviderCredential,
  availableProviders,
  findProvider,
  parseModelId
} from "@/libs/ai/providers"
import {
  type MonthSpend,
  blockedMessage,
  checkSpend,
  monthStart,
  spendByScope,
  spendStatuses,
  warningMessage
} from "@/libs/ai/spend"
import { ProviderKeyModel } from "@/models/provider-key.model"
import { SpendLimitModel } from "@/models/spend-limit.model"
import type { RequestAuth } from "@/types/auth"

/*
 * Las claves de IA y los límites de gasto: lo que revisa cada ruta antes de
 * llamar a un modelo (chat, batalla, títulos, voz, Work).
 */

/** Todo lo necesario para llamar a un modelo, o por qué no se puede. */
export type ModelCredential =
  | { error: string }
  | {
      credential: ProviderCredential
      /** Todas las claves (el chat las usa para buscar en los documentos). */
      credentials: ProviderCredential[]
      source: string
      modelId: string
      /** Pasado el 80% del límite de gasto: el aviso para mostrar. */
      spendWarning: string | null
    }

/** Lo gastado este mes y cada límite. */
export async function getMonthSpend(auth: RequestAuth): Promise<MonthSpend> {
  const [list, rows] = await Promise.all([
    SpendLimitModel.list(auth),
    SpendLimitModel.spentByModel(auth, monthStart())
  ])
  const spent = spendByScope(rows)
  return { spent, statuses: spendStatuses(list, spent) }
}

/**
 * La clave para usar ese modelo ("<proveedor>:<modelo>"), o por qué no se
 * puede (sin clave, o con el límite de gasto lleno).
 */
export async function getModelCredential(
  auth: RequestAuth,
  model: string
): Promise<ModelCredential> {
  const { source, modelId } = parseModelId(model)
  const [credentials, spend] = await Promise.all([
    ProviderKeyModel.list(auth),
    getMonthSpend(auth)
  ])
  const credential = credentials.find((item) => item.provider === source)
  const allowed = availableProviders().some((item) => item.id === source)
  if (!credential || !allowed) {
    const name = findProvider(source)?.name ?? "ese proveedor"
    return {
      error: `Conecta tu clave de ${name} en Configuración → Proveedores.`
    }
  }

  const { blocked, warning } = checkSpend(spend.statuses, model)
  if (blocked) return { error: blockedMessage(blocked) }

  return {
    credential,
    credentials,
    source,
    modelId,
    spendWarning: warning ? warningMessage(warning) : null
  }
}
