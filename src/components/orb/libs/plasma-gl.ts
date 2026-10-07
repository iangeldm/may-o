import type { ExpoWebGLRenderingContext } from "expo-gl"
import type { OrbState } from "@/components/orb"
import { PLASMA_FRAGMENT } from "@/components/orb/libs/plasma-shaders"
import { readLevel } from "@/components/orb/libs/voice-level"

/*
 * La variante "plasma" de la web (plasma-scene.ts) sin three.js: el shader es
 * el mismo (copiado de la web) y se pinta en un cuadrado que cubre el
 * GLView. Aquí va lo que en la web hace three: el vertex shader, los colores
 * en espacio lineal, la salida en sRGB y la mezcla con transparencia.
 *
 * Los valores de LOOKS y del bucle son los de plasma-scene.ts: si cambian
 * allá, se cambian aquí.
 */

interface Look {
  speed: number
  spin: number
  amp: number
  energy: number
  glow: number
  core: number
}

const LOOKS: Record<OrbState, Look> = {
  idle: {
    speed: 0.35,
    spin: 0.14,
    amp: 0.04,
    energy: 0.8,
    glow: 0.7,
    core: 0.5
  },
  listening: {
    speed: 0.55,
    spin: 0.2,
    amp: 0.05,
    energy: 1,
    glow: 0.95,
    core: 0.7
  },
  thinking: {
    speed: 1.15,
    spin: 0.55,
    amp: 0.055,
    energy: 0.95,
    glow: 0.85,
    core: 0.55
  },
  speaking: {
    speed: 0.7,
    spin: 0.22,
    amp: 0.05,
    energy: 1,
    glow: 0.95,
    core: 0.75
  },
  asleep: {
    speed: 0.1,
    spin: 0.04,
    amp: 0.025,
    energy: 0.35,
    glow: 0.3,
    core: 0.2
  }
}

/** Los tres azules del orbe (los de `colors.orb`). */
export interface PlasmaColors {
  night: string
  color: string
  bright: string
}

export interface PlasmaScene {
  setState: (state: OrbState) => void
  setColors: (colors: PlasmaColors) => void
  /** Con "reducir movimiento", todo va más lento. */
  setCalm: (calm: boolean) => void
  dispose: () => void
}

const VERTEX = `
attribute vec2 position;
varying vec2 vUv;

void main() {
  vUv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}
`

/*
 * El fragment de la web, listo para WebGL 1 sin three: precisión, fwidth con
 * su extensión (si no hay, un desenfoque fijo de unos píxeles) y la salida a
 * sRGB que three mete con #include <colorspace_fragment>.
 */
function fragmentSource(): string {
  const COLORSPACE = "#include <colorspace_fragment>"
  const FWIDTH = "float blur = fwidth(n);"
  if (
    !PLASMA_FRAGMENT.includes(COLORSPACE) ||
    !PLASMA_FRAGMENT.includes(FWIDTH)
  ) {
    throw new Error("El shader de la web cambió: revisar plasma-gl.ts")
  }
  const body = PLASMA_FRAGMENT.replace(
    FWIDTH,
    `#ifdef GL_OES_standard_derivatives
  float blur = fwidth(n);
  #else
  float blur = uPixel * 3.0;
  #endif`
  ).replace(
    COLORSPACE,
    `gl_FragColor.rgb = mix(
    pow(gl_FragColor.rgb, vec3(0.41666)) * 1.055 - vec3(0.055),
    gl_FragColor.rgb * 12.92,
    vec3(lessThanEqual(gl_FragColor.rgb, vec3(0.0031308)))
  );`
  )
  return `#ifdef GL_OES_standard_derivatives
#extension GL_OES_standard_derivatives : enable
#endif
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
${body}`
}

/** "#5b7ff5" → RGB lineal (three convierte así los colores de los uniforms). */
function linear(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.replace("#", ""), 16)
  const channel = (byte: number) => {
    const c = byte / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return [
    channel((value >> 16) & 255),
    channel((value >> 8) & 255),
    channel(value & 255)
  ]
}

/** Rotación de un Euler XYZ (como three), en columnas para uniformMatrix3fv. */
function rotation(x: number, y: number, z: number): Float32Array {
  const a = Math.cos(x)
  const b = Math.sin(x)
  const c = Math.cos(y)
  const d = Math.sin(y)
  const e = Math.cos(z)
  const f = Math.sin(z)
  const ae = a * e
  const af = a * f
  const be = b * e
  const bf = b * f
  return new Float32Array([
    c * e,
    af + be * d,
    bf - ae * d,
    -c * f,
    ae - bf * d,
    be + af * d,
    d,
    -b * c,
    a * c
  ])
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) throw new Error("Sin shader")
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader)
    gl.deleteShader(shader)
    throw new Error(`Shader del orbe: ${log}`)
  }
  return shader
}

const ease = (from: number, to: number, delta: number) =>
  from + (to - from) * (1 - Math.exp(-delta * 6))

