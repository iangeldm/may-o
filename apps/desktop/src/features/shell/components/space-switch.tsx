"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { MessageSquareIcon, TerminalIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { useLocalStt } from "@/hooks/use-local-stt"
import { cn } from "@/libs/utils"

type Space = "chat" | "work"

const SPACES = [
  {
    space: "chat",
    href: SITE.routes.chat,
    label: "Chat",
    icon: MessageSquareIcon,
    hint: "Conversaciones, proyectos, extensiones y batallas (en tu cuenta)"
  },
  {
    space: "work",
    href: SITE.routes.work,
    label: "Work",
    icon: TerminalIcon,
    hint: "El agente actúa en tu PC. Todo se guarda solo en este equipo"
  }
] as const

// Work, la voz, su Pulso y tu servidor (se abre desde Work).
const WORK_PATHS = [SITE.routes.work, SITE.routes.pulse, SITE.routes.remote]

/*
 * Cada página monta su propio sidebar: al cambiar de espacio el switch nuevo
 * nace en el lado del anterior y la pastilla se desliza al suyo.
 */
let lastSpace: Space | null = null

function remember(space: Space) {
  lastSpace = space
}

/**
 * Arriba del sidebar (solo en el escritorio): Chat o Work, dos espacios
 * separados como en Codex. Cada uno tiene su propio sidebar. Una pista
 * redonda de lavado con una pastilla que se desliza al espacio elegido.
 */
export function SpaceSwitch({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname()
  const desktop = useLocalStt()
  const current: Space = WORK_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  )
    ? "work"
    : "chat"
  const [shown, setShown] = useState<Space>(lastSpace ?? current)

  /* Un cuadro después de pintar, para que la pastilla viaje y no aparezca.
     Solo cuando cambia la página: un toque ya la movió antes de llegar. */
  useEffect(() => {
    remember(current)
    const frame = requestAnimationFrame(() => setShown(current))
    return () => cancelAnimationFrame(frame)
  }, [current])

  if (!desktop) return null

  function pick(space: Space) {
    // Se mueve al tocar, sin esperar a que cargue la otra página.
    remember(space)
    setShown(space)
    onNavigate()
  }

  return (
    <nav
      aria-label="Espacio"
      className="relative mx-3 mb-3 grid grid-cols-2 rounded-full bg-foreground/6 p-1"
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-background shadow-sm ring-1 ring-foreground/5 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none dark:bg-foreground/15 dark:shadow-none dark:ring-foreground/10",
          shown === "work" && "translate-x-full"
        )}
      />
      {SPACES.map(({ space, href, label, icon: Icon, hint }) => {
        const active = shown === space

        return (
          <Link
            key={space}
            href={href}
            onClick={() => pick(space)}
            title={hint}
            aria-current={current === space ? "page" : undefined}
            className={cn(
              "relative flex h-8 items-center justify-center gap-2 rounded-full text-sm font-medium transition-colors duration-300 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground active:scale-[0.98]",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon
              className={cn(
                "size-4 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]",
                active && "scale-110"
              )}
            />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
