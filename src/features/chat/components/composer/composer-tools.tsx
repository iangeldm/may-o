"use client"

import { PlusIcon } from "lucide-react"
import {
  PromptInputActionAddAttachments,
  PromptInputActionAddScreenshot,
  PromptInputActionMenu,
  PromptInputActionMenuContent,
  PromptInputActionMenuTrigger,
  PromptInputTools
} from "@/components/ai-elements/prompt-input"
import type { Effort } from "@/libs/ai/efforts"
import type { ModelInfo } from "@/libs/ai/models"
import { EffortPicker, ModelPicker } from "../models/model-picker"

interface ComposerToolsProps {
  models: ModelInfo[]
  failedProviders: string[]
  model: ModelInfo
  onModelChange: (modelId: string) => void
  effort: Effort
  onEffortChange: (effort: Effort) => void
}

/**
 * La parte izquierda de la barra del cuadro de texto: "+" para adjuntar,
 * el modelo y, si el modelo razona, el esfuerzo.
 */
export function ComposerTools({
  models,
  failedProviders,
  model,
  onModelChange,
  effort,
  onEffortChange
}: ComposerToolsProps) {
  return (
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
  )
}
