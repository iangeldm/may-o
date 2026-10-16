import type { ArchivedChat, PlainChat } from "@/features/chat"
import type { Effort } from "@/libs/ai/efforts"
import type { MonthSpend } from "@/libs/ai/spend"
import { api, apiError } from "@/libs/api"
import type { ActionResult } from "@/types/action-result"

/*
 * Configuración y Control de datos: las mismas rutas de May-O Server que usan
 * la web y el escritorio, con los mismos mensajes.
 */

/** Guarda Personalización: sobre ti, instrucciones, modelo y esfuerzo por defecto. */
export async function updatePreferences(input: {
  nickname: string
  occupation: string
  about: string
  systemPrompt: string
  defaultModel: string
  defaultEffort: Effort
}): Promise<ActionResult> {
  return api.patch<ActionResult>("/profile/preferences", input).catch(apiError)
}

/** Guarda la memoria (editada a mano), la prende o apaga, o la borra. */
export async function updateMemory(input: {
  memory: string
  enabled: boolean
  clear?: boolean
}): Promise<ActionResult> {
  return api
    .patch<ActionResult>("/profile/memory", {
      memory: input.memory,
      enabled: input.enabled,
      intent: input.clear ? "clear" : undefined
    })
    .catch(apiError)
}

/** Muestra u oculta los modelos de pago de OpenRouter. */
export async function updateModelVisibility(
  showPaidModels: boolean
): Promise<ActionResult> {
  return api
    .patch<ActionResult>("/profile/model-visibility", { showPaidModels })
    .catch(apiError)
}

/** Guarda la lista completa de modelos ocultos (la última en llegar gana). */
export async function updateHiddenModels(
  hidden: string[]
): Promise<ActionResult> {
  return api
    .patch<ActionResult>("/profile/hidden-models", { hidden })
    .catch(apiError)
}

/** Dónde vale el filtro de modelos: chat y proyectos, o también la batalla. */
export async function updateModelFilter(
  inBattle: boolean
): Promise<ActionResult> {
  return api
    .patch<ActionResult>("/profile/model-filter", { inBattle })
    .catch(apiError)
}

export interface ModelUsage {
  model: string
  answers: number
  inputTokens: number
  outputTokens: number
  reasoningTokens: number
  /** En dólares; `null` si el proveedor no informó el precio. */
  cost: number | null
  lastUsedAt: string | null
}

/** Uso por modelo (tokens y costo), del más usado al menos usado. */
export async function getUsage(): Promise<ModelUsage[]> {
  return api.get<ModelUsage[]>("/usage").catch(() => [])
}

/** Lo sumado de Work del escritorio (Uso → May-O Work). */
export type WorkUsage = Omit<ModelUsage, "model">

/** Lo que usaste en Work del escritorio; `null` si falló (servidores viejos no lo tienen). */
export async function getWorkUsage(): Promise<WorkUsage | null> {
  return api.get<WorkUsage>("/usage/work").catch(() => null)
}

/** Lo gastado este mes y los límites de gasto, con cuánto lleva cada uno. */
export async function getSpendLimits(): Promise<MonthSpend> {
  return api
    .get<MonthSpend>("/spend-limits")
    .catch(() => ({ spent: {}, statuses: [] }))
}

/** Crea o cambia un límite de gasto mensual: el total o el de un proveedor. */
export async function saveSpendLimit(
  scope: string,
  amount: string
): Promise<ActionResult> {
  return api
    .put<ActionResult>("/spend-limits", { scope, amount })
    .catch(apiError)
}

/** Quita un límite de gasto ("all" o el id de un proveedor). */
export async function removeSpendLimit(scope: string): Promise<ActionResult> {
  return api.delete<ActionResult>(`/spend-limits/${scope}`).catch(apiError)
}

export interface SentFile {
  chatId: string
  chatTitle: string
  filename: string
  mediaType: string
  /** URL firmada (vence en 1 hora). */
  url: string
  createdAt: string
}

/** Los archivos que enviaste, con el chat donde los enviaste. */
export async function getSentFiles(): Promise<SentFile[]> {
  return api.get<SentFile[]>("/sent-files").catch(() => [])
}

/** Las conversaciones archivadas, la última archivada primero. */
export async function getArchivedChats(): Promise<ArchivedChat[]> {
  return api.get<ArchivedChat[]>("/chats/archived").catch(() => [])
}

/** Todas tus conversaciones en texto (sin adjuntos ni herramientas). */
export async function exportChats(): Promise<PlainChat[]> {
  return api.get<PlainChat[]>("/chats/export").catch(() => [])
}

/** Guarda una tanda de conversaciones traídas de ChatGPT o Claude. */
export async function importChats(
  chats: PlainChat[]
): Promise<{ error?: string; imported?: number }> {
  return api
    .post<{ error?: string; imported?: number }>("/chats/import", { chats })
    .catch(apiError)
}

/** Borra TODAS las conversaciones, con sus mensajes y archivos. */
export async function deleteChats(): Promise<ActionResult> {
  return api.delete<ActionResult>("/chats").catch(apiError)
}
