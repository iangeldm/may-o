"use server"

import { api } from "@/libs/api/server"
import type { SentFile } from "../types"

/** Los archivos que enviaste en el chat, con su enlace para verlos. */
export async function getSentFiles(): Promise<SentFile[]> {
  return api.get<SentFile[]>("/sent-files").catch(() => [])
}
