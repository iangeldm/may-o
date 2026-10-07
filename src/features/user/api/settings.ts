import { z } from "zod"
import { SITE } from "@/config/site"
import type { ArchivedChat, ChatMessage, PlainChat } from "@/features/chat"
import { EFFORTS, type Effort } from "@/libs/ai/efforts"
import { messageText } from "@/libs/ai/messages"
import {
  ALL_SCOPE,
  type MonthSpend,
  PAID_PROVIDERS,
  monthStart,
  spendByScope,
  spendStatuses
} from "@/libs/ai/spend"
import { formatCost } from "@/libs/format"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/*
 * Las acciones de Configuración de la web (may-o/src/features/user/actions y
 * las de conversaciones que usa Control de datos), mismas consultas y
 * mensajes, contra Supabase directo.
 */

const { nicknameMaxLength, occupationMaxLength, textMaxLength, memoryChars } =
  SITE.limits.personalization

/** Guarda Personalización: sobre ti, instrucciones, modelo y esfuerzo por defecto. */
export async function updatePreferences(input: {
  nickname: string
  occupation: string
  about: string
  systemPrompt: string
  defaultModel: string
  defaultEffort: Effort
}): Promise<ActionResult> {
  const nickname = input.nickname.trim()
  const occupation = input.occupation.trim()
  const about = input.about.trim()
  const systemPrompt = input.systemPrompt.trim()
  const { defaultModel, defaultEffort } = input

  if (
    nickname.length > nicknameMaxLength ||
    occupation.length > occupationMaxLength
  ) {
    return { error: "El nombre o la ocupación son demasiado largos." }
  }
  if (systemPrompt.length > textMaxLength || about.length > textMaxLength) {
    return {
      error: `Las instrucciones pueden tener hasta ${textMaxLength} caracteres.`
    }
  }
  if (!defaultModel || !EFFORTS.some((item) => item.value === defaultEffort)) {
    return { error: "Elige un modelo y un esfuerzo." }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("profiles")
    .update({
      nickname,
      occupation,
      about,
      system_prompt: systemPrompt,
      default_model: defaultModel,
      default_effort: defaultEffort,
      updated_at: new Date().toISOString()
    })
    .eq("id", user.id)
  if (error) return { error: SAVE_ERROR }
  return { message: "Preferencias guardadas." }
}

/** Guarda la memoria (editada a mano), la prende o apaga, o la borra. */
export async function updateMemory(input: {
  memory: string
  enabled: boolean
  clear?: boolean
}): Promise<ActionResult> {
  const memory = input.clear ? "" : input.memory.trim()
  if (memory.length > memoryChars) {
    return {
      error: `La memoria puede tener hasta ${memoryChars} caracteres.`,
      fields: { memory }
    }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("profiles")
    .update({
      memory,
      memory_enabled: input.enabled,
      memory_updated_at: new Date().toISOString()
    })
    .eq("id", user.id)
  if (error) return { error: SAVE_ERROR, fields: { memory } }
  return { message: input.clear ? "Memoria borrada." : "Memoria guardada." }
}

/** Muestra u oculta los modelos de pago de OpenRouter. */
export async function updateModelVisibility(
  showPaidModels: boolean
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("profiles")
    .update({
      show_paid_models: showPaidModels,
      updated_at: new Date().toISOString()
    })
    .eq("id", user.id)
  if (error) return { error: SAVE_ERROR }
  return {
    message: showPaidModels
      ? "Ahora ves todos los modelos de OpenRouter."
      : "Ahora ves solo los modelos gratuitos."
  }
}

/** Guarda la lista completa de modelos ocultos (la última en llegar gana). */
export async function updateHiddenModels(
  hidden: string[]
): Promise<ActionResult> {
  const valid =
    Array.isArray(hidden) &&
    hidden.every((id) => typeof id === "string" && id.length <= 300)
  if (!valid) return { error: "La lista de modelos no es válida." }

  const unique = [...new Set(hidden)]
  if (unique.length > SITE.limits.models.hiddenMax) {
    return {
      error: `Puedes ocultar hasta ${SITE.limits.models.hiddenMax} modelos.`
    }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("profiles")
    .update({ hidden_models: unique, updated_at: new Date().toISOString() })
    .eq("id", user.id)
  if (error) return { error: SAVE_ERROR }
  return {}
}

/** Dónde vale el filtro de modelos: chat y proyectos, o también la batalla. */
export async function updateModelFilter(
  inBattle: boolean
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("profiles")
    .update({
      hide_models_in_battle: inBattle,
      updated_at: new Date().toISOString()
    })
    .eq("id", user.id)
  if (error) return { error: SAVE_ERROR }
  return {
    message: inBattle
      ? "El filtro vale también en la batalla."
      : "El filtro vale solo en el chat y los proyectos."
  }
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
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("usage_by_model")
    .select("*")
    .eq("user_id", user.id)

  return (data ?? [])
    .map((row) => ({
      model: row.model ?? "",
      answers: row.answers ?? 0,
      inputTokens: Number(row.input_tokens ?? 0),
      outputTokens: Number(row.output_tokens ?? 0),
      reasoningTokens: Number(row.reasoning_tokens ?? 0),
      cost: row.cost === null ? null : Number(row.cost),
      lastUsedAt: row.last_used_at
    }))
    .sort(
      (a, b) =>
        b.inputTokens + b.outputTokens - (a.inputTokens + a.outputTokens)
    )
}

/** Lo gastado este mes y los límites (web: libs/ai/server/spend-limits.ts). */
export async function getSpendLimits(): Promise<MonthSpend> {
  const { supabase, user } = await getSession()
  if (!user) return { spent: {}, statuses: [] }

  const [{ data: limits }, { data: rows }] = await Promise.all([
    supabase
      .from("spend_limits")
      .select("scope, amount")
      .eq("user_id", user.id),
    supabase.rpc("spend_by_model", { p_since: monthStart() })
  ])

  const spent = spendByScope(rows ?? [])
  const statuses = spendStatuses(
    (limits ?? []).map((row) => ({
      scope: row.scope,
      amount: Number(row.amount)
    })),
    spent
  )
  return { spent, statuses }
}

/** Crea o cambia un límite de gasto mensual: el total o el de un proveedor. */
export async function saveSpendLimit(
  scope: string,
  raw: string
): Promise<ActionResult> {
  const amount = Number(raw.trim().replace(",", "."))
  const fields = { scope, amount: raw }
  const { maxAmount } = SITE.limits.spend

  const validScope =
    scope === ALL_SCOPE || PAID_PROVIDERS.some((item) => item.id === scope)
  if (!validScope) return { error: "Elige a qué aplica el límite.", fields }
  if (!Number.isFinite(amount) || amount <= 0 || amount > maxAmount) {
    return {
      error: `Escribe un monto entre $0.01 y ${formatCost(maxAmount)}.`,
      fields
    }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase.from("spend_limits").upsert(
    {
      user_id: user.id,
      scope,
      amount: Math.round(amount * 100) / 100,
      updated_at: new Date().toISOString()
    },
    { onConflict: "user_id,scope" }
  )
  if (error) return { error: SAVE_ERROR, fields }
  return { message: "Límite guardado." }
}

/** Quita un límite de gasto ("all" o el id de un proveedor). */
export async function removeSpendLimit(scope: string): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("spend_limits")
    .delete()
    .eq("user_id", user.id)
    .eq("scope", scope)
  if (error) return { error: SAVE_ERROR }
  return { message: "Límite quitado." }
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

const { bucket: BUCKET, prefix: PREFIX, signedUrlSeconds } = SITE.storage

/** Los archivos que enviaste, con el chat donde los enviaste. */
export async function getSentFiles(): Promise<SentFile[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("messages")
    .select("chat_id, parts, created_at, chats(title)")
    .eq("user_id", user.id)
    .eq("role", "user")
    .contains("parts", JSON.stringify([{ type: "file" }]))
    .order("created_at", { ascending: false })
    .limit(SITE.limits.sentFiles)

  const files: (Omit<SentFile, "url"> & { path: string })[] = []
  for (const row of data ?? []) {
    const parts = row.parts as {
      type: string
      url?: string
      filename?: string
      mediaType?: string
    }[]
    for (const part of parts) {
      if (part.type !== "file" || !part.url?.startsWith(PREFIX)) continue
      files.push({
        chatId: row.chat_id,
        chatTitle: row.chats?.title ?? "Conversación",
        filename: part.filename ?? "archivo",
        mediaType: part.mediaType ?? "",
        createdAt: row.created_at,
        path: part.url.slice(PREFIX.length)
      })
    }
  }
  if (files.length === 0) return []

  const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrls(
    files.map((file) => file.path),
    signedUrlSeconds
  )

  return files.map((file, index) => ({
    chatId: file.chatId,
    chatTitle: file.chatTitle,
    filename: file.filename,
    mediaType: file.mediaType,
    createdAt: file.createdAt,
    url: signed?.[index]?.signedUrl ?? ""
  }))
}

/** Las conversaciones archivadas, la última archivada primero. */
export async function getArchivedChats(): Promise<ArchivedChat[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("chats")
    .select("id, title, archived_at")
    .eq("user_id", user.id)
    .not("archived_at", "is", null)
    .order("archived_at", { ascending: false })

  return (data ?? []).map((chat) => ({
    id: chat.id,
    title: chat.title,
    archivedAt: chat.archived_at ?? ""
  }))
}

// La base de datos entrega hasta 1000 filas por consulta: se piden por páginas.
const PAGE = 1000

/** Todas tus conversaciones en texto (sin adjuntos ni herramientas). */
export async function exportChats(): Promise<PlainChat[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  async function page<T>(
    query: (from: number, to: number) => PromiseLike<{ data: T[] | null }>
  ) {
    const rows: T[] = []
    for (let from = 0; ; from += PAGE) {
      const { data } = await query(from, from + PAGE - 1)
      rows.push(...(data ?? []))
      if (!data || data.length < PAGE) return rows
    }
  }

  const [chats, messages] = await Promise.all([
    page((from, to) =>
      supabase
        .from("chats")
        .select("id, title, created_at, project:projects(name)")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true })
        .range(from, to)
    ),
    page((from, to) =>
      supabase
        .from("messages")
        .select("chat_id, role, parts, metadata, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true })
        .range(from, to)
    )
  ])

  return chats.map((chat) => ({
    title: chat.title,
    createdAt: chat.created_at,
    project: chat.project?.name ?? null,
    messages: messages
      .filter((message) => message.chat_id === chat.id)
      .map((message) => ({
        role: message.role as PlainChat["messages"][number]["role"],
        text: messageText({
          id: "",
          role: message.role as ChatMessage["role"],
          parts: message.parts as ChatMessage["parts"]
        }),
        createdAt: message.created_at,
        model: (message.metadata as ChatMessage["metadata"])?.model
      }))
      .filter((message) => message.text.trim() !== "")
  }))
}

const { importBatch, importMessageChars, renameLength } = SITE.limits.chat

// Lo que llega de un archivo de otra app se valida (como en la web).
const chatsSchema = z
  .array(
    z.object({
      title: z.string().trim().min(1).max(renameLength),
      createdAt: z.iso.datetime({ offset: true }),
      messages: z
        .array(
          z.object({
            role: z.enum(["user", "assistant"]),
            text: z.string().min(1).max(importMessageChars),
            createdAt: z.iso.datetime({ offset: true }),
            model: z.string().max(80).optional()
          })
        )
        .min(1)
    })
  )
  .min(1)
  .max(importBatch)

/** Guarda una tanda de conversaciones traídas de ChatGPT o Claude. */
export async function importChats(
  chats: PlainChat[]
): Promise<{ error?: string; imported?: number }> {
  const parsed = chatsSchema.safeParse(chats)
  if (!parsed.success) {
    return { error: "El archivo trae datos que no reconocemos." }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const rows = parsed.data.map((chat) => ({
    chat: {
      id: crypto.randomUUID(),
      title: chat.title,
      created_at: chat.createdAt,
      updated_at: chat.messages.at(-1)?.createdAt ?? chat.createdAt
    },
    messages: chat.messages
  }))

  const { error: chatsError } = await supabase
    .from("chats")
    .insert(rows.map((row) => row.chat))
  if (chatsError) return { error: "No pudimos guardar las conversaciones." }

  const { error: messagesError } = await supabase.from("messages").insert(
    rows.flatMap(({ chat, messages }) =>
      messages.map((message) => ({
        id: crypto.randomUUID(),
        chat_id: chat.id,
        role: message.role,
        parts: [{ type: "text", text: message.text }],
        metadata: message.model ? { model: message.model } : null,
        created_at: message.createdAt
      }))
    )
  )
  if (messagesError) {
    // Sin sus mensajes no sirven: se quitan para no dejar chats vacíos.
    await supabase
      .from("chats")
      .delete()
      .in(
        "id",
        rows.map((row) => row.chat.id)
      )
    return { error: "No pudimos guardar los mensajes." }
  }
  return { imported: rows.length }
}

/** Borra TODAS las conversaciones del usuario, con sus mensajes y archivos. */
export async function deleteChats(): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const storage = supabase.storage.from(BUCKET)
  const { data: folders } = await storage.list(user.id)
  for (const folder of folders ?? []) {
    const path = `${user.id}/${folder.name}`
    const { data: files } = await storage.list(path)
    if (files?.length) {
      await storage.remove(files.map((file) => `${path}/${file.name}`))
    }
  }

  const { error } = await supabase.from("chats").delete().eq("user_id", user.id)
  if (error) return { error: "No pudimos borrar las conversaciones." }
  return { message: "Se borraron todas tus conversaciones." }
}