/**
 * Arranca el orbe en un contexto de expo-gl. Lanza un error si el GPU no
 * puede (el componente cae al disco de respaldo).
 */
export function createPlasmaGL(
  gl: ExpoWebGLRenderingContext,
  options: { size: number; calm: boolean; colors: PlasmaColors }
): PlasmaScene {
  gl.getExtension("OES_standard_derivatives")
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX)
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource())
  const program = gl.createProgram()
  if (!program) throw new Error("Sin programa")
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Programa del orbe: ${gl.getProgramInfoLog(program)}`)
  }
  gl.useProgram(program)

  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW
  )
  const position = gl.getAttribLocation(program, "position")
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)

  const at = (name: string) => gl.getUniformLocation(program, name)
  const u = {
    time: at("uTime"),
    fit: at("uFit"),
    pixel: at("uPixel"),
    radius: at("uRadius"),
    room: at("uRoom"),
    scale: at("uScale"),
    amp: at("uAmp"),
    energy: at("uEnergy"),
    glow: at("uGlow"),
    core: at("uCore"),
    spin: at("uSpin"),
    night: at("uNight"),
    color: at("uColor"),
    bright: at("uBright")
  }

  // Tamaño: lo mismo que el onResize de plasma-scene.ts (siempre cuadrado).
  const width = gl.drawingBufferWidth
  const height = gl.drawingBufferHeight
  gl.viewport(0, 0, width, height)
  const small = 1 - Math.min(Math.max((options.size - 32) / 64, 0), 1)
  const radius = 0.56 + small * 0.14
  gl.uniform2f(u.fit, Math.max(width / height, 1), Math.max(height / width, 1))
  gl.uniform1f(u.pixel, 2 / Math.min(width, height))
  gl.uniform1f(u.radius, radius)
  gl.uniform1f(u.room, 0.97 - radius * 1.12)

  function setColors(colors: PlasmaColors) {
    gl.uniform3fv(u.night, linear(colors.night))
    gl.uniform3fv(u.color, linear(colors.color))
    gl.uniform3fv(u.bright, linear(colors.bright))
  }
  setColors(options.colors)

  gl.enable(gl.BLEND)
  gl.blendFuncSeparate(
    gl.SRC_ALPHA,
    gl.ONE_MINUS_SRC_ALPHA,
    gl.ONE,
    gl.ONE_MINUS_SRC_ALPHA
  )
  gl.clearColor(0, 0, 0, 0)

  // El bucle de plasma-scene.ts: crece y late con la voz.
  let calm = options.calm ? 0.35 : 1
  let state: OrbState = "idle"
  const now = { ...LOOKS.idle, level: 0 }
  let time = Math.random() * 100
  let breath = Math.random() * 10
  let spinY = 0
  let frame = 0
  let last = performance.now()
  let alive = true

  const loop = (stamp: number) => {
    if (!alive) return
    const delta = Math.min(Math.max((stamp - last) / 1000, 0), 0.1)
    last = stamp
    const look = LOOKS[state]
    const level =
      state === "speaking"
        ? readLevel("ai")
        : state === "listening"
          ? readLevel("user")
          : 0
    now.level +=
      (level - now.level) * Math.min(1, delta * (level > now.level ? 18 : 6))
    now.speed = ease(now.speed, look.speed + now.level * 0.9, delta)
    now.spin = ease(now.spin, look.spin + now.level * 0.25, delta)
    now.amp = ease(now.amp, look.amp + now.level * 0.04, delta)
    now.energy = ease(now.energy, look.energy + now.level * 0.25, delta)
    now.glow = ease(now.glow, look.glow + now.level * 0.5, delta)
    now.core = ease(now.core, look.core + now.level * 0.6, delta)

    const step = delta * calm
    time += step * now.speed
    breath += step
    spinY += step * now.spin

    gl.uniform1f(u.time, time)
    gl.uniformMatrix3fv(
      u.spin,
      false,
      rotation(
        0.3 + Math.sin(breath * 0.23) * 0.2,
        spinY,
        Math.sin(breath * 0.17) * 0.15
      )
    )
    gl.uniform1f(
      u.scale,
      1 + Math.sin(breath * 1.1) * 0.012 * calm + now.level * 0.07
    )
    gl.uniform1f(u.amp, now.amp)
    gl.uniform1f(u.energy, now.energy)
    gl.uniform1f(u.glow, now.glow)
    gl.uniform1f(u.core, now.core)

    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.endFrameEXP()
    frame = requestAnimationFrame(loop)
  }
  frame = requestAnimationFrame(loop)

  return {
    setState: (next) => {
      state = next
    },
    setColors,
    setCalm: (next) => {
      calm = next ? 0.35 : 1
    },
    dispose: () => {
      alive = false
      cancelAnimationFrame(frame)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteShader(vertex)
      gl.deleteShader(fragment)
    }
  }
}
