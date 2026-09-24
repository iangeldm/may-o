"use client"

import type { ReactNode } from "react"
import { ModelMark } from "@/components/models/model-mark"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import { type ModelInfo } from "@/libs/ai/models"

interface LaneViewerProps {
  model: ModelInfo
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Pestañas y acciones (las mismas de la card). */
  toolbar: ReactNode
  children: ReactNode
}

/** El resultado de un modelo en grande, casi a pantalla completa. */
export function LaneViewer({
  model,
  open,
  onOpenChange,
  toolbar,
  children
}: LaneViewerProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="flex h-[92dvh] w-[96vw] max-w-[96vw] flex-col gap-4 rounded-2xl p-4 sm:max-w-[min(96vw,90rem)] md:p-5">
        <header className="flex flex-wrap items-center gap-3 pr-10">
          <ModelMark
            modelId={model.id}
            provider={model.provider}
            className="size-8 text-xs"
          />
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate text-sm font-semibold">
              {model.name}
            </DialogTitle>
            <DialogDescription className="truncate text-xs">
              {model.provider}
            </DialogDescription>
          </div>
          {toolbar}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </DialogContent>
    </Dialog>
  )
}
