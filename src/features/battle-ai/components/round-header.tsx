import type { BattleRun } from "../types"

/**
 * El reto de la ronda como encabezado de los resultados: el prompt que
 * corren todos los modelos y, debajo, los datos de la ronda.
 */
export function RoundHeader({ run }: { run: BattleRun }) {
  const details = [
    `${run.modelIds.length} ${run.modelIds.length === 1 ? "modelo" : "modelos"}`,
    run.webMode ? "Página web" : "Respuesta libre"
  ]

  return (
    <header className="flex flex-col gap-2">
      <h2
        title={run.prompt}
        className="line-clamp-4 text-xl font-semibold tracking-tight text-balance whitespace-pre-wrap md:text-2xl"
      >
        {run.prompt}
      </h2>
      <p className="text-xs font-medium text-muted-foreground">
        {details.join(" · ")}
      </p>
    </header>
  )
}
