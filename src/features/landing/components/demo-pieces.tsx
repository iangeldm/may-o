import {
  ArrowUpIcon,
  AudioLinesIcon,
  ChevronDownIcon,
  CopyIcon,
  FileTextIcon,
  MicIcon,
  PlusIcon,
  RefreshCwIcon,
  TimerIcon,
  Volume2Icon,
  ZapIcon
} from "lucide-react"
import { ThinkingMark } from "@/components/ai-elements/chain-of-thought"
import { DOWNLOAD_BUTTON, FileRow } from "@/components/file-row"
import { ModelMark } from "@/components/models/model-mark"
import { DEFAULT_MODEL } from "@/libs/ai/models"
import { cn } from "@/libs/utils"

/*
 * Las piezas del chat en las demos de la landing, con las mismas medidas y
 * tokens que la app (y sus propios componentes cuando se puede): así lo que se
 * muestra es lo que la persona encuentra al entrar.
 */

/** La firma sobre cada respuesta: la marca del modelo, su nombre y el proveedor. */
export function DemoSignature() {
  return (
    <p className="flex items-center gap-2 text-sm">
      <ModelMark
        modelId={DEFAULT_MODEL.id}
        provider={DEFAULT_MODEL.provider}
      />
      <span className="font-semibold">{DEFAULT_MODEL.name}</span>
      <span className="text-muted-foreground">{DEFAULT_MODEL.provider}</span>
    </p>
  )
}

/** La línea del hilo de trabajo: el punto de May-O, lo que hizo y la flecha. */
export function DemoTrail({
  children,
  active = false
}: {
  children: string
  active?: boolean
}) {
  return (
    <p className="flex items-center gap-2.5 text-sm text-muted-foreground">
      <ThinkingMark active={active} />
      <span className={cn(active && "text-foreground")}>{children}</span>
      <ChevronDownIcon className="size-3.5 opacity-60" />
    </p>
  )
}

/** La fila bajo una respuesta: copiar, leer en voz alta, regenerar y sus cifras. */
export function DemoAnswerActions({
  speed,
  time,
  className
}: {
  speed: string
  time: string
  className?: string
}) {
  return (
    <div
      className={cn(
        "-ml-2 flex items-center gap-0.5 text-muted-foreground",
        className
      )}
    >
      {[CopyIcon, Volume2Icon, RefreshCwIcon].map((Icon, index) => (
        <span
          key={index}
          className="grid size-8 place-items-center rounded-lg"
        >
          <Icon className="size-4" />
        </span>
      ))}
      <span className="ml-1 flex items-center gap-3 text-xs tabular-nums">
        <span className="flex items-center gap-1">
          <ZapIcon className="size-3.5" />
          {speed}
        </span>
        <span className="flex items-center gap-1">
          <TimerIcon className="size-3.5" />
          {time}
        </span>
      </span>
    </div>
  )
}

/** El cuadro de texto: lo escrito y su barra (+, modelo, voz y enviar). */
export function DemoComposer({
  text,
  placeholder = "Pregunta lo que quieras…",
  typing = false
}: {
  text: string
  placeholder?: string
  /** Muestra el cursor tras el texto. */
  typing?: boolean
}) {
  return (
    <div className="rounded-2xl bg-sidebar shadow-sm">
      <p
        className={cn(
          "min-h-12 px-4 pt-3.5 pb-1 text-sm",
          text ? "text-foreground" : "text-muted-foreground"
        )}
      >
        {text || placeholder}
        {typing && (
          <span
            aria-hidden
            className="ml-px inline-block h-4 w-px translate-y-0.5 animate-pulse bg-foreground"
          />
        )}
      </p>
      <div
        aria-hidden
        className="flex items-center gap-1 p-2"
      >
        <span className="grid size-8 place-items-center rounded-lg text-muted-foreground">
          <PlusIcon className="size-4" />
        </span>
        <span className="flex h-8 min-w-0 items-center gap-2 rounded-lg pr-2 pl-1.5 text-sm font-semibold">
          <ModelMark
            modelId={DEFAULT_MODEL.id}
            provider={DEFAULT_MODEL.provider}
          />
          <span className="truncate">{DEFAULT_MODEL.name}</span>
          <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
        </span>
        <span className="ml-auto flex h-8 items-center gap-px rounded-lg bg-muted/70 p-0.5 text-muted-foreground">
          <span className="grid size-7 place-items-center rounded-md">
            <MicIcon className="size-4" />
          </span>
          <span className="grid size-7 place-items-center rounded-md">
            <AudioLinesIcon className="size-4" />
          </span>
        </span>
        <span
          className={cn(
            "ml-1 grid size-9 place-items-center rounded-full bg-foreground text-background transition-opacity",
            text ? "opacity-100" : "opacity-25"
          )}
        >
          <ArrowUpIcon className="size-4" />
        </span>
      </div>
    </div>
  )
}

/** Un documento en la conversación: el mismo `FileRow` del chat. */
export function DemoFile({ name, caption }: { name: string; caption: string }) {
  return (
    <FileRow
      icon={<FileTextIcon className="size-3.5" />}
      title={name}
      caption={caption}
      // Todo el ancho, como en el chat (hasta el máximo de la fila).
      className="w-full self-end"
      action={<span className={DOWNLOAD_BUTTON}>Descargar</span>}
    />
  )
}
