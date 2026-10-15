import { createAnonClient } from "@/libs/supabase/client"
import type { RequestAuth } from "@/types/auth"
import type { Json } from "@/types/database.types"

/** El enlace de una conversación de Work y cuándo se subió su copia. */
export interface WorkShareLink {
  shareId: string
  updatedAt: string
}

/** Lo que entrega la función `get_shared_work` de la base de datos. */
export interface SharedWorkRow {
  title: string
  updated_at: string
  messages: unknown[]
}

/** Las copias de Work compartidas (`work_shares`) de quien llama. */
export class WorkShareModel {
  /** Los ids locales de las conversaciones que se comparten. */
  static async threadIds(auth: RequestAuth): Promise<string[]> {
    const { data } = await auth.supabase
      .from("work_shares")
      .select("thread_id")
      .eq("user_id", auth.user.id)
    return (data ?? []).map((row) => row.thread_id)
  }

  /** `null` si esa conversación no se comparte. */
  static async find(
    auth: RequestAuth,
    threadId: string
  ): Promise<WorkShareLink | null> {
    const { data } = await auth.supabase
      .from("work_shares")
      .select("id, updated_at")
      .eq("user_id", auth.user.id)
      .eq("thread_id", threadId)
      .maybeSingle()
    return data ? { shareId: data.id, updatedAt: data.updated_at } : null
  }

  /** Crea la copia o reemplaza la que había (el enlace no cambia). */
  static async save(
    auth: RequestAuth,
    threadId: string,
    copy: { title: string; messages: Json }
  ): Promise<WorkShareLink | null> {
    const { data } = await auth.supabase
      .from("work_shares")
      .upsert(
        {
          user_id: auth.user.id,
          thread_id: threadId,
          title: copy.title,
          messages: copy.messages,
          updated_at: new Date().toISOString()
        },
        { onConflict: "user_id,thread_id" }
      )
      .select("id, updated_at")
      .single()
    return data ? { shareId: data.id, updatedAt: data.updated_at } : null
  }

  static async delete(auth: RequestAuth, threadId: string): Promise<boolean> {
    const { error } = await auth.supabase
      .from("work_shares")
      .delete()
      .eq("user_id", auth.user.id)
      .eq("thread_id", threadId)
    return !error
  }

  /** RPC `get_shared_work` (security definer): solo la de ese enlace. */
  static async findShared(shareId: string): Promise<SharedWorkRow | null> {
    const { data } = await createAnonClient().rpc("get_shared_work", {
      p_share_id: shareId
    })
    return (data as unknown as SharedWorkRow | null) ?? null
  }
}
