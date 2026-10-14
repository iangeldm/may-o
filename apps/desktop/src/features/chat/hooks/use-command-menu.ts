"use client"

import { type KeyboardEvent, useState } from "react"
import type { SkillCommand } from "@/features/skills"
import { commandQuery } from "@/libs/commands"

/**
 * Se abre con "/" al inicio. Flechas, Enter o Tab para elegir, Escape para
 * cerrar.
 */
export function useCommandMenu(
  text: string,
  commands: SkillCommand[],
  setText: (text: string) => void
) {
  const [active, setActive] = useState(0)
  const [dismissedFor, setDismissedFor] = useState<string | null>(null)

  const query = commandQuery(text)
  const matches =
    query === null
      ? []
      : commands.filter(
          (item) =>
            item.command.startsWith(query) ||
            item.name.toLowerCase().includes(query)
        )
  const open = matches.length > 0 && dismissedFor !== text
  const current = Math.min(active, matches.length - 1)

  function choose(item: SkillCommand) {
    setText(`/${item.command} `)
    setActive(0)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!open) return
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      const step = event.key === "ArrowDown" ? 1 : -1
      setActive((current + step + matches.length) % matches.length)
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault()
      choose(matches[current])
    } else if (event.key === "Escape") {
      event.preventDefault()
      setDismissedFor(text)
    }
  }

  return { open, matches, active: current, choose, onKeyDown }
}
