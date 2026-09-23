// Tras mover una caja desde aquí, su propio evento de scroll se ignora este
// tiempo: así las cajas nunca se persiguen entre ellas.
const ECHO_MS = 120

/**
 * Script que va dentro de la vista previa (iframe aislado, sin acceso a la
 * app): avisa a la página cuánto bajó (0 a 1) y obedece cuando le piden ir a
 * una proporción. Solo habla con `parent` por `postMessage`.
 */
const SCROLL_BRIDGE = `<script>(function(){var quietUntil=0;function range(){return document.documentElement.scrollHeight-innerHeight}addEventListener("scroll",function(){if(Date.now()<quietUntil)return;var max=range();parent.postMessage({mayoScroll:max>0?scrollY/max:0},"*")},{passive:true});addEventListener("message",function(event){var ratio=event.data&&event.data.mayoScrollTo;if(event.source!==parent||typeof ratio!=="number")return;quietUntil=Date.now()+${ECHO_MS};scrollTo(0,ratio*range())})})()</script>`

/** La página de un modelo con el puente de scroll al final. */
export function withScrollBridge(html: string): string {
  const end = html.lastIndexOf("</body>")
  if (end === -1) return html + SCROLL_BRIDGE
  return html.slice(0, end) + SCROLL_BRIDGE + html.slice(end)
}

/**
 * Sincroniza el scroll de las cards: al mover una, las demás van a la misma
 * proporción (arriba, a la mitad, al final). Funciona con el texto de la
 * card y con su vista previa (el iframe avisa por `postMessage`).
 */
export function createScrollSync() {
  const panes = new Set<HTMLElement>()
  const quietUntil = new WeakMap<HTMLElement, number>()
  let enabled = true

  function frameOf(pane: HTMLElement) {
    return pane.querySelector<HTMLIFrameElement>("iframe[data-scroll-bridge]")
  }

  function spread(source: HTMLElement, ratio: number) {
    if (!enabled) return
    const until = Date.now() + ECHO_MS
    for (const pane of panes) {
      if (pane === source) continue
      const frame = frameOf(pane)
      quietUntil.set(pane, until)
      if (frame) {
        frame.contentWindow?.postMessage({ mayoScrollTo: ratio }, "*")
      } else {
        pane.scrollTop = ratio * (pane.scrollHeight - pane.clientHeight)
      }
    }
  }

  function onPaneScroll(event: Event) {
    const pane = event.currentTarget as HTMLElement
    if (Date.now() < (quietUntil.get(pane) ?? 0)) return
    const range = pane.scrollHeight - pane.clientHeight
    spread(pane, range > 0 ? pane.scrollTop / range : 0)
  }

  function onFrameMessage(event: MessageEvent) {
    const ratio = (event.data as { mayoScroll?: unknown } | null)?.mayoScroll
    if (typeof ratio !== "number") return
    for (const pane of panes) {
      if (frameOf(pane)?.contentWindow !== event.source) continue
      if (Date.now() < (quietUntil.get(pane) ?? 0)) return
      return spread(pane, ratio)
    }
  }

  return {
    /** Úsalo como `ref` de la caja con scroll de cada card. */
    register(pane: HTMLElement | null) {
      if (!pane) return
      if (panes.size === 0) window.addEventListener("message", onFrameMessage)
      panes.add(pane)
      pane.addEventListener("scroll", onPaneScroll, { passive: true })
      return () => {
        panes.delete(pane)
        pane.removeEventListener("scroll", onPaneScroll)
        if (panes.size === 0) {
          window.removeEventListener("message", onFrameMessage)
        }
      }
    },
    setEnabled(value: boolean) {
      enabled = value
    }
  }
}

export type ScrollSync = ReturnType<typeof createScrollSync>
