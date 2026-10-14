import { EffortMeter } from "@/components/models/effort-meter"
import { Orb } from "@/components/orb"
import { EFFORTS } from "@/libs/ai/efforts"
import { DEFAULT_MODEL } from "@/libs/ai/models"
import {
  DemoAnswerActions,
  DemoFile,
  DemoSignature,
  DemoTrail
} from "../demo-pieces"

/*
 * Piezas de la app en pequeño para cada momento, con las mismas formas que el
 * chat (ilustraciones: no se pueden usar).
 */

export function AskPreview() {
  return (
    <div className="flex flex-col gap-3">
      <p className="ml-auto rounded-[20px] bg-muted px-4 py-2.5 text-sm">
        ¿Qué es el interés compuesto?
      </p>
      <DemoSignature />
      <p className="text-sm leading-relaxed">
        Ganas intereses sobre tus intereses: cada mes el ahorro crece un poco
        más que el anterior.
      </p>
      <DemoAnswerActions
        speed="52.1 tok/s"
        time="1.8 s"
      />
    </div>
  )
}

export function FilePreview() {
  return (
    <div className="flex flex-col gap-3">
      <DemoFile
        name="contrato-arriendo.pdf"
        caption="Documento · PDF"
      />
      <p className="ml-auto rounded-[20px] bg-muted px-4 py-2.5 text-sm">
        ¿Qué es lo más importante?
      </p>
      <DemoSignature />
      <DemoTrail>Leyó 1 archivo</DemoTrail>
      <p className="text-sm leading-relaxed">
        Tres puntos clave: dura 12 meses, el aumento es anual y el depósito es
        de un mes.
      </p>
    </div>
  )
}

export function EffortPreview() {
  const chosen = EFFORTS[2]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-xl bg-sidebar px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">
            Razonamiento de {DEFAULT_MODEL.name}
          </p>
          <div className="flex rounded-lg bg-background p-0.5">
            {EFFORTS.map((item, index) => (
              <span
                key={item.value}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                  item.value === chosen.value
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground"
                }`}
              >
                <EffortMeter level={index + 1} />
                {item.label}
              </span>
            ))}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{chosen.hint}</p>
      </div>
      <DemoTrail>Pensó</DemoTrail>
    </div>
  )
}

export function VoicePreview() {
  return (
    <div className="flex items-center gap-3 rounded-3xl bg-sidebar p-3">
      <Orb
        state="listening"
        size={64}
      />
      <div className="min-w-0">
        <p className="font-heading text-lg font-semibold tracking-tight">
          Te escucho
        </p>
        <p className="line-clamp-2 text-sm">
          Recuérdame qué dije de la agenda…
        </p>
      </div>
    </div>
  )
}

export function UsagePreview() {
  return (
    <div className="flex flex-col gap-3">
      <span className="flex w-fit items-center gap-2 rounded-full bg-sidebar px-3 py-1.5 text-xs tabular-nums">
        <span className="relative size-3.5 rounded-full border-2 border-muted-foreground/30">
          <span className="absolute inset-[-2px] rounded-full border-2 border-transparent border-t-foreground" />
        </span>
        12k <span className="text-muted-foreground">/ 200k</span>
        <span className="h-3 w-px bg-border" />
        <span className="text-muted-foreground">$0.00</span>
      </span>
      <dl className="grid grid-cols-2 gap-2 text-xs tabular-nums">
        {[
          ["Entrada", "9.4k"],
          ["Salida", "2.6k"],
          ["Razonamiento", "1.1k"],
          ["Toda la charla", "38k"]
        ].map(([label, value]) => (
          <div
            key={label}
            className="rounded-lg bg-sidebar px-3 py-2"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
