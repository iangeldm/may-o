"use client"

import { FolderIcon, Undo2Icon } from "lucide-react"
import { motion } from "motion/react"
import { ThinkingMark } from "@/components/ai-elements/chain-of-thought"
import { WORK_COMMAND, WORK_STEPS } from "../../libs/content"

const EASE = [0.16, 1, 0.3, 1] as const

/** Work en pequeño: la carpeta del proyecto, lo que hizo y cómo lo comprobó. */
export function WorkDemo() {
  return (
    <figure className="flex flex-col gap-2 rounded-[28px] bg-background p-3">
      <div
        aria-hidden
        className="flex flex-col gap-4 rounded-[20px] bg-sidebar p-4"
      >
        <div className="flex items-center gap-2 text-sm">
          <span className="flex items-center gap-1.5 rounded-lg px-2 py-1 font-medium">
            <FolderIcon className="size-4 text-muted-foreground" />
            Documentos
          </span>
          <span className="truncate text-muted-foreground">
            / Ordenar facturas
          </span>
          <span className="ml-auto flex items-center gap-1.5 rounded-lg px-2 py-1 text-muted-foreground">
            <Undo2Icon className="size-4" />
            Deshacer
          </span>
        </div>

        <p className="ml-auto max-w-[85%] rounded-[20px] bg-background px-4 py-2.5 text-sm">
          Ordena las facturas que tengo en Descargas, por mes.
        </p>

        <ol className="flex flex-col gap-2 border-l border-border pl-4 text-sm text-muted-foreground">
          {WORK_STEPS.map((step, index) => (
            <motion.li
              key={step}
              initial={{ x: -6, opacity: 0.35, filter: "blur(4px)" }}
              whileInView={{ x: 0, opacity: 1, filter: "blur(0px)" }}
              viewport={{ once: true, amount: 1 }}
              transition={{ duration: 0.7, delay: index * 0.35, ease: EASE }}
              className="flex items-center gap-2.5"
            >
              <ThinkingMark active={false} />
              {step}
            </motion.li>
          ))}
        </ol>

        <motion.div
          initial={{ y: 10, opacity: 0.35, filter: "blur(6px)" }}
          whileInView={{ y: 0, opacity: 1, filter: "blur(0px)" }}
          viewport={{ once: true, amount: 1 }}
          transition={{ duration: 0.8, delay: 1.1, ease: EASE }}
          className="rounded-xl bg-background px-4 py-3 font-mono text-xs leading-relaxed"
        >
          <p className="flex gap-2">
            <span className="text-muted-foreground">❯</span>
            <span className="min-w-0 flex-1 truncate">
              {WORK_COMMAND.command}
            </span>
            <span className="text-success">ok</span>
          </p>
          <p className="pl-4 text-muted-foreground">{WORK_COMMAND.output}</p>
        </motion.div>

        <p className="text-sm leading-relaxed">
          Listo: las 12 facturas quedaron en Facturas/2026, una carpeta por mes.
        </p>
      </div>
      <figcaption className="px-2 pt-1 text-xs text-muted-foreground">
        Ejemplo de Work en la app de escritorio.
      </figcaption>
    </figure>
  )
}
