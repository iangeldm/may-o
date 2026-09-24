"use client"

import { useState } from "react"
import Link from "next/link"
import { CheckIcon } from "lucide-react"
import { SITE } from "@/config/site"
import type { ActionResult } from "@/types/action-result"
import type { ProjectSkill } from "../../types"
import { PanelCard } from "./panel-card"

/**
 * Skills del proyecto: las marcadas están siempre disponibles en sus
 * conversaciones, aunque estén apagadas en general. Guarda al tocar con
 * `onSave` (guardar skills es cosa de la feature skills).
 */
export function SkillsCard({
  skills,
  initialSelected,
  onSave
}: {
  skills: ProjectSkill[]
  initialSelected: string[]
  onSave: (skillIds: string[]) => Promise<ActionResult>
}) {
  const [selected, setSelected] = useState(initialSelected)
  const [error, setError] = useState("")

  async function toggle(skillId: string) {
    const before = selected
    const next = selected.includes(skillId)
      ? selected.filter((id) => id !== skillId)
      : [...selected, skillId]
    setSelected(next)
    const result = await onSave(next)
    if (result.error) {
      setSelected(before)
      setError(result.error)
    } else {
      setError("")
    }
  }

  return (
    <PanelCard
      title="Skills"
      aside={
        <Link
          href={SITE.routes.extensions}
          className="text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          Extensiones
        </Link>
      }
    >
      {skills.length === 0 ? (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Las skills vienen de tus extensiones.{" "}
          <Link
            href={SITE.routes.extensions}
            className="font-medium text-foreground underline underline-offset-4"
          >
            Crea o instala una
          </Link>{" "}
          y elígelas aquí.
        </p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {skills.map((skill) => {
            const on = selected.includes(skill.id)

            return (
              <li key={skill.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => toggle(skill.id)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-muted"
                >
                  <span
                    className={`grid size-4 shrink-0 place-items-center rounded-[5px] transition-colors ${on ? "bg-foreground text-background" : "bg-muted-foreground/20"}`}
                  >
                    {on && <CheckIcon className="size-3" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{skill.name}</span>
                  {skill.command && (
                    <code className="shrink-0 font-mono text-xs text-muted-foreground">
                      /{skill.command}
                    </code>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
    </PanelCard>
  )
}
