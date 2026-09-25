"use client"

import { useState } from "react"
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
import { VoiceControls } from "@/features/voice"
import { useActionData } from "@/hooks/use-action-data"
import type { Effort } from "@/libs/ai/efforts"
import type { ModelInfo } from "@/libs/ai/models"
import { parseCommand } from "@/libs/commands"
import { useCommandMenu } from "../../hooks/use-command-menu"
import type { QueuedMessage } from "../../types"
import { Attachments } from "./attachments"
import { CommandMenu } from "./command-menu"
import { ComposerTools } from "./composer-tools"
import { MessageQueue } from "./message-queue"

const { maxFiles, maxFileMb } = SITE.limits.attachments
const NO_COMMANDS: SkillCommand[] = []

// Errores de PromptInput traducidos.
const FILE_ERRORS = {
  accept: "Ese tipo de archivo no se puede adjuntar.",
  max_file_size: `Cada archivo puede pesar hasta ${maxFileMb} MB.`,
  max_files: `Puedes adjuntar hasta ${maxFiles} archivos.`
}

interface ChatFormProps {
  status: ChatStatus
  models: ModelInfo[]
  failedProviders: string[]
  model: ModelInfo
  onModelChange: (modelId: string) => void
  effort: Effort
  onEffortChange: (effort: Effort) => void
  queue: QueuedMessage[]
  onRemoveQueued: (id: string) => void
  /** Sin clave, enviar abre Proveedores. */
  needsKey: boolean
  onNeedKey: () => void
  /** `skillId`: la skill del "/comando" con que empieza el texto, si hay. */
  onSend: (text: string, files: FileUIPart[], skillId?: string) => void
  onStop: () => void
  onListeningChange: (listening: boolean) => void
  /** Sin él no hay botón de llamada (solo dictado). */
  onStartCall?: () => void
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
  models,
  failedProviders,
  model,
  onModelChange,
  effort,
  onEffortChange,
  queue,
  onRemoveQueued,
  needsKey,
  onNeedKey,
  onSend,
  onStop,
  onListeningChange,
  onStartCall
}: ChatFormProps) {
  const controller = usePromptInputController()
  const [notice, setNotice] = useState("")
  const commands = useActionData(getSkillCommands).data ?? NO_COMMANDS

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

  function handleSubmit({ text, files }: PromptInputMessage) {
    if (needsKey) {
      onNeedKey()
      throw new Error("Falta la clave")
    }
    if (!canSend) throw new Error("Nada que enviar")

    setNotice("")
    onSend(text.trim(), files, skill?.id)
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
        queue={queue}
        onRemove={onRemoveQueued}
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
              placeholder={placeholderFor(needsKey, isBusy)}
              aria-label="Mensaje"
              onKeyDown={menu.onKeyDown}
              className="max-h-60 min-h-12 px-4 pt-3.5 pb-1 text-base md:text-base"
            />
          </PromptInputBody>

          {skill && !menu.open && (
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
              models={models}
              failedProviders={failedProviders}
              model={model}
              onModelChange={onModelChange}
              effort={effort}
              onEffortChange={onEffortChange}
            />

            <PromptInputTools className="gap-0.5">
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

function placeholderFor(needsKey: boolean, isBusy: boolean): string {
  if (needsKey) return "Conecta un proveedor de IA para empezar…"
  if (isBusy) return "Escribe el siguiente mensaje; esperará su turno…"
  return "Pregunta lo que quieras o escribe / para usar una skill…"
}
