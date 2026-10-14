"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { FolderPlusIcon, MicIcon, TerminalIcon } from "lucide-react"
import { PageBar } from "@/components/page-bar"
import { SITE } from "@/config/site"
import { useFrame } from "@/features/shell"
import { newThreadHref } from "../components/work-sidebar"
import { useWorkListContext } from "../hooks/use-work-list"
import { VOICE_THREAD_ID } from "../types"

/**
 * Work sin proyectos: como en Codex, el agente trabaja siempre en una carpeta.
 * Elegirla crea el primer proyecto.
 */
export function WorkOnboarding() {
  const frame = useFrame()
  const list = useWorkListContext()
  const router = useRouter()
  const [error, setError] = useState("")

  async function add() {
    setError("")
    const result = await list.addProject()
    if (result?.error) return setError(result.error)
    if (result?.project) router.push(newThreadHref(result.project.id))
  }

  return (
    <main className="flex min-w-0 flex-1 flex-col">
      <PageBar
        onOpenSidebar={frame.openSidebar}
        title="Work"
      />
      <section className="flex flex-1 flex-col items-center justify-center px-4 pb-16 text-center">
        <span className="grid size-14 place-items-center rounded-2xl bg-muted">
          <TerminalIcon className="size-6" />
        </span>
        <h1 className="mt-5 font-heading text-3xl font-semibold tracking-tight text-balance">
          Un agente que trabaja en tu PC
        </h1>
        <p className="mt-3 max-w-md text-balance text-muted-foreground">
          Elige la carpeta de un proyecto: ahí crea, edita y ejecuta comandos.
          Lo delicado pide permiso, y puedes deshacer sus cambios. Las
          conversaciones se guardan solo en este equipo.
        </p>
        <button
          type="button"
          onClick={() => void add()}
          className="mt-8 flex h-10 items-center gap-2 rounded-xl bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-85"
        >
          <FolderPlusIcon className="size-4" />
          Elegir carpeta
        </button>
        {error && (
          <p
            role="alert"
            className="mt-3 text-sm font-medium text-destructive"
          >
            {error}
          </p>
        )}
        <Link
          href={`${SITE.routes.work}/${VOICE_THREAD_ID}`}
          className="mt-6 flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <MicIcon className="size-4" />
          Ver lo que le has pedido a Mayo por voz
        </Link>
      </section>
    </main>
  )
}
