"use client"

import { useEffect, useRef, useState } from "react"
import { useInView, useReducedMotion } from "motion/react"
import { cn } from "@/libs/utils"
import { SLASH_COMMANDS } from "../../libs/content"

/** Los comandos con "/" (ya disponibles), animados en bucle. */
export function SlashConcept() {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { amount: 0.6 })
  const reduce = useReducedMotion()
  const [active, setActive] = useState(0)

  useEffect(() => {
    if (!inView || reduce) return
    const timer = window.setInterval(
      () => setActive((index) => (index + 1) % SLASH_COMMANDS.length),
      1600
    )
    return () => window.clearInterval(timer)
  }, [inView, reduce])

  return (
    <div
      ref={ref}
      className="flex flex-col gap-2 rounded-[28px] bg-sidebar p-3"
    >
      <ul
        aria-hidden
        className="flex flex-col gap-0.5 rounded-[20px] bg-background p-1.5 shadow-lg"
      >
        {SLASH_COMMANDS.map((item, index) => (
          <li
            key={item.command}
            className={cn(
              "flex items-baseline gap-3 rounded-xl px-3 py-2 transition-colors duration-300",
              index === active && "bg-muted"
            )}
          >
            <span className="font-mono text-sm font-medium">
              {item.command}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {item.hint}
            </span>
          </li>
        ))}
      </ul>
      <p
        aria-hidden
        className="rounded-[20px] bg-background px-4 py-3.5 font-mono text-sm"
      >
        {SLASH_COMMANDS[active].command}
        <span className="ml-px inline-block h-4 w-px translate-y-0.5 animate-pulse bg-foreground" />
      </p>
      <p className="px-2 pt-1 text-xs text-muted-foreground">
        Ya disponible: instala una extensión en Extensiones y escribe “/” en el
        chat.
      </p>
    </div>
  )
}
