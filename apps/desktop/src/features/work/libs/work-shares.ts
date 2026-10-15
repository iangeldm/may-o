import { setTimeout as delay } from "node:timers/promises"
import "server-only"
import { SITE } from "@/config/site"
import { api } from "@/libs/api/server"

/**
 * Al borrar conversaciones del equipo, corta también los enlaces que tenían:
 * su copia no debe quedar en May-O Server. Sin red la copia se queda allá;
 * nunca frena el borrado (pasado el tope sigue en segundo plano).
 */
export async function forgetWorkShares(threadIds: string[]): Promise<void> {
  if (threadIds.length === 0) return
  await Promise.race([
    forget(threadIds),
    delay(SITE.limits.workShare.forgetTimeoutMs)
  ])
}

async function forget(threadIds: string[]) {
  const shared = await api
    .get<{ threadIds: string[] }>("/work-shares")
    .then((result) => new Set(result.threadIds))
    .catch(() => new Set<string>())
  await Promise.allSettled(
    threadIds
      .filter((id) => shared.has(id))
      .map((id) => api.delete(`/work-shares/${encodeURIComponent(id)}`))
  )
}
