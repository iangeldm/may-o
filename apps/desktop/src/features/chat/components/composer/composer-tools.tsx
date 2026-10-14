"use client"

import { useState } from "react"
import {
  BookOpenIcon,
  CheckIcon,
  CompassIcon,
  MapIcon,
  PlugIcon,
  PlusIcon,
  PuzzleIcon,
  Settings2Icon,
  ShieldCheckIcon,
  ZapIcon
} from "lucide-react"
import {
  PromptInputActionAddAttachments,
  PromptInputActionAddScreenshot,
  PromptInputActionMenu,
  PromptInputActionMenuContent,
  PromptInputActionMenuTrigger,
  PromptInputTools
} from "@/components/ai-elements/prompt-input"
import { Switch } from "@/components/switch"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import type { SkillCommand } from "@/features/skills"
import { type Connection, getConnections } from "@/features/tools"
import { toggleConnection } from "@/features/tools/actions/toggle-connection"
import type { SettingsScope, SettingsTab } from "@/features/user"
import { useActionData } from "@/hooks/use-action-data"
import type { ModelChoice, PermissionMode } from "../../types"
import { ModelPicker } from "../models/model-picker"

interface ComposerToolsProps {
  choice: ModelChoice
  /** Las skills con comando: elegir una escribe "/comando " en el cuadro. */
  commands: SkillCommand[]
  onPickCommand: (command: string) => void
  /** Abre esa sección de Configuración (sin ella, no se ven los enlaces). */
  onOpenSettings?: (tab: SettingsTab, scope?: SettingsScope) => void
}

/** La izquierda de la barra: el "+" (archivos, habilidades, conectores) y el modelo. */
export function ComposerTools({
  choice,
  commands,
  onPickCommand,
  onOpenSettings
}: ComposerToolsProps) {
  const { model } = choice

  return (
    <PromptInputTools>
      <PromptInputActionMenu>
        <PromptInputActionMenuTrigger
          aria-label="Más opciones"
          tooltip="Adjuntar, habilidades y conectores"
          className="text-muted-foreground"
        >
          <PlusIcon className="size-4" />
        </PromptInputActionMenuTrigger>
        <PromptInputActionMenuContent
          side="top"
          sideOffset={8}
          className="w-64 rounded-xl"
        >
          <PromptInputActionAddAttachments
            label={model.vision ? "Imagen o PDF" : "Archivo PDF"}
          />
          {model.vision && (
            <PromptInputActionAddScreenshot label="Captura de pantalla" />
          )}

          <DropdownMenuSeparator />

          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <BookOpenIcon />
              Habilidades
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-64 rounded-xl">
              {commands.length === 0 && (
                <p className="px-2 py-1.5 text-xs text-muted-foreground">
                  Aún no tienes habilidades con comando.
                </p>
              )}
              <div className="max-h-64 overflow-y-auto">
                {commands.map((item) => (
                  <DropdownMenuItem
                    key={item.id}
                    onSelect={() => onPickCommand(item.command)}
                    title={item.description}
                  >
                    <BookOpenIcon />
                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                    <span className="text-xs text-muted-foreground">
                      /{item.command}
                    </span>
                  </DropdownMenuItem>
                ))}
              </div>
              {onOpenSettings && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => onOpenSettings("skills")}>
                    <Settings2Icon />
                    Administrar habilidades
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => onOpenSettings("skills", "discover")}
                  >
                    <CompassIcon />
                    Explorar habilidades
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <PlugIcon />
              Conectores
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-64 rounded-xl">
              {onOpenSettings && (
                <>
                  <DropdownMenuItem
                    onSelect={() => onOpenSettings("connectors", "discover")}
                  >
                    <CompassIcon />
                    Explorar conectores
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => onOpenSettings("connectors")}
                  >
                    <Settings2Icon />
                    Administrar conectores
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <ConnectionSwitches />
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          {onOpenSettings && (
            <DropdownMenuItem
              onSelect={() => onOpenSettings("extensions", "discover")}
            >
              <PuzzleIcon />
              Agregar extensiones
            </DropdownMenuItem>
          )}
        </PromptInputActionMenuContent>
      </PromptInputActionMenu>

      <ModelPicker choice={choice} />
    </PromptInputTools>
  )
}

