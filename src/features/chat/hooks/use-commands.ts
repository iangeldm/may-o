"use client"

import { useActionData } from "@/hooks/use-action-data"
import type { ChatCommand } from "../types"
import { useChatPlugs } from "./use-chat-plugs"

const NONE: ChatCommand[] = []

/** Los comandos "/" disponibles (vacío mientras cargan). */
export function useCommands(): ChatCommand[] {
  const { loadCommands } = useChatPlugs()
  const { data } = useActionData(loadCommands)
  return data ?? NONE
}
