"use client"

import { useState } from "react"
import { CheckIcon } from "lucide-react"
import type { Skill } from "@/features/skills"
import { setProjectSkills } from "@/features/skills/actions/set-project-skills"
import type { SettingsScope } from "@/features/user"
import { PanelCard } from "./panel-card"

interface SkillsCardProps {
  projectId: string
  skills: Skill[]
  initialSelected: string[]
  /** Abre Habilidades en Configuración (Mías o Descubrir). */
  onOpenSkills: (scope: SettingsScope) => void
}

/**
 * Las marcadas están disponibles en el proyecto aunque estén apagadas en
 * general. Guarda al tocar.
 */
export function SkillsCard({
  projectId,
  skills,
  initialSelected,
  onOpenSkills
}: SkillsCardProps) {
  const [selected, setSelected] = useState(initialSelected)
  const [error, setError] = useState("")

  async function toggle(skillId: string) {
    const before = selected
    const next = selected.includes(skillId)
      ? selected.filter((id) => id !== skillId)
      : [...selected, skillId]
    setSelected(next)
    const result = await setProjectSkills(projectId, next)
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
        <button
          type="button"
          onClick={() => onOpenSkills("mine")}
          className="text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          Administrar
        </button>
      }
    >
      {skills.length === 0 ? (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Las skills vienen de tus extensiones.{" "}
          <button
            type="button"
            onClick={() => onOpenSkills("discover")}
            className="font-medium text-foreground underline underline-offset-4"
          >
            Crea o instala una
          </button>{" "}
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
