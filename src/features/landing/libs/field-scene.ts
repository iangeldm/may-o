import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  WebGLRenderer
} from "three"

// Campo de puntos del Hero: gira, sigue al puntero y se abre con el scroll.

export interface FieldScene {
  /** 0 = esfera cerrada, 1 = puntos dispersos. */
  setSpread: (value: number) => void
  /** Puntero de -1 a 1 en cada eje. */
  setPointer: (x: number, y: number) => void
  dispose: () => void
}

const VERTEX = /* glsl */ `
uniform float uTime;
uniform float uSpread;
uniform float uSize;
attribute float aSeed;
varying float vAlpha;

void main() {
  vec3 direction = normalize(position);
  // Cada punto se aleja a su ritmo al abrirse y respira un poco.
  float reach = 1.0 + uSpread * (0.5 + aSeed * 1.1);
  vec3 p = position * reach + direction * sin(uTime * 0.7 + aSeed * 6.2831) * 0.025;

  vec4 view = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * view;

  // Los puntos de delante se ven más y más grandes (profundidad).
  float front = clamp((view.z + 6.8) / 3.4, 0.0, 1.0);
  vAlpha = mix(0.12, 1.0, front) * (1.0 - uSpread * 0.75);
  gl_PointSize = uSize * mix(0.55, 1.35, front);
}
`

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlpha;

void main() {
  // Un punto redondo con borde suave.
  float d = length(gl_PointCoord - 0.5);
  float disc = 1.0 - smoothstep(0.32, 0.5, d);
  gl_FragColor = vec4(uColor, disc * vAlpha * uOpacity);
  #include <colorspace_fragment>
}
`

// Tinta del tema: casi negro en claro, casi blanco en oscuro.
const INK = { light: "#0a0a0a", dark: "#f2f2f2" }

function isDark(): boolean {
  return document.documentElement.classList.contains("dark")
}

/** Puntos repartidos sobre una esfera (espiral de Fibonacci). */
function spherePoints(count: number, radius: number) {
  const positions = new Float32Array(count * 3)
  const seeds = new Float32Array(count)
  const golden = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2
    const ring = Math.sqrt(1 - y * y)
    const angle = golden * i
    positions[i * 3] = Math.cos(angle) * ring * radius
    positions[i * 3 + 1] = y * radius
    positions[i * 3 + 2] = Math.sin(angle) * ring * radius
    seeds[i] = Math.random()
  }
  return { positions, seeds }
}

export function createFieldScene(canvas: HTMLCanvasElement): FieldScene {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    powerPreference: "low-power"
  })
  const ratio = Math.min(window.devicePixelRatio, 2)
  renderer.setPixelRatio(ratio)
  renderer.setClearColor(0x000000, 0)

  const scene = new Scene()
  const camera = new PerspectiveCamera(35, 1, 0.1, 20)
  camera.position.z = 5

  const small = canvas.clientWidth < 420
  const { positions, seeds } = spherePoints(small ? 520 : 900, 0.95)
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new BufferAttribute(positions, 3))
  geometry.setAttribute("aSeed", new BufferAttribute(seeds, 1))

  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSpread: { value: 0 },
      uSize: { value: 2.4 * ratio },
      uColor: { value: new Color(INK.light) },
      uOpacity: { value: 0.4 }
    }
  })

  const field = new Group()
  field.add(new Points(geometry, material))
  field.rotation.x = 0.35
  scene.add(field)

  function applyTheme() {
    const dark = isDark()
    material.uniforms.uColor.value.set(dark ? INK.dark : INK.light)
    material.uniforms.uOpacity.value = dark ? 0.45 : 0.32
  }
  applyTheme()
  const themeObserver = new MutationObserver(applyTheme)
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"]
  })

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (width === 0 || height === 0) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(canvas)
  resize()

  let visible = true
  const viewport = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
  })
  viewport.observe(canvas)

  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? 0.25
    : 1
  let spread = 0
  const pointer = { x: 0, y: 0 }
  const tilt = { x: 0, y: 0 }
  let spin = 0
  let last = performance.now()
  let frame = 0

  const loop = (now: number) => {
    const delta = Math.min(Math.max((now - last) / 1000, 0), 0.1)
    last = now
    if (visible) {
      const follow = 1 - Math.exp(-delta * 3)
      tilt.x += (pointer.y * 0.25 - tilt.x) * follow
      tilt.y += (pointer.x * 0.35 - tilt.y) * follow
      spin += delta * 0.06 * calm
      field.rotation.set(0.35 + tilt.x, spin + tilt.y, 0)
      material.uniforms.uTime.value += delta * calm
      material.uniforms.uSpread.value +=
        (spread - material.uniforms.uSpread.value) * follow
      renderer.render(scene, camera)
    }
    frame = requestAnimationFrame(loop)
  }
  frame = requestAnimationFrame(loop)

  return {
    setSpread: (value) => {
      spread = value
    },
    setPointer: (x, y) => {
      pointer.x = x
      pointer.y = y
    },
    dispose: () => {
      cancelAnimationFrame(frame)
      themeObserver.disconnect()
      resizeObserver.disconnect()
      viewport.disconnect()
      geometry.dispose()
      material.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    }
  }
}
