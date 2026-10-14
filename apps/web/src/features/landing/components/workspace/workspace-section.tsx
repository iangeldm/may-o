"use client"

import { type KeyboardEvent, type ReactNode, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { BrandLogo } from "@/components/brand-logo"
import { cn } from "@/libs/utils"
import { WORKSPACE, type WorkspaceId } from "../../libs/content"
import { SectionTitle } from "../section-title"
import { SlashPreview } from "./slash-preview"
import {
  BattlePreview,
  ConnectorPreview,
  ProjectPreview
} from "./workspace-previews"

const EASE = [0.16, 1, 0.3, 1] as const

const PREVIEWS: Record<WorkspaceId, ReactNode> = {
  projects: <ProjectPreview />,
  skills: <SlashPreview />,
  connectors: <ConnectorPreview />,
  battle: <BattlePreview />
}

/** "Más que un chat": proyectos, skills, conectores y batalla, uno a la vez. */
export function WorkspaceSection() {
  const [active, setActive] = useState<WorkspaceId>("projects")
  const current = WORKSPACE.find((item) => item.id === active)
  const credit = current && "credit" in current ? current.credit : null
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  // Flechas arriba/abajo (o izquierda/derecha) para moverse entre pestañas.
  function onKeyDown(event: KeyboardEvent, index: number) {
    const step =
      event.key === "ArrowDown" || event.key === "ArrowRight"
        ? 1
        : event.key === "ArrowUp" || event.key === "ArrowLeft"
          ? -1
          : 0
    if (!step) return
    event.preventDefault()
    const next = (index + step + WORKSPACE.length) % WORKSPACE.length
    setActive(WORKSPACE[next].id)
    tabs.current[next]?.focus()
  }

  return (
    <section
      aria-labelledby="workspace-title"
      className="mx-auto max-w-6xl px-4 py-24 md:px-6 md:py-32"
    >
      <SectionTitle
        id="workspace-title"
        title="Más que un chat."
      >
        Alrededor de la conversación hay un taller: tus proyectos, tus comandos,
        tus herramientas y una arena para comparar modelos.
      </SectionTitle>

      <div className="mt-16 grid gap-10 *:min-w-0 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
        <div
          role="tablist"
          aria-label="Lo que puedes armar"
          aria-orientation="vertical"
          className="flex flex-col gap-1"
        >
          {WORKSPACE.map((item, index) => {
            const selected = item.id === active
            return (
              <button
                key={item.id}
                ref={(node) => {
                  tabs.current[index] = node
                }}
                id={`workspace-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls="workspace-panel"
                tabIndex={selected ? 0 : -1}
                onClick={() => setActive(item.id)}
                onKeyDown={(event) => onKeyDown(event, index)}
                className={cn(
                  "rounded-2xl px-5 py-4 text-left transition-colors duration-200",
                  selected ? "bg-muted" : "hover:bg-muted/60"
                )}
              >
                <span
                  className={cn(
                    "block text-xl font-semibold tracking-tight transition-colors",
                    !selected && "text-muted-foreground"
                  )}
                >
                  {item.title}
                </span>
                <span
                  className={cn(
                    "grid transition-[grid-template-rows,opacity] duration-300 ease-out",
                    selected
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0"
                  )}
                >
                  <span className="overflow-hidden">
                    <span className="block pt-2 text-muted-foreground">
                      {item.text}
                      {"credit" in item && ` Idea de ${item.credit.name}.`}
                    </span>
                  </span>
                </span>
              </button>
            )
          })}
        </div>

        <div
          id="workspace-panel"
          role="tabpanel"
          aria-labelledby={`workspace-tab-${active}`}
          className="flex flex-col gap-2 rounded-[28px] bg-sidebar p-3"
        >
          <div
            aria-hidden
            className="grid min-h-96 items-center"
          >
            <AnimatePresence
              mode="wait"
              initial={false}
            >
              <motion.div
                key={active}
                initial={{ y: 10, opacity: 0.35, filter: "blur(6px)" }}
                animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                exit={{ y: -6, opacity: 0, filter: "blur(4px)" }}
                transition={{ duration: 0.45, ease: EASE }}
              >
                {PREVIEWS[active]}
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-2 pt-1 text-xs text-muted-foreground">
            <p>Ejemplo ilustrativo con piezas de la app.</p>
            {credit && (
              <p className="flex items-center gap-1.5">
                Idea tomada de
                <a
                  href={credit.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-background py-1 pr-2.5 pl-2 font-medium text-foreground transition-colors hover:bg-muted"
                >
                  <BrandLogo
                    name="x"
                    className="size-3"
                  />
                  @{credit.name}
                </a>
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