/**
 * Tus conexiones, cada una con su interruptor: apagada, May-O no usa sus
 * herramientas. Se cargan al abrir el submenú.
 */
function ConnectionSwitches() {
  const { data, setData } = useActionData(getConnections)

  if (data === null) {
    return (
      <p className="px-2 py-1.5 text-xs text-muted-foreground">Cargando…</p>
    )
  }
  if (data.length === 0) {
    return (
      <p className="px-2 py-1.5 text-xs text-muted-foreground">
        Aún no tienes conectores.
      </p>
    )
  }

  // Cambia la lista primero y la devuelve si no se pudo guardar.
  async function toggle(connection: Connection, enabled: boolean) {
    const update = (value: boolean) =>
      setData((list) =>
        (list ?? []).map((item) =>
          item.id === connection.id ? { ...item, enabled: value } : item
        )
      )
    update(enabled)
    const result = await toggleConnection(connection.id, enabled)
    if (result.error) update(!enabled)
  }

  return (
    <div className="max-h-64 overflow-y-auto">
      {data.map((connection) => (
        <ConnectionRow
          key={connection.id}
          connection={connection}
          onToggle={(enabled) => toggle(connection, enabled)}
        />
      ))}
    </div>
  )
}

function ConnectionRow({
  connection,
  onToggle
}: {
  connection: Connection
  onToggle: (enabled: boolean) => void
}) {
  const [id] = useState(() => `connection-${connection.id}`)

  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
    >
      <PlugIcon className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">{connection.name}</span>
      <Switch
        id={id}
        checked={connection.enabled}
        onChange={(event) => onToggle(event.target.checked)}
        aria-label={`Usar ${connection.name}`}
      />
    </label>
  )
}

const PERMISSION_MODES = [
  {
    mode: "manual" as const,
    label: "Manual",
    hint: "Pregunta antes de usar herramientas que pueden cambiar algo.",
    Icon: ShieldCheckIcon
  },
  {
    mode: "auto" as const,
    label: "Automático",
    hint: "Usa las herramientas sin preguntar. Solo en chats de confianza.",
    Icon: ZapIcon
  },
  {
    mode: "plan" as const,
    label: "Plan",
    hint: "Solo investiga y te propone un plan; tú eliges cómo ejecutarlo.",
    Icon: MapIcon
  }
]

/**
 * El modo de la conversación (por defecto, Manual): cuándo pide permiso la IA
 * y, en Work, Plan (solo investiga y propone).
 */
export function PermissionPicker({
  mode,
  onChange,
  withPlan = false
}: {
  mode: PermissionMode
  onChange: (mode: PermissionMode) => void
  /** Plan solo existe en Work (el agente del PC). */
  withPlan?: boolean
}) {
  const modes = PERMISSION_MODES.filter(
    (item) => withPlan || item.mode !== "plan"
  )
  const current = modes.find((item) => item.mode === mode) ?? modes[0]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Modo: ${current.label}`}
        className={`flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm font-medium transition-colors hover:bg-muted aria-expanded:bg-muted ${
          mode === "auto"
            ? "text-warning"
            : mode === "plan"
              ? "text-info"
              : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <current.Icon className="size-4" />
        <span className="hidden sm:inline">{current.label}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="end"
        sideOffset={8}
        className="w-72 rounded-xl p-1"
      >
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          Modo
        </DropdownMenuLabel>
        {modes.map((item) => (
          <DropdownMenuItem
            key={item.mode}
            onSelect={() => onChange(item.mode)}
            className="items-start gap-3 rounded-lg py-2"
          >
            <item.Icon className="mt-0.5 size-4" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium">{item.label}</span>
              <span className="text-xs text-muted-foreground">{item.hint}</span>
            </span>
            {item.mode === mode && <CheckIcon className="mt-0.5 size-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
