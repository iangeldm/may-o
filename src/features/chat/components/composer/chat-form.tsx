"use client"

import { useState } from "react"
import type { ChatStatus, FileUIPart } from "ai"
import { ArrowUpIcon, PlusIcon } from "lucide-react"
import {
  PromptInput,
  PromptInputActionAddAttachments,
  PromptInputActionAddScreenshot,
  PromptInputActionMenu,
  PromptInputActionMenuContent,
  PromptInputActionMenuTrigger,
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
import type { Effort } from "@/features/user"
import { VoiceControls } from "@/features/voice"
import type { ModelInfo } from "../../libs/models"
import type { QueuedMessage } from "../../types"
import { EffortPicker, ModelPicker } from "../models/model-picker"
import { Attachments } from "./attachments"
import { MessageQueue } from "./message-queue"

const { maxFiles, maxFileMb } = SITE.limits.attachments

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
  onSend: (text: string, files: FileUIPart[]) => void
  onStop: () => void
  onListeningChange: (listening: boolean) => void
  onStartCall: () => void
}

/**
 * El cuadro para escribir (Prompt Input). El provider guarda el texto fuera
 * del formulario para que el dictado escriba en él. Si `onSubmit` lanza un
 * error, lo escrito no se borra.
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

  const text = controller.textInput.value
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
    onSend(text.trim(), files)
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
            className="max-h-60 min-h-12 px-4 pt-3.5 pb-1 text-base md:text-base"
          />
        </PromptInputBody>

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
          <PromptInputTools>
            <PromptInputActionMenu>
              <PromptInputActionMenuTrigger
                aria-label="Adjuntar"
                tooltip="Adjuntar"
                className="text-muted-foreground"
              >
                <PlusIcon className="size-4" />
              </PromptInputActionMenuTrigger>
              <PromptInputActionMenuContent
                side="top"
                sideOffset={8}
                className="w-60 rounded-xl"
              >
                <PromptInputActionAddAttachments
                  label={model.vision ? "Imagen o PDF" : "Archivo PDF"}
                />
                {model.vision && (
                  <PromptInputActionAddScreenshot label="Captura de pantalla" />
                )}
              </PromptInputActionMenuContent>
            </PromptInputActionMenu>

            <ModelPicker
              models={models}
              failedProviders={failedProviders}
              model={model}
              onChange={onModelChange}
            />
            {model.reasoning && (
              <EffortPicker
                effort={effort}
                onChange={onEffortChange}
              />
            )}
          </PromptInputTools>

          <PromptInputTools className="gap-0.5">
            <VoiceControls
              onTranscript={addTranscript}
              onListeningChange={onListeningChange}
              onStartCall={needsKey ? onNeedKey : onStartCall}
            />

            <PromptInputSubmit
              status={status}
              onStop={onStop}
              disabled={!isBusy && !needsKey && !canSend}
              aria-label={isBusy ? "Detener respuesta" : "Enviar"}
              className="ml-1 size-9 rounded-full bg-foreground text-background hover:bg-foreground/85 disabled:opacity-25"
            >
              {isBusy ? (
                <span className="size-3 rounded-[3px] bg-current" />
              ) : (
                <ArrowUpIcon className="size-4" />
              )}
            </PromptInputSubmit>
          </PromptInputTools>
        </PromptInputFooter>
      </PromptInput>
    </div>
  )
}

function placeholderFor(needsKey: boolean, isBusy: boolean): string {
  if (needsKey) return "Conecta un proveedor de IA para empezar…"
  if (isBusy) return "Escribe el siguiente mensaje; esperará su turno…"
  return "Pregunta lo que quieras…"
}
