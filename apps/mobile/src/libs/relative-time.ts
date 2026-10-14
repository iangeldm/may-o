/*
 * `Intl.RelativeTimeFormat` en español para Hermes (el motor de React Native),
 * que no lo trae. Lo usa `formatRelativeDate` (libs/format.ts, copiado de la
 * web): "hace 5 minutos", "ayer", "la próxima semana". Solo español, que es
 * todo lo que la app muestra. Se instala en src/polyfills.ts.
 */

type Unit = "year" | "month" | "week" | "day" | "hour" | "minute" | "second"

const NAMES: Record<Unit, [string, string]> = {
  year: ["año", "años"],
  month: ["mes", "meses"],
  week: ["semana", "semanas"],
  day: ["día", "días"],
  hour: ["hora", "horas"],
  minute: ["minuto", "minutos"],
  second: ["segundo", "segundos"]
}

// Con `numeric: "auto"`, las palabras de CLDR para es.
const WORDS: Record<Unit, Record<number, string>> = {
  year: { [-1]: "el año pasado", 0: "este año", 1: "el próximo año" },
  month: { [-1]: "el mes pasado", 0: "este mes", 1: "el próximo mes" },
  week: { [-1]: "la semana pasada", 0: "esta semana", 1: "la próxima semana" },
  day: {
    [-2]: "anteayer",
    [-1]: "ayer",
    0: "hoy",
    1: "mañana",
    2: "pasado mañana"
  },
  hour: { 0: "esta hora" },
  minute: { 0: "este minuto" },
  second: { 0: "ahora" }
}

function toUnit(unit: string): Unit {
  const single = unit.replace(/s$/, "")
  if (single in NAMES) return single as Unit
  throw new RangeError(`Invalid unit argument for format() '${unit}'`)
}

export class SpanishRelativeTimeFormat {
  private readonly numeric: "always" | "auto"

  constructor(
    _locales?: string | string[],
    options: { numeric?: "always" | "auto" } = {}
  ) {
    this.numeric = options.numeric ?? "always"
  }

  format(value: number, unit: string): string {
    const key = toUnit(unit)
    if (this.numeric === "auto") {
      const word = WORDS[key][value]
      if (word) return word
    }
    const amount = Math.abs(value)
    const name = NAMES[key][amount === 1 ? 0 : 1]
    const negative = value < 0 || Object.is(value, -0)
    return `${negative ? "hace" : "dentro de"} ${amount} ${name}`
  }

  resolvedOptions() {
    return {
      locale: "es",
      style: "long",
      numeric: this.numeric,
      numberingSystem: "latn"
    }
  }
}

/** Pone el formateador si el motor no lo trae. */
export function installRelativeTimeFormat(): void {
  if (typeof Intl.RelativeTimeFormat === "function") return
  Object.defineProperty(Intl, "RelativeTimeFormat", {
    value: SpanishRelativeTimeFormat,
    configurable: true,
    writable: true
  })
}
