"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { MessageSquareIcon, TerminalIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { useLocalStt } from "@/hooks/use-local-stt"
import { cn } from "@/libs/utils"

const SPACES = [
  {
    href: SITE.routes.chat,
    label: "Chat",
    icon: MessageSquareIcon,
    hint: "Conversaciones, proyectos, extensiones y batallas (en tu cuenta)"
  },
  {
    href: SITE.routes.work,
    label: "Work",
    icon: TerminalIcon,
    hint: "El agente actúa en tu PC. Todo se guarda solo en este equipo"
  }
] as const

// Work, la voz, su Pulso y tu servidor (se abre desde Work).
const WORK_PATHS = [SITE.routes.work, SITE.routes.pulse, SITE.routes.remote]

/**
 * Arriba del sidebar (solo en el escritorio): Chat o Work, dos espacios
 * separados como en Codex. Cada uno tiene su propio sidebar.
 */
export function SpaceSwitch({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname()
  const desktop = useLocalStt()
  if (!desktop) return null

  const inWork = WORK_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  )

  return (
    <nav
      aria-label="Espacio"
      className="mx-3 mb-3 grid grid-cols-2 gap-px rounded-lg bg-muted/70 p-0.5"
    >
      {SPACES.map((space) => {
        const active = (space.href === SITE.routes.work) === inWork
        return (
          <Link
            key={space.href}
            href={space.href}
            onClick={onNavigate}
            title={space.hint}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-7 items-center justify-center gap-1.5 rounded-md text-sm font-medium transition-colors",
              active
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <space.icon className="size-3.5" />
            {space.label}
          </Link>
        )
      })}
    </nav>
  )
}
