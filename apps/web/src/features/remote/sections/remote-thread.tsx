"use client"

import { type FormEvent, useEffect, useState } from "react"
import { SendIcon, SquareIcon } from "lucide-react"
import { type ChatMessage, MessageList } from "@/features/chat"
import { AppShell, type Shell, type ShellData } from "@/features/shell"
import { RemoteHeader } from "../components/remote-header"
import { useRemoteChat } from "../hooks/use-remote-chat"
import { getRemoteStatus, getRemoteThread } from "../libs/remote-api"
import { readRemote } from "../libs/remote-instance"
import { remoteModelInfo } from "../libs/remote-model"
import type { RemoteThread as Thread } from "../types"

interface Loaded {
  thread: Thread
  messages: ChatMessage[]
  running: boolean
  serverName: string
  model: string | undefined
}

/** /remoto/[id]: una conversación con el agente de tu servidor. */
export function RemoteThread({
  shell,
  threadId
}: {
  shell: ShellData
  threadId: string
}) {
  return (
    <AppShell data={shell}>
      {(frame) => (
        <RemoteThreadScreen
          frame={frame}
          threadId={threadId}
        />
      )}
    </AppShell>
  )
}

function RemoteThreadScreen({
  frame,
  threadId
}: {
  frame: Shell
  threadId: string
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    // Lo guardado vive en el navegador: se lee aquí, no en el servidor de la web.
    const remote = readRemote()
    if (!remote) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError("Agrega tu servidor en Configuración → Tu servidor.")
      return
    }
    void Promise.all([getRemoteThread(threadId), getRemoteStatus()]).then(
      ([result, status]) => {
        if ("error" in result) return setError(result.error)
        setLoaded({
          thread: result.thread,
          messages: result.messages as ChatMessage[],
          running: result.running,
          serverName: remote.name,
          model: status.ok ? status.me.settings.model : undefined
        })
      }
    )
  }, [threadId])

  if (!loaded) {
    return (
      <main className="flex min-w-0 flex-1 flex-col">
        <RemoteHeader
          title="Tu servidor"
          serverName="sin conectar"
          onOpenSidebar={frame.openSidebar}
        />
        <p
          role={error ? "alert" : "status"}
          className={`mx-auto mt-8 w-full max-w-3xl px-4 text-sm ${error ? "font-medium text-destructive" : "text-muted-foreground"}`}
        >
          {error || "Cargando…"}
        </p>
      </main>
    )
  }
  return (
    <RemoteChat
      key={threadId}
      frame={frame}
      threadId={threadId}
      loaded={loaded}
    />
  )
}

function RemoteChat({
  frame,
  threadId,
  loaded
}: {
  frame: Shell
  threadId: string
  loaded: Loaded
}) {
  const model = remoteModelInfo(loaded.model, loaded.serverName)
  const chat = useRemoteChat(threadId, loaded.messages)
  const [text, setText] = useState("")

  function submit(event: FormEvent) {
    event.preventDefault()
    const value = text.trim()
    if (!value || chat.busy) return
    setText("")
    void chat.send(value)
  }

  return (
    <main className="flex min-w-0 flex-1 flex-col">
      <RemoteHeader
        title={loaded.thread.title || "Nueva conversación"}
        serverName={loaded.serverName}
        running={loaded.running}
        onOpenSidebar={frame.openSidebar}
      />
      {chat.messages.length === 0 ? (
        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4">
          <h2 className="font-heading text-2xl font-semibold tracking-tight">
            ¿Qué hacemos en {loaded.serverName}?
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            El agente de tu servidor trabaja allá, en tu carpeta, con sus claves
            y sus permisos. Lo que hablen queda guardado en el servidor.
          </p>
        </div>
      ) : (
        <MessageList
          messages={chat.messages}
          models={[model]}
          pickableModels={[model]}
          modelId={model.id}
          status={chat.status}
          error={chat.error}
          onToolApproval={chat.answerApproval}
          openArtifactId={null}
          onOpenArtifact={() => {}}
        />
      )}
      <form
        onSubmit={submit}
        className="mx-auto flex w-full max-w-3xl items-end gap-2 px-4 pb-4"
      >
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) submit(event)
          }}
          rows={2}
          aria-label="Mensaje para tu agente"
          placeholder="Escríbele a tu agente…"
          className="min-h-12 flex-1 resize-none rounded-2xl bg-sidebar px-4 py-3 text-sm outline-none placeholder:text-muted-foreground"
        />
        {chat.busy ? (
          <button
            type="button"
            onClick={() => void chat.stop()}
            aria-label="Detener"
            className="grid size-12 place-items-center rounded-full bg-foreground text-background"
          >
            <SquareIcon className="size-4" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!text.trim()}
            aria-label="Enviar"
            className="grid size-12 place-items-center rounded-full bg-foreground text-background disabled:opacity-40"
          >
            <SendIcon className="size-4" />
          </button>
        )}
      </form>
    </main>
  )
}
