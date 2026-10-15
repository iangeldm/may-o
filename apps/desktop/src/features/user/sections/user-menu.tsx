"use client"

import {
  BlocksIcon,
  BookOpenIcon,
  ChevronsUpDownIcon,
  LogOutIcon,
  PlugIcon,
  PuzzleIcon,
  SettingsIcon,
  SlidersHorizontalIcon
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import type { ModelInfo } from "@/libs/ai/models"
import type { Profile } from "@/types/profile"
import { signOut } from "../actions/sign-out"
import { SettingsDialog } from "../components/settings/settings-dialog"
import type { SettingsTab, SettingsView } from "../types"

interface UserMenuProps {
  profile: Profile
  /** Todos los modelos de tus claves (Uso y Modelos) y los que se ven en el chat. */
  models: ModelInfo[]
  chatModels: ModelInfo[]
  /** Los de Work y la voz (con los de este equipo). */
  workModels: ModelInfo[]
  /** Configuración: la controla el marco (se abre también desde otras partes). */
  settings: SettingsView
  onSettingsTabChange: (tab: SettingsTab | null) => void
  failedProviders: string[]
}

/** El usuario al pie del sidebar: menú y modal de configuración (la pestaña la controla el chat). */
export function UserMenu({
  profile,
  models,
  chatModels,
  workModels,
  settings,
  onSettingsTabChange,
  failedProviders
}: UserMenuProps) {
  const name = profile.fullName || profile.email

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className="flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors hover:bg-muted aria-expanded:bg-muted">
          <Avatar name={name} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-medium">{name}</span>
            <span className="truncate text-xs text-muted-foreground">
              {menuSubtitle(profile)}
            </span>
          </span>
          <ChevronsUpDownIcon className="size-4 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>

        <DropdownMenuContent
          side="top"
          align="start"
          sideOffset={8}
          className="w-(--radix-dropdown-menu-trigger-width) rounded-xl p-1"
        >
          <DropdownMenuLabel className="truncate font-normal">
            {profile.email}
          </DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => onSettingsTabChange("general")}>
            <SettingsIcon />
            Configuración
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => onSettingsTabChange("personalization")}
          >
            <SlidersHorizontalIcon />
            Personalización
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onSettingsTabChange("providers")}>
            <BlocksIcon />
            Proveedores
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => onSettingsTabChange("skills")}>
            <BookOpenIcon />
            Habilidades
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onSettingsTabChange("connectors")}>
            <PlugIcon />
            Conectores
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onSettingsTabChange("extensions")}>
            <PuzzleIcon />
            Extensiones
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => signOut()}>
            <LogOutIcon />
            Cerrar sesión
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <SettingsDialog
        view={settings}
        onTabChange={onSettingsTabChange}
        profile={profile}
        models={models}
        chatModels={chatModels}
        workModels={workModels}
        failedProviders={failedProviders}
      />
    </>
  )
}

/** Círculo con las iniciales ("Ana María" → "AM"). */
function Avatar({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("")

  return (
    <span
      aria-hidden
      className="grid size-8 shrink-0 place-items-center rounded-full bg-foreground text-xs font-semibold text-background"
    >
      {initials || "?"}
    </span>
  )
}

function menuSubtitle(profile: Profile): string {
  if (profile.providers.length === 0) return "Conecta un proveedor de IA"
  if (profile.username) return `@${profile.username}`
  return profile.email
}
