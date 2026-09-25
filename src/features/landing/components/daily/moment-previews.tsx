import {
  BrainIcon,
  FileTextIcon,
  PaperclipIcon,
  ShuffleIcon
} from "lucide-react"
import { Orb } from "@/components/orb"

// Piezas de la app en pequeño para cada momento (ilustraciones, no se usan).

export function AskPreview() {
  return (
    <div className="flex flex-col gap-3">
      <p className="ml-auto rounded-[18px] bg-muted px-3.5 py-2 text-sm">
        ¿Qué es el interés compuesto?
      </p>
      <p className="flex items-center gap-2 text-xs">
        <span className="grid size-5 place-items-center rounded-md bg-muted">
          <ShuffleIcon className="size-3" />
        </span>
        <span className="font-semibold">Automático</span>
      </p>
      <p className="text-sm leading-relaxed">
        Ganas intereses sobre tus intereses: cada mes el ahorro crece un poco
        más que el anterior.
      </p>
    </div>
  )
}

export function FilePreview() {
  return (
    <div className="flex flex-col gap-3">
      <span className="flex w-fit items-center gap-3 rounded-xl bg-muted py-2 pr-4 pl-2">
        <span className="grid size-10 place-items-center rounded-lg bg-background">
          <FileTextIcon className="size-4" />
        </span>
        <span>
          <span className="block text-sm font-medium">
            contrato-arriendo.pdf
          </span>
          <span className="block text-xs text-muted-foreground">PDF</span>
        </span>
      </span>
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <PaperclipIcon className="size-3.5" />
        Leyó 1 archivo
      </p>
      <p className="text-sm leading-relaxed">
        Tres puntos clave: dura 12 meses, el aumento es anual y el depósito es
        de un mes.
      </p>
    </div>
  )
}

const LEVELS = ["Bajo", "Medio", "Alto"]

export function EffortPreview() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex w-fit gap-1 rounded-xl bg-muted p-1 text-xs">
        {LEVELS.map((level) => (
          <span
            key={level}
            className={
              level === "Alto"
                ? "rounded-lg bg-background px-3 py-1.5 font-medium shadow-sm"
                : "px-3 py-1.5 text-muted-foreground"
            }
          >
            {level}
          </span>
        ))}
      </div>
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <BrainIcon className="size-3.5" />
        Razonó en 4 pasos
      </p>
      <ol className="flex flex-col gap-1.5 border-l border-border pl-3 text-sm text-muted-foreground">
        <li>Separa lo que ya sabe de lo que falta.</li>
        <li className="text-foreground">Compara las dos opciones.</li>
      </ol>
    </div>
  )
}

export function VoicePreview() {
  return (
    <div className="flex items-center gap-4">
      <Orb
        state="listening"
        size={72}
      />
      <div>
        <p className="font-heading text-xl font-semibold tracking-tight">
          Te escucho
        </p>
        <p className="mt-1 text-sm">“Recuérdame qué dije de la agenda…”</p>
      </div>
    </div>
  )
}

export function UsagePreview() {
  return (
    <div className="flex flex-col gap-3">
      <span className="flex w-fit items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs tabular-nums">
        <span className="relative size-3.5 rounded-full border-2 border-muted-foreground/30">
          <span className="absolute inset-[-2px] rounded-full border-2 border-transparent border-t-foreground" />
        </span>
        12k / 200k
        <span className="h-3 w-px bg-border" />
        <span className="text-muted-foreground">$0.00</span>
      </span>
      <dl className="grid grid-cols-2 gap-2 text-xs tabular-nums">
        <div className="rounded-lg bg-muted px-3 py-2">
          <dt className="text-muted-foreground">Entrada</dt>
          <dd className="mt-0.5 font-medium">9.4k</dd>
        </div>
        <div className="rounded-lg bg-muted px-3 py-2">
          <dt className="text-muted-foreground">Salida</dt>
          <dd className="mt-0.5 font-medium">2.6k</dd>
        </div>
      </dl>
    </div>
  )
}
