import type { NativeImage } from "electron"
import type { PageWatch } from "../../src/features/desktop/libs/browser-page"

/*
 * Una pestaña que Mayo puede manejar: una ventana del navegador de Mayo o una
 * pestaña del Chrome de la persona. index.ts solo usa esto.
 */

export const LOAD_TIMEOUT_MS = 15_000
export const SCRIPT_TIMEOUT_MS = 10_000

export interface Tab {
  readonly id: string
  readonly watch: PageWatch
  /** La abrió Mayo (en Chrome, las demás son de la persona). */
  readonly owned: boolean
  title: () => Promise<string>
  url: () => Promise<string>
  /** Va a la dirección y espera a que cargue (con tope). */
  load: (url: string) => Promise<void>
  /** Espera a que la página deje de cargar (con tope). */
  settle: () => Promise<void>
  /** Corre un script en el mundo aislado de Mayo y devuelve su valor. */
  evaluate: <T>(code: string) => Promise<T>
  /** Un clic real del mouse en un punto de la página (píxeles CSS). */
  click: (x: number, y: number) => Promise<void>
  insertText: (text: string) => Promise<void>
  pressEnter: () => Promise<void>
  /** Vuelve a la página anterior; `false` si no hay. */
  back: () => Promise<boolean>
  capture: () => Promise<NativeImage>
  /** La deja visible sin robarle el foco a la persona. */
  show: () => Promise<void>
  close: () => Promise<void>
  answerDialog: (accept: boolean, text?: string) => Promise<void>
  isClosed: () => boolean
}

/** Error de "hay un diálogo abierto": la página no corre nada hasta responderlo. */
export function dialogBlocks(watch: PageWatch) {
  const dialog = watch.dialog
  if (!dialog) return
  throw new Error(
    `La página tiene abierto un diálogo (${dialog.type}): «${dialog.message}». Respóndelo con browser_dialog.`
  )
}

export function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
