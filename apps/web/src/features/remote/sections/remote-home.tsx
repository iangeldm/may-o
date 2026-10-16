"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { MessageSquareIcon, SquarePenIcon, Trash2Icon } from "lucide-react"
import { SITE } from "@/config/site"
import { AppShell, type Shell, type ShellData } from "@/features/shell"
import { formatRelativeDate } from "@/libs/format"
import { RemoteHeader } from "../components/remote-header"
import {
  createRemoteThread,
  deleteRemoteThread,
  listRemoteThreads
} from "../libs/remote-api"
import { readRemote } from "../libs/remote-instance"
import type { RemoteThread } from "../types"

const BUTTON =
  "inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors disabled:opacity-50"

/** /remoto: tus conversaciones con el agente de tu servidor y empezar otra. */
export function RemoteHome({ shell }: { shell: ShellData }) {
  return (
    <AppShell data={shell}>
      {(frame) => <RemoteHomeScreen frame={frame} />}
    </AppShell>
  )
}

function RemoteHomeScreen({ frame }: { frame: Shell }) {
  const router = useRouter()
  const [serverName, setServerName] = useState<string | null>(null)
  const [threads, setThreads] = useState<RemoteThread[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")

  useEffect(() => {
    // Lo guardado vive en el navegador: se lee aquí, no en el servidor de la web.
    const remote = readRemote()
    if (!remote) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError("Agrega tu servidor para hablar con tu agente.")
      return
    }
    setServerName(remote.name)
    void listRemoteThreads().then((result) => {
      if ("error" in result) setError(result.error)
      else setThreads(result)
    })
  }, [])

  async function start() {
    setBusy(true)
    setProblem("")
    const result = await createRemoteThread()
    setBusy(false)
    if ("error" in result) return setProblem(result.error)
    router.push(`${SITE.routes.remote}/${result.id}`)
  }

  async function remove(id: string) {
    const result = await deleteRemoteThread(id)
    if (result.error) return setProblem(result.error)
    setThreads((all) => all.filter((thread) => thread.id !== id))
  }

  return (
    <main className="flex min-w-0 flex-1 flex-col">
      <RemoteHeader
        title="Tu servidor"
        serverName={serverName ?? "sin conectar"}
        onOpenSidebar={frame.openSidebar}
      />
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
        {error ? (
          <div className="flex flex-col items-start gap-3 rounded-xl bg-sidebar p-4">
            <p
              role="alert"
              className="text-sm font-medium text-destructive"
            >
              {error}
            </p>
            <button
              type="button"
              onClick={() => frame.openSettings("remote")}
              className={`${BUTTON} bg-foreground text-background hover:opacity-90`}
            >
              Abrir Tu servidor
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-heading text-xl font-semibold tracking-tight">
                  {serverName}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Tu agente en tu servidor (mayo serve). Lo mismo que le
                  escribes por Telegram, aquí con más espacio.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void start()}
                disabled={busy}
                className={`${BUTTON} bg-foreground text-background hover:opacity-90`}
              >
                <SquarePenIcon className="size-4" />
                Nueva conversación
              </button>
            </div>
            {problem && (
              <p
                role="alert"
                className="text-sm font-medium text-destructive"
              >
                {problem}
              </p>
            )}
            {threads.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Aún no hay conversaciones en tu servidor.
              </p>
            ) : (
              <ul
                aria-label="Conversaciones en tu servidor"
                className="flex flex-col gap-1"
              >
                {threads.map((thread) => (
                  <li
                    key={thread.id}
                    className="group flex items-center gap-1 rounded-lg hover:bg-muted"
                  >
                    <Link
                      href={`${SITE.routes.remote}/${thread.id}`}
                      className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-sm"
                    >
                      <MessageSquareIcon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">
                        {thread.title}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatRelativeDate(thread.updatedAt)}
                      </span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void remove(thread.id)}
                      aria-label={`Borrar «${thread.title}»`}
                      className="mr-1 grid size-8 place-items-center rounded-md text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive focus-visible:opacity-100"
                    >
                      <Trash2Icon className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </main>
  )
}
