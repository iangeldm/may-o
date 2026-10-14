"use client"

import {
  ChevronDownIcon,
  CodeIcon,
  CopyIcon,
  FolderOpenIcon,
  GitBranchIcon,
  TerminalIcon
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import type { OpenInApp } from "@/features/desktop"
import { useCopy } from "@/hooks/use-copy"
import { useOpenIn } from "../hooks/use-open-in"

const GROUPS: { kind: OpenInApp["kind"][]; label: string }[] = [
  { kind: ["editor"], label: "Editores" },
  { kind: ["terminal"], label: "Terminales" },
  { kind: ["git", "explorer"], label: "Otros" }
]

const FALLBACK_ICON = {
  editor: CodeIcon,
  terminal: TerminalIcon,
  git: GitBranchIcon,
  explorer: FolderOpenIcon
}

/**
 * «Abrir en…» (como opencode): un clic abre la carpeta en la app preferida
 * (la última usada); la flecha muestra todas las instaladas.
 */
export function OpenInMenu({ folder }: { folder: string }) {
  const openIn = useOpenIn()
  const { preferred } = openIn
  if (!preferred) return null

  return (
    <div className="flex shrink-0 items-center">
      <div className="flex h-8 items-center rounded-full bg-sidebar text-xs font-medium">
        <button
          type="button"
          onClick={() => void openIn.open(preferred, folder)}
          title={`Abrir ${folder} en ${preferred.label}`}
          className="flex h-full items-center gap-1.5 rounded-l-full pr-1.5 pl-3 transition-colors hover:bg-muted"
        >
          <AppIcon app={preferred} />
          <span className="hidden lg:inline">{preferred.label}</span>
          <span className="lg:hidden">Abrir</span>
        </button>
        <span
          aria-hidden
          className="h-3 w-px bg-muted-foreground/30"
        />
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Abrir en otra app"
            className="flex h-full items-center rounded-r-full pr-2.5 pl-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-expanded:bg-muted"
          >
            <ChevronDownIcon className="size-3.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-60 rounded-xl p-1"
          >
            <OpenInItems
              folder={folder}
              openIn={openIn}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {openIn.error && (
        <span
          role="alert"
          className="ml-2 max-w-40 truncate text-xs text-destructive"
          title={openIn.error}
        >
          {openIn.error}
        </span>
      )}
    </div>
  )
}

/** Las apps instaladas por grupo y «Copiar ruta» (también en la barra del proyecto). */
export function OpenInItems({
  folder,
  openIn
}: {
  folder: string
  openIn: ReturnType<typeof useOpenIn>
}) {
  const { copy } = useCopy()

  return (
    <>
      {GROUPS.map((group) => {
        const apps = openIn.apps.filter((app) => group.kind.includes(app.kind))
        if (apps.length === 0) return null
        return (
          <DropdownMenuGroup key={group.label}>
            <DropdownMenuLabel className="text-xs text-muted-foreground">
              {group.label}
            </DropdownMenuLabel>
            {apps.map((app) => (
              <DropdownMenuItem
                key={app.id}
                onSelect={() => void openIn.open(app, folder)}
              >
                <AppIcon app={app} />
                <span className="min-w-0 flex-1 truncate">{app.label}</span>
                {app.id === openIn.preferred?.id && (
                  <span className="text-xs text-muted-foreground">
                    Predeterminada
                  </span>
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        )
      })}
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => copy(folder)}>
        <CopyIcon />
        Copiar ruta
      </DropdownMenuItem>
    </>
  )
}

function AppIcon({ app }: { app: OpenInApp }) {
  if (!app.icon) {
    const Icon = FALLBACK_ICON[app.kind]
    return <Icon className="size-4 shrink-0" />
  }
  return (
    // Un data URL del ícono de Windows: next/image no aporta nada aquí.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={app.icon}
      alt=""
      className="size-4 shrink-0"
    />
  )
}
