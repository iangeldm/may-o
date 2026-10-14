"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import type { FileUIPart } from "ai"
import { SITE } from "@/config/site"
import type { SettingsScope, SettingsTab } from "@/features/user"
import type { Effort } from "@/libs/ai/efforts"
import { DEFAULT_MODEL, type ModelInfo } from "@/libs/ai/models"
import type { Profile } from "@/types/profile"
import { ChatForm } from "../components/composer/chat-form"
import { savePendingStart } from "../libs/pending-start"

// Aquí no hay cola: el mensaje se envía en la conversación nueva.
const NO_QUEUE = { queue: [], remove: () => {} }

interface ChatStarterProps {
  projectId: string
  profile: Profile
  models: ModelInfo[]
  failedProviders: string[]
  onNeedKey: () => void
  onOpenSettings: (tab: SettingsTab, scope?: SettingsScope) => void
}

/**
 * El cuadro del chat en la página de un proyecto: al enviar, abre una
 * conversación nueva allí.
 */
export function ChatStarter({
  projectId,
  profile,
  models,
  failedProviders,
  onNeedKey,
  onOpenSettings
}: ChatStarterProps) {
  const router = useRouter()
  const [modelId, setModelId] = useState(profile.defaultModel)
  const [effort, setEffort] = useState<Effort>(profile.defaultEffort)
  const [sent, setSent] = useState(false)

  const model = models.find((item) => item.id === modelId) ?? DEFAULT_MODEL

  function start(text: string, files: FileUIPart[], skillId?: string) {
    savePendingStart({ projectId, text, files, skillId, modelId, effort })
    setSent(true)
    router.push(`${SITE.routes.chat}?project=${projectId}`)
  }

  return (
    <ChatForm
      status={sent ? "submitted" : "ready"}
      choice={{
        models,
        failedProviders,
        model,
        onModelChange: setModelId,
        effort,
        onEffortChange: setEffort
      }}
      queue={NO_QUEUE}
      needsKey={profile.providers.length === 0 && model.source !== "browser"}
      onNeedKey={onNeedKey}
      onOpenSettings={onOpenSettings}
      onSend={start}
      onStop={() => {}}
      onListeningChange={() => {}}
    />
  )
}
