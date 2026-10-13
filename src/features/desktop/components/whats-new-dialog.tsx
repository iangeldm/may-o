"use client"

import { useEffect, useState } from "react"
import { Markdown } from "@/components/markdown"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import {
  type ReleaseNotes,
  notesBetween,
  parseChangelog
} from "../libs/changelog"
import { getDesktop } from "../libs/desktop"

interface WhatsNewDialogProps {
  /** Mostrar estas versiones a mano (Configuración); sin esto, solo tras actualizar. */
  range?: { from: string; to: string }
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

/**
 * «Novedades»: las notas del CHANGELOG entre la versión que tenías y la nueva.
 * Se abre sola una vez tras actualizar (el proceso principal recuerda la
 * última vista) o desde Configuración → Escritorio.
 */
export function WhatsNewDialog({
  range,
  open: controlledOpen,
  onOpenChange
}: WhatsNewDialogProps) {
  const [auto, setAuto] = useState<{ from: string; to: string } | null>(null)
  const [notes, setNotes] = useState<ReleaseNotes[]>([])
  const [autoOpen, setAutoOpen] = useState(false)
  const target = range ?? auto
  const open = controlledOpen ?? autoOpen

  const manual = Boolean(range)
  useEffect(() => {
    if (manual) return
    let active = true
    void getDesktop()
      ?.whatsNew()
      .then((next) => {
        if (!active || !next) return
        setAuto(next)
        setAutoOpen(true)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [manual])

  // Por los textos: `range` llega como un objeto nuevo en cada render.
  const from = target?.from
  const to = target?.to
  useEffect(() => {
    if (to === undefined || from === undefined || !open) return
    let active = true
    // El CHANGELOG va en su propio pedazo: solo se carga cuando se abre.
    void import("../../../../CHANGELOG.md").then(({ default: markdown }) => {
      if (active) setNotes(notesBetween(parseChangelog(markdown), from, to))
    })
    return () => {
      active = false
    }
  }, [from, to, open])

  if (!target) return null

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setAutoOpen(next)
        onOpenChange?.(next)
      }}
    >
      <DialogContent className="max-h-[80vh] gap-0 overflow-y-auto rounded-2xl p-6 sm:max-w-xl">
        <DialogTitle className="font-heading text-lg font-semibold">
          Novedades de May-O {target.to}
        </DialogTitle>
        <DialogDescription className="mt-1 text-sm text-muted-foreground">
          {range
            ? "Lo que trae esta versión."
            : `Actualizada desde la ${target.from}.`}
        </DialogDescription>
        <div className="mt-5 flex flex-col gap-6">
          {notes.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Esta versión no tiene notas.
            </p>
          )}
          {notes.map((release) => (
            <section
              key={release.version}
              className="flex flex-col gap-2"
            >
              {notes.length > 1 && (
                <h3 className="text-sm font-semibold">
                  {release.version}
                  {release.date && (
                    <span className="ml-2 font-normal text-muted-foreground">
                      {release.date}
                    </span>
                  )}
                </h3>
              )}
              <div className="text-sm">
                <Markdown
                  text={release.body}
                  isWriting={false}
                />
              </div>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
