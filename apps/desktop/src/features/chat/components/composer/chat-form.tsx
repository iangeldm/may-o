"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import type { ChatStatus, FileUIPart } from "ai"
import { ArrowUpIcon, BookOpenIcon } from "lucide-react"
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  PromptInputHeader,
  type PromptInputMessage,
  PromptInputProvider,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  usePromptInputController
} from "@/components/ai-elements/prompt-input"
import { SITE } from "@/config/site"
import type { SkillCommand } from "@/features/skills"
import { getSkillCommands } from "@/features/skills/actions/get-skill-commands"
import type { SettingsScope, SettingsTab } from "@/features/user"
import { VoiceControls } from "@/features/voice"
import { useActionData } from "@/hooks/use-action-data"
import { useShortcut } from "@/hooks/use-shortcut"
import { parseCommand } from "@/libs/commands"
import { SHORTCUTS } from "@/libs/shortcuts"
import { useCommandMenu } from "../../hooks/use-command-menu"
import type { ModelChoice, PermissionMode, QueuedMessage } from "../../types"
import { Attachments } from "./attachments"
import { ComposerTools, PermissionPicker } from "./composer-tools"
import { MessageQueue } from "./message-queue"

const { maxFiles, maxFileMb } = SITE.limits.attachments
const NO_COMMANDS: SkillCommand[] = []
// Los comandos propios del espacio (no son skills de la cuenta).
const AGENT_COMMAND = "agent:"

// Errores de PromptInput traducidos.
const FILE_ERRORS = {
  accept: "Ese tipo de archivo no se puede adjuntar.",
  max_file_size: `Cada archivo puede pesar hasta ${maxFileMb} MB.`,
  max_files: `Puedes adjuntar hasta ${maxFiles} archivos.`
}

interface ChatFormProps {
  status: ChatStatus
  choice: ModelChoice
  /** Los mensajes que esperan turno mientras la IA responde. */
  queue: { queue: QueuedMessage[]; remove: (id: string) => void }
  /** Sin clave, enviar abre Proveedores. */
  needsKey: boolean
  onNeedKey: () => void
  /** `skillId`: la skill del "/comando" con que empieza el texto, si hay. */
  onSend: (text: string, files: FileUIPart[], skillId?: string) => void
  onStop: () => void
  onListeningChange: (listening: boolean) => void
  /** Sin él no hay botón de llamada (solo dictado). */
  onStartCall?: () => void
  /** Abre esa sección de Configuración (habilidades, conectores…). */
  onOpenSettings?: (tab: SettingsTab, scope?: SettingsScope) => void
  /** Sin él no se ve el selector de permisos (p. ej. en un proyecto). */
  permission?: {
    mode: PermissionMode
    onChange: (mode: PermissionMode) => void
    /** Ofrecer el modo Plan (Work). */
    withPlan?: boolean
  }
  /** Comandos "/" del espacio (Work: /init, /compactar, /plan…), además de las skills. */
  extraCommands?: { command: string; description: string }[]
  /** Un texto para poner en el cuadro (al volver a un mensaje); `nonce` lo repite. */
  draft?: { text: string; nonce: number }
}

/**
 * El cuadro para escribir. El provider guarda el texto fuera del formulario
 * para que el dictado escriba en él.
 */
export function ChatForm(props: ChatFormProps) {
  return (
    <PromptInputProvider>
      <Composer {...props} />
    </PromptInputProvider>
  )
}

