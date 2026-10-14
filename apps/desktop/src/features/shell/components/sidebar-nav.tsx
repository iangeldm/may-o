"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  FolderIcon,
  PuzzleIcon,
  SearchIcon,
  SquarePenIcon,
  SwordsIcon
} from "lucide-react"
import { ShortcutKeys } from "@/components/shortcut-keys"
import { SITE } from "@/config/site"
import { BrowserNavButton } from "@/features/desktop"
import { SHORTCUTS } from "@/libs/shortcuts"

// Las secciones de la app. Lo que venga se suma aquí.
const SECTIONS = [
  { href: SITE.routes.projects, label: "Proyectos", icon: FolderIcon },
  { href: SITE.routes.extensions, label: "Extensiones", icon: PuzzleIcon },
  { href: SITE.routes.battle, label: "Batalla de modelos", icon: SwordsIcon }
] as const

const ROW =
  "flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors"

/** Arriba del sidebar: nueva conversación, buscar y las secciones de la app. */
export function SidebarNav({
  onNewChat,
  onSearch,
  onNavigate
}: {
  onNewChat: () => void
  onSearch: () => void
  /** Al entrar a una sección (en móvil cierra el sidebar). */
  onNavigate: () => void
}) {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Secciones"
      className="flex flex-col gap-0.5 px-3"
    >
      <Link
        href={SITE.routes.chat}
        onClick={onNewChat}
        className={`${ROW} font-medium text-foreground hover:bg-muted`}
      >
        <SquarePenIcon className="size-4 shrink-0" />
        Nueva conversación
      </Link>

      <button
        type="button"
        onClick={onSearch}
        className={`${ROW} text-foreground/85 hover:bg-muted hover:text-foreground`}
      >
        <SearchIcon className="size-4 shrink-0" />
        Buscar
        <ShortcutKeys
          shortcut={SHORTCUTS.search}
          className="ml-auto hidden md:flex"
        />
      </button>

      {SECTIONS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href

        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={`${ROW} ${active ? "bg-muted font-medium text-foreground" : "text-foreground/85 hover:bg-muted hover:text-foreground"}`}
          >
            <Icon className="size-4 shrink-0" />
            {label}
          </Link>
        )
      })}

      <BrowserNavButton
        className={`${ROW} text-foreground/85 hover:bg-muted hover:text-foreground`}
      />
    </nav>
  )
}
