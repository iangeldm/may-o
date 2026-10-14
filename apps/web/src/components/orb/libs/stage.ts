import { PerspectiveCamera, Scene, WebGLRenderer } from "three"

/*
 * Lo que comparten las variantes: renderer transparente, cámara, tamaño y
 * bucle de animación. El paso de tiempo va de 0 a 0,1 s (el primer cuadro
 * puede traer uno negativo) y fuera de la pantalla no se anima.
 */

export interface Stage {
  renderer: WebGLRenderer
  scene: Scene
  camera: PerspectiveCamera
  /** Arranca la animación: `frame(delta)` en cada cuadro. */
  run: (frame: (delta: number) => void) => void
  dispose: () => void
}

export function createStage(
  canvas: HTMLCanvasElement,
  /** Avisa cuando cambia el tamaño (en píxeles reales). */
  onResize?: (height: number, width: number) => void
): Stage {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power"
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setClearColor(0x000000, 0)

  const scene = new Scene()
  const camera = new PerspectiveCamera(35, 1, 0.1, 10)
  camera.position.z = 4.3

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (width === 0 || height === 0) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    const ratio = renderer.getPixelRatio()
    onResize?.(height * ratio, width * ratio)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  let visible = true
  const viewport = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
  })
  viewport.observe(canvas)

  let frame = 0

  return {
    renderer,
    scene,
    camera,
    run(onFrame) {
      let last = performance.now()
      const loop = (now: number) => {
        if (visible) {
          onFrame(Math.min(Math.max((now - last) / 1000, 0), 0.1))
          renderer.render(scene, camera)
        }
        last = now
        frame = requestAnimationFrame(loop)
      }
      frame = requestAnimationFrame(loop)
    },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      viewport.disconnect()
      scene.traverse((object) => {
        const mesh = object as {
          geometry?: { dispose: () => void }
          material?: { dispose: () => void }
        }
        mesh.geometry?.dispose()
        mesh.material?.dispose()
      })
      renderer.dispose()
      renderer.forceContextLoss()
    }
  }
}

/** Con "reducir movimiento", todo va más lento. */
export function motionScale(): number {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? 0.35
    : 1
}

/** Acerca un valor a otro poco a poco (transiciones suaves). */
export function ease(from: number, to: number, delta: number): number {
  return from + (to - from) * (1 - Math.exp(-delta * 6))
}
