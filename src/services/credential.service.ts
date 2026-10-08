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
import { BaseService } from "./base.service"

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

/*
 * Las claves de IA y los límites de gasto. Es lo que revisa cada ruta antes de
 * llamar a un modelo (en la web: `libs/ai/server/credentials.ts`).
 */
export class CredentialService extends BaseService {
  list(): Promise<ProviderCredential[]> {
    return this.model(ProviderKeyModel).list()
  }

  /** Lo gastado este mes y cada límite. */
  async monthSpend(): Promise<MonthSpend> {
    const limits = this.model(SpendLimitModel)
    const [list, rows] = await Promise.all([
      limits.list(),
      limits.spentByModel(monthStart())
    ])
    const spent = spendByScope(rows)
    return { spent, statuses: spendStatuses(list, spent) }
  }

  /**
   * La clave para usar ese modelo ("<proveedor>:<modelo>"), o por qué no se
   * puede (sin clave, o con el límite de gasto lleno).
   */
  async forModel(model: string): Promise<ModelCredential> {
    const { source, modelId } = parseModelId(model)
    const [credentials, spend] = await Promise.all([
      this.list(),
      this.monthSpend()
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
}
