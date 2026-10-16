/*
 * Lo que se decide con el texto que entendió, antes de preguntarle al modelo:
 * cancelar (o callarlo: «Mayo, para») y responder sí/no a un permiso.
 */

// "¡Hey, Mayo!" → "hey mayo" (sin tildes ni signos), para comparar.
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .replace(/[^a-z0-9ñ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

const CANCEL = [
  "cancela",
  "cancelar",
  "olvidalo",
  "nada",
  "nada mas",
  "no importa",
  "dejalo",
  "para",
  "parale",
  "detente",
  "callate",
  "silencio",
  "basta",
  "ya",
  "ya esta",
  "listo",
  "gracias",
  "muchas gracias",
  "listo gracias",
  "eso es todo",
  "nevermind",
  "never mind",
  "cancel",
  "stop",
  "thanks",
  "thank you"
]

/** "Olvídalo", «para», «gracias» → no preguntar nada (y callarse). */
export function isCancel(text: string): boolean {
  return CANCEL.includes(normalize(text))
}

const YES =
  /^(si|sí|claro|dale|hazlo|confirmo|confirmado|adelante|ok|okay|de una|correcto|yes|sure|go ahead)\b/
const NO = /^(no|nop|para|espera|cancela|mejor no|negativo|no gracias)\b/

/** La respuesta a "¿Lo hago?": `true`, `false` o `null` si no se entendió. */
export function parseConfirmation(text: string): boolean | null {
  const said = normalize(text)
  if (NO.test(said)) return false
  if (YES.test(said)) return true
  return null
}

/** Lo que el asistente resuelve solo, sin preguntarle al modelo. */
export type LocalCommand =
  "reset" | "repeat" | "slower" | "faster" | "dictate" | "recap"

const LOCAL: [LocalCommand, RegExp][] = [
  [
    "reset",
    /^(olvida|borra|limpia|reinicia) (toda )?(la |el |esta |este )?(conversacion|charla|contexto|historial)$|^(empecemos|empieza|comencemos|empezar) (de nuevo|de cero|otra vez)$|^nueva conversacion$/
  ],
  [
    "repeat",
    /^(repite|repitelo|repetir|que dijiste|otra vez|de nuevo)( eso| por favor)?$/
  ],
  ["slower", /^(habla )?(mas despacio|mas lento)( por favor)?$/],
  ["faster", /^(habla )?(mas rapido|mas deprisa)( por favor)?$/],
  [
    "dictate",
    /^(modo dictado|dictado|empieza a dictar|empezar a dictar|quiero dictar|vamos a dictar|voy a dictar|toma dictado|dictation mode|start dictation)$/
  ],
  [
    "recap",
    /^(que|en que) (estaba|estabamos|estuve) (haciendo|trabajando)( hoy| ayer)?$|^(donde|en que) (quede|quedamos|me quede)$|^que (hice|hicimos) (hoy|ayer)$|^what was i (doing|working on)$/
  ]
]

/** «Olvida la conversación», «repite», «más despacio»… → el comando, o `null`. */
export function parseLocalCommand(text: string): LocalCommand | null {
  const said = normalize(text)
  return LOCAL.find(([, pattern]) => pattern.test(said))?.[0] ?? null
}

// Muletillas: si solo dijo esto, no pidió nada.
const FILLERS = new Set(
  "eh ehh em mm mmm hmm este esto pues bueno a ver o sea aja uh ah oh ok okay mayo hey oye".split(
    " "
  )
)

/** Vacío o solo muletillas: mejor pedir que lo repita que adivinar. */
export function isUnclear(text: string): boolean {
  const words = normalize(text).split(" ").filter(Boolean)
  return words.every((word) => FILLERS.has(word))
}

// Palabras que dejan la frase colgando («abre la carpeta de…»).
const DANGLING = new Set(
  "y o de del que en el la los las lo a al para con por pero un una unos unas mi mis tu su sus como cuando donde si entre sobre hasta desde".split(
    " "
  )
)

/** La frase quedó a medias (termina en «de», «y», «la»…): seguro sigue hablando. */
export function isDangling(text: string): boolean {
  // Whisper suele cerrar con punto aunque sigas hablando; ? y ! sí cierran.
  if (/[?!]\s*$/.test(text.trim())) return false
  const last = normalize(text).split(" ").at(-1) ?? ""
  return DANGLING.has(last)
}
