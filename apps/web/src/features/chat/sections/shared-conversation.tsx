"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { TooltipProvider } from "@/components/ui/tooltip"
import { SITE } from "@/config/site"
import { DEFAULT_MODEL, findModel } from "@/libs/ai/models"
import { formatShortDate } from "@/libs/format"
import { ArtifactPanel } from "../components/artifacts/artifact-panel"
import { AssistantMessage } from "../components/messages/assistant-message"
import { UserMessage } from "../components/messages/user-message"
import { chatArtifacts } from "../libs/artifacts"
import type { SharedChat } from "../types"

// Sin la lista de modelos (no hay sesión): el nombre sale del id guardado.
const KNOWN_MODELS = [DEFAULT_MODEL]

/**
 * Una conversación abierta por su enlace público: solo lectura, sin sesión.
 * Los artefactos se abren en el panel como en el chat.
 */
export function SharedConversation({ chat }: { chat: SharedChat }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const artifacts = useMemo(() => chatArtifacts(chat.messages), [chat.messages])
  const open = artifacts.find((artifact) => artifact.id === openId)
  const isWork = chat.kind === "work"

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-dvh">
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-4 bg-background/90 px-4 backdrop-blur md:px-6">
            <Link
              href={SITE.routes.home}
              className="font-heading text-xl font-semibold tracking-tight"
            >
              {SITE.brand.name}
            </Link>
            <Link
              href={SITE.routes.signUp}
              className="flex h-9 items-center rounded-lg bg-foreground px-4 text-sm font-medium text-background transition hover:opacity-85"
            >
              Probar gratis
            </Link>
          </header>

          <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pt-6 pb-16">
            <div className="flex flex-col gap-1">
              <p className="text-xs font-medium text-muted-foreground">
                {isWork
                  ? "Sesión de Work compartida"
                  : "Conversación compartida"}{" "}
                ·{" "}
                <time
                  suppressHydrationWarning
                  dateTime={chat.updatedAt}
                >
                  {formatShortDate(chat.updatedAt)}
                </time>
              </p>
              <h1 className="font-heading text-2xl font-semibold tracking-tight md:text-3xl">
                {chat.title}
              </h1>
            </div>

            {chat.messages.map((message) =>
              message.role === "user" ? (
                <UserMessage
                  key={message.id}
                  message={message}
                />
              ) : (
                <AssistantMessage
                  key={message.id}
                  message={message}
                  model={findModel(
                    KNOWN_MODELS,
                    message.metadata?.model ?? DEFAULT_MODEL.id
                  )}
                  files={[]}
                  isWriting={false}
                  artifacts={{ openId, onOpen: setOpenId }}
                />
              )
            )}

            <p className="rounded-2xl bg-sidebar p-5 text-sm leading-relaxed text-muted-foreground">
              {isWork
                ? "Es una copia: los pasos del agente se cuentan, pero lo que leyó y lo que devolvieron sus herramientas y comandos no se comparte."
                : "Los archivos adjuntos y lo que devolvieron las herramientas no se comparten."}{" "}
              <Link
                href={SITE.routes.home}
                className="font-medium text-foreground underline underline-offset-4"
              >
                {SITE.brand.name}
              </Link>{" "}
              es un asistente personal de IA gratis, por texto y por voz.
            </p>
          </div>
        </main>

        {open && (
          <ArtifactPanel
            key={open.id}
            artifact={open}
            onClose={() => setOpenId(null)}
          />
        )}
      </div>
    </TooltipProvider>
  )
}
