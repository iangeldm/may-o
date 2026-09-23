"use server"

import { SITE } from "@/config/site"
import { getSession } from "@/libs/supabase/session"
import type { SentFile } from "../types"

const { bucket, prefix: PREFIX, signedUrlSeconds } = SITE.storage

/**
 * Imágenes y documentos enviados, del más nuevo al más viejo, con URL firmada.
 * Filtra con `contains` sobre `parts` (jsonb) y firma todo en una llamada.
 */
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

  const { data: signed } = await supabase.storage.from(bucket).createSignedUrls(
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
