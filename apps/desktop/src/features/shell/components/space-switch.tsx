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
 * Sin carril ni sombra: el activo usa el mismo lavado que un elemento activo
 * del sidebar, así no suma un cuarto tono ni se ve hundido en oscuro o Mica.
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
      className="mx-3 mb-3 grid grid-cols-2 gap-1"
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
              "flex h-8 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-foreground/40",
              active
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}
          >
            <space.icon className="size-4" />
            {space.label}
          </Link>
        )
      })}
    </nav>
  )
}
