import { ChevronLeftIcon, ChevronRightIcon, GlobeIcon } from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"
import { DOWNLOAD_BUTTON, FileRow } from "@/components/file-row"
import { ModelMark } from "@/components/models/model-mark"
import { Orb } from "@/components/orb"
import { StatusPill } from "@/components/status-pill"
import { SITE } from "@/config/site"
import { DemoAnswerActions } from "../demo-pieces"

/*
 * Piezas de la app en pequeño para cada momento, con las mismas formas que el
 * chat (ilustraciones: no se pueden usar).
 */

export function ArtifactPreview() {
  return (
    <div className="flex flex-col gap-3">
      <FileRow
        icon={<GlobeIcon className="size-3.5" />}
        title="Calculadora de presupuesto"
        caption="Código · HTML"
        className="w-full"
        action={<span className={DOWNLOAD_BUTTON}>Descargar</span>}
      />
      <div className="rounded-xl bg-sidebar p-1.5">
        <div className="flex flex-col gap-3 rounded-[9px] bg-background p-4 text-foreground">
          <p className="text-sm font-semibold">Mi mes</p>
          {[
            ["Ingresos", "$3.200.000", "100%"],
            ["Gastos fijos", "$1.850.000", "58%"],
            ["Ahorro", "$640.000", "20%"]
          ].map(([label, value, width]) => (
            <div key={label}>
              <p className="flex justify-between text-xs tabular-nums">
                <span className="text-muted-foreground">{label}</span>
                {value}
              </p>
              <span className="mt-1 block h-1.5 rounded-full bg-muted">
                <span
                  className="block h-full rounded-full bg-foreground"
                  style={{ width }}
                />
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function VersionsPreview() {
  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        Ahora responde Claude Sonnet
        <span className="h-px flex-1 bg-border" />
      </p>
      <p className="flex items-center gap-2 text-sm">
        <ModelMark
          modelId="anthropic:claude-sonnet"
          provider="Anthropic"
        />
        <span className="font-semibold">Claude Sonnet</span>
        <span className="text-muted-foreground">Anthropic</span>
      </p>
      <p className="text-sm leading-relaxed">
        Otra forma de verlo: el interés compuesto es una bola de nieve. Lo que
        ganas este mes también gana el mes siguiente.
      </p>
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-1 rounded-lg bg-sidebar px-1.5 py-1 text-xs text-muted-foreground tabular-nums">
          <ChevronLeftIcon className="size-3.5" />
          2/2
          <ChevronRightIcon className="size-3.5 opacity-40" />
        </span>
        <DemoAnswerActions
          speed="71.4 tok/s"
          time="2.4 s"
          className="ml-0"
        />
      </div>
    </div>
  )
}

export function VoicePreview() {
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-sidebar p-3">
      <div className="flex items-center gap-3">
        <Orb
          state="speaking"
          size={64}
        />
        <div className="min-w-0">
          <p className="font-heading text-lg font-semibold tracking-tight">
            Hablando…
          </p>
          <p className="line-clamp-2 text-sm">
            Mañana tienes dos reuniones; la primera es a las nueve.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-background px-3 py-1.5">
          Español · CO
        </span>
        <span className="rounded-full bg-background px-3 py-1.5">
          Voz realista
        </span>
        <span className="ml-auto rounded-full bg-destructive/10 px-3 py-1.5 font-medium text-destructive">
          Terminar
        </span>
      </div>
    </div>
  )
}

export function MemoryPreview() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium">
          Lo que {SITE.brand.name} sabe de ti
        </p>
        <span className="flex h-5 w-9 items-center justify-end rounded-full bg-foreground p-0.5">
          <span className="size-4 rounded-full bg-background" />
        </span>
      </div>
      <ul className="flex flex-col gap-2 rounded-xl bg-sidebar px-4 py-3 text-sm text-muted-foreground">
        <li>Se llama Andrés y es diseñador gráfico.</li>
        <li>Prefiere respuestas cortas y con ejemplos.</li>
        <li>Está aprendiendo inglés para un viaje en marzo.</li>
      </ul>
      <p className="text-xs text-muted-foreground">
        Puedes editarla o borrarla en Personalización.
      </p>
    </div>
  )
}

export function ImportPreview() {
  return (
    <ul className="flex flex-col gap-2">
      {[
        { logo: "openai", name: "ChatGPT", count: "148 conversaciones" },
        { logo: "claude", name: "Claude", count: "62 conversaciones" }
      ].map((source) => (
        <li
          key={source.name}
          className="flex items-center gap-3 rounded-xl bg-sidebar px-4 py-3"
        >
          <span className="grid size-9 place-items-center rounded-lg bg-background">
            <BrandLogo
              name={source.logo}
              className="size-4"
            />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{source.name}</span>
            <span className="block text-xs text-muted-foreground tabular-nums">
              {source.count}
            </span>
          </span>
          <StatusPill tone="success">Importadas</StatusPill>
        </li>
      ))}
    </ul>
  )
}

export function SpendPreview() {
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-sidebar p-4">
      <p className="text-xs font-medium text-muted-foreground">
        Gasto de este mes
      </p>
      <p className="font-heading text-2xl font-semibold tabular-nums">
        $4.82{" "}
        <span className="text-base font-normal text-muted-foreground">
          de $10.00
        </span>
      </p>
      <span className="block h-1.5 rounded-full bg-background">
        <span className="block h-full w-[48%] rounded-full bg-foreground" />
      </span>
      <dl className="grid grid-cols-2 gap-2 text-xs tabular-nums">
        {[
          ["Claude Sonnet", "$3.10"],
          ["Gratis de OpenRouter", "$0.00"]
        ].map(([label, value]) => (
          <div
            key={label}
            className="rounded-lg bg-background px-3 py-2"
          >
            <dt className="truncate text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">
        Te avisa al llegar al {SITE.limits.spend.warnAt * 100}% del límite.
      </p>
    </div>
  )
}
