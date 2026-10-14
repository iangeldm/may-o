import type { ReactNode } from "react"
import { KeyRoundIcon } from "lucide-react"
import { Orb } from "@/components/orb"
import { DEFAULT_MODEL, type ModelInfo } from "@/libs/ai/models"

const SUGGESTIONS = [
  "Explícame cómo funciona internet en 5 pasos",
  "Ideas para un proyecto de fin de semana con Next.js",
  "Escribe un correo para pedir un día libre",
  "¿Qué diferencia hay entre IA y machine learning?"
]

interface EmptyStateProps {
  model: ModelInfo
  hasProvider: boolean
  listening: boolean
  /** En la llamada ya hay un orbe en el panel. */
  showOrb: boolean
  onNeedKey: () => void
  onSuggestion: (text: string) => void
  /** Otro saludo y otras sugerencias (Work). */
  greeting?: { title: string; detail: ReactNode; suggestions: string[] }
  children: ReactNode
}

/** Conversación nueva: saludo, aviso de clave, cuadro de texto y sugerencias. */
export function EmptyState({
  model,
  hasProvider,
  listening,
  showOrb,
  onNeedKey,
  onSuggestion,
  greeting,
  children
}: EmptyStateProps) {
  return (
    <section className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 pb-16">
      <div className="w-full max-w-2xl">
        {showOrb && (
          <div
            aria-hidden
            className="mb-4 flex justify-center"
          >
            <Orb
              state={listening ? "listening" : "idle"}
              size={112}
            />
          </div>
        )}
        <h1 className="text-center font-heading text-3xl font-semibold tracking-tight text-balance md:text-5xl">
          {greeting?.title ?? "¿En qué te ayudo hoy?"}
        </h1>
        <p className="mt-3 text-center text-balance text-muted-foreground">
          {greeting ? (
            greeting.detail
          ) : model.id === DEFAULT_MODEL.id ? (
            "OpenRouter elige por ti un modelo gratuito disponible."
          ) : (
            <>
              Hablas con{" "}
              <span className="font-medium text-foreground">{model.name}</span>{" "}
              de {model.provider}. Cámbialo cuando quieras.
            </>
          )}
        </p>

        {!hasProvider && (
          <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-info/10 px-4 py-3 text-sm text-info">
            <KeyRoundIcon className="size-4 shrink-0" />
            <p className="min-w-0 flex-1 font-medium">
              Para empezar conecta un proveedor. OpenRouter tiene modelos
              gratis.
            </p>
            <button
              type="button"
              onClick={onNeedKey}
              className="rounded-lg bg-foreground px-3 py-1.5 font-medium text-background transition-opacity hover:opacity-85"
            >
              Conectar proveedor
            </button>
          </div>
        )}

        <div className={hasProvider ? "mt-8" : "mt-3"}>{children}</div>

        <ul className="mt-5 flex flex-wrap justify-center gap-2">
          {(greeting?.suggestions ?? SUGGESTIONS).map((suggestion) => (
            <li key={suggestion}>
              <button
                type="button"
                onClick={() => onSuggestion(suggestion)}
                className="rounded-full bg-sidebar px-3.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {suggestion}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
