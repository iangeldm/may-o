import {
  CalendarPlusIcon,
  FileTextIcon,
  FolderIcon,
  ShieldQuestionIcon,
  TrophyIcon
} from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"

/*
 * Piezas de Proyectos, Conectores y Batalla en pequeño, con las formas de la
 * app (ilustraciones: no se pueden usar).
 */

export function ProjectPreview() {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3 rounded-[20px] bg-background p-4">
        <span className="grid size-10 place-items-center rounded-xl bg-muted">
          <FolderIcon className="size-5" />
        </span>
        <span className="min-w-0">
          <span className="block font-heading text-lg font-semibold tracking-tight">
            Tesis de grado
          </span>
          <span className="block text-xs text-muted-foreground tabular-nums">
            8 conversaciones · 3 documentos
          </span>
        </span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-[20px] bg-background p-4">
          <p className="text-xs font-medium text-muted-foreground">
            Instrucciones
          </p>
          <p className="mt-2 text-sm">
            Responde en tono académico y cita siempre la parte del documento.
          </p>
        </div>
        <div className="rounded-[20px] bg-background p-4">
          <p className="text-xs font-medium text-muted-foreground">Memoria</p>
          <p className="mt-2 text-sm text-muted-foreground">
            La entrega es el 30 de noviembre. El capítulo 2 ya está aprobado.
          </p>
        </div>
      </div>
      <ul className="flex flex-col gap-1 rounded-[20px] bg-background p-2">
        {["marco-teorico.pdf", "encuestas-2026.pdf", "notas-asesor.md"].map(
          (file) => (
            <li
              key={file}
              className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm"
            >
              <FileTextIcon className="size-4 text-muted-foreground" />
              <span className="flex-1 truncate">{file}</span>
              <span className="text-xs text-muted-foreground">Listo</span>
            </li>
          )
        )}
      </ul>
    </div>
  )
}

export function ConnectorPreview() {
  return (
    <div className="flex flex-col gap-3 rounded-[20px] bg-background p-4 shadow-lg">
      <p className="flex items-center gap-2 text-sm font-medium">
        <ShieldQuestionIcon className="size-4" />
        ¿Permites que use «Crear evento»?
      </p>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-xl bg-sidebar px-4 py-3 text-sm">
        <dt className="text-muted-foreground">Calendario</dt>
        <dd className="flex items-center gap-1.5 truncate">
          <CalendarPlusIcon className="size-3.5 shrink-0" />
          Trabajo
        </dd>
        <dt className="text-muted-foreground">Título</dt>
        <dd className="truncate">Revisión del presupuesto</dd>
        <dt className="text-muted-foreground">Cuándo</dt>
        <dd className="truncate">Martes 21, 10:00 a. m.</dd>
      </dl>
      <div className="flex flex-wrap justify-end gap-2 text-sm font-medium">
        <span className="rounded-full px-4 py-1.5 text-muted-foreground">
          No
        </span>
        <span className="rounded-full px-4 py-1.5">Sí, siempre</span>
        <span className="rounded-full bg-foreground px-4 py-1.5 text-background">
          Sí
        </span>
      </div>
    </div>
  )
}

const LANES = [
  {
    name: "Claude",
    logo: "anthropic",
    speed: "71.4",
    time: "3.1 s",
    width: "92%"
  },
  {
    name: "Gemini",
    logo: "google",
    speed: "64.0",
    time: "3.6 s",
    width: "80%"
  },
  {
    name: "DeepSeek",
    logo: "deepseek",
    speed: "38.2",
    time: "5.8 s",
    width: "50%"
  }
]

export function BattlePreview() {
  return (
    <div className="flex flex-col gap-2">
      <p className="rounded-[20px] bg-background px-4 py-3 text-sm">
        Explica qué es una API como si tuviera 10 años.
      </p>
      <ol className="flex flex-col gap-1 rounded-[20px] bg-background p-2">
        {LANES.map((lane, index) => (
          <li
            key={lane.name}
            className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-xl px-2 py-2.5"
          >
            <span className="grid size-8 place-items-center rounded-lg bg-muted">
              <BrandLogo
                name={lane.logo}
                className="size-4"
              />
            </span>
            <span className="flex items-center gap-2 text-sm font-medium">
              {lane.name}
              {index === 0 && (
                <TrophyIcon className="size-3.5 text-muted-foreground" />
              )}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {lane.speed} tok/s · {lane.time}
            </span>
            <span className="col-span-2 col-start-2 h-1.5 rounded-full bg-muted">
              <span
                className="block h-full rounded-full"
                style={{
                  width: lane.width,
                  background: `var(--series-${index + 1})`
                }}
              />
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