function Composer({
  status,
  choice,
  queue,
  needsKey,
  onNeedKey,
  onSend,
  onStop,
  onListeningChange,
  onStartCall,
  onOpenSettings,
  permission,
  extraCommands,
  draft
}: ChatFormProps) {
  const { model } = choice
  const controller = usePromptInputController()
  const [notice, setNotice] = useState("")
  const skillCommands = useActionData(getSkillCommands).data ?? NO_COMMANDS
  const commands = useMemo(
    () => [
      ...(extraCommands ?? []).map((item) => ({
        id: `${AGENT_COMMAND}${item.command}`,
        command: item.command,
        name: item.command,
        description: item.description
      })),
      ...skillCommands
    ],
    [extraCommands, skillCommands]
  )

  const text = controller.textInput.value
  const menu = useCommandMenu(text, commands, controller.textInput.setInput)
  const command = parseCommand(text)
  const skill = command
    ? commands.find((item) => item.command === command.command)
    : undefined
  const files = controller.attachments.files
  const isBusy = status === "submitted" || status === "streaming"
  const imagesBlocked =
    !model.vision && files.some((file) => file.mediaType.startsWith("image/"))
  const canSend = (text.trim() !== "" || files.length > 0) && !imagesBlocked
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useShortcut(SHORTCUTS.focusComposer, () => textareaRef.current?.focus())

  // Al volver a un mensaje: su texto, listo para cambiarlo.
  const setInput = controller.textInput.setInput
  useEffect(() => {
    if (!draft) return
    setInput(draft.text)
    textareaRef.current?.focus()
  }, [draft, setInput])
  useShortcut(
    SHORTCUTS.stop,
    () => {
      // Con un menú o un cuadro abierto, Esc es para cerrarlo.
      if (!document.querySelector("[role=dialog], [role=menu]")) onStop()
    },
    isBusy
  )

  function handleSubmit({ text, files }: PromptInputMessage) {
    if (needsKey) {
      onNeedKey()
      throw new Error("Falta la clave")
    }
    if (!canSend) throw new Error("Nada que enviar")

    setNotice("")
    // Los comandos del espacio no son skills: el servidor los entiende por el texto.
    onSend(
      text.trim(),
      files,
      skill?.id.startsWith(AGENT_COMMAND) ? undefined : skill?.id
    )
  }

  // "/comando " al inicio del cuadro, conservando lo que ya se escribió.
  function pickCommand(name: string) {
    const rest = text.replace(/^\/\S*\s*/, "")
    controller.textInput.setInput(`/${name} ${rest}`)
  }

  function addTranscript(transcript: string) {
    const current = controller.textInput.value
    controller.textInput.setInput(
      current ? `${current.trimEnd()} ${transcript.trim()}` : transcript.trim()
    )
  }

  return (
    <div>
      <MessageQueue
        queue={queue.queue}
        onRemove={queue.remove}
      />

      <div className="relative">
        {menu.open && (
          <CommandMenu
            matches={menu.matches}
            active={menu.active}
            onChoose={menu.choose}
          />
        )}
        <PromptInput
          onSubmit={handleSubmit}
          accept={model.vision ? "image/*,application/pdf" : "application/pdf"}
          multiple
          maxFiles={maxFiles}
          maxFileSize={maxFileMb * 1024 * 1024}
          onError={(error) => setNotice(FILE_ERRORS[error.code])}
        >
          {files.length > 0 && (
            <PromptInputHeader className="px-3 pt-3">
              <Attachments />
            </PromptInputHeader>
          )}

          <PromptInputBody>
            <PromptInputTextarea
              ref={textareaRef}
              placeholder={placeholderFor(needsKey, isBusy)}
              aria-label="Mensaje"
              onKeyDown={menu.onKeyDown}
              className="max-h-60 min-h-12 px-4 pt-3.5 pb-1 text-base md:text-base"
            />
          </PromptInputBody>

          {skill && !skill.id.startsWith(AGENT_COMMAND) && !menu.open && (
            <p className="flex w-full items-center gap-1.5 px-4 pb-1 text-xs font-medium text-muted-foreground">
              <BookOpenIcon className="size-3.5" />
              Usará la skill “{skill.name}”
            </p>
          )}

          {(notice || imagesBlocked) && (
            <p
              role="status"
              className="w-full px-4 pb-1 text-xs font-medium text-warning"
            >
              {imagesBlocked
                ? `${model.name} no ve imágenes. Quítalas o elige otro modelo.`
                : notice}
            </p>
          )}

          <PromptInputFooter className="p-2">
            <ComposerTools
              choice={choice}
              commands={commands}
              onPickCommand={pickCommand}
              onOpenSettings={onOpenSettings}
            />

            <PromptInputTools className="gap-0.5">
              {model.tools && permission && (
                <PermissionPicker
                  mode={permission.mode}
                  onChange={permission.onChange}
                  withPlan={permission.withPlan}
                />
              )}
              <VoiceControls
                onTranscript={addTranscript}
                onListeningChange={onListeningChange}
                onStartCall={needsKey && onStartCall ? onNeedKey : onStartCall}
              />

              <PromptInputSubmit
                status={status}
                onStop={onStop}
                disabled={!isBusy && !needsKey && !canSend}
                aria-label={isBusy ? "Detener respuesta" : "Enviar"}
                className="ml-1 size-9 rounded-full bg-foreground text-background hover:bg-foreground/85 disabled:opacity-25"
              >
                {isBusy ? (
                  <span className="size-3 rounded-md bg-current" />
                ) : (
                  <ArrowUpIcon className="size-4" />
                )}
              </PromptInputSubmit>
            </PromptInputTools>
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  )
}

/** La lista de comandos "/" que aparece sobre el cuadro de texto. */
function CommandMenu({
  matches,
  active,
  onChoose
}: {
  matches: SkillCommand[]
  active: number
  onChoose: (item: SkillCommand) => void
}) {
  return (
    <div
      role="listbox"
      aria-label="Comandos"
      className="absolute inset-x-0 bottom-full z-20 mb-2 max-h-64 overflow-y-auto rounded-xl bg-popover p-1 text-popover-foreground shadow-lg"
    >
      {matches.map((item, index) => (
        <button
          key={item.id}
          type="button"
          role="option"
          aria-selected={index === active}
          // Sin robar el foco al cuadro de texto.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onChoose(item)}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm aria-selected:bg-muted"
        >
          <BookOpenIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className="shrink-0 font-medium">/{item.command}</span>
          <span className="min-w-0 truncate text-muted-foreground">
            {item.description || item.name}
          </span>
        </button>
      ))}
    </div>
  )
}

function placeholderFor(needsKey: boolean, isBusy: boolean): string {
  if (needsKey) return "Conecta un proveedor de IA para empezar…"
  if (isBusy) return "Escribe el siguiente mensaje; esperará su turno…"
  return "Pregunta lo que quieras o escribe / para usar una skill…"
}
