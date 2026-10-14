import {
  Color,
  Euler,
  Matrix3,
  Matrix4,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2
} from "three"
import {
  PLASMA_FRAGMENT,
  PLASMA_VERTEX
} from "@/components/orb/libs/plasma-shaders"
import { createStage, ease, motionScale } from "@/components/orb/libs/stage"
import { readLevel } from "@/components/orb/libs/voice-level"
import type { OrbScene, OrbState } from "@/components/orb/types"

// Variante "plasma" (la predeterminada): esfera azul con plasma que fluye; crece y late con la voz.

// Solo azules. En tema claro el cuerpo es más vivo y las vetas más pálidas (el azul noche se leía negro).
const THEMES = {
  dark: { night: "#19288f", bright: "#87a3ff" },
  light: { night: "#3450d8", bright: "#bccbff" }
}

const PALETTE = {
  color: "#5b7ff5",
  bright: "#87a3ff"
}

// Cómo se ve cada estado (la voz suma encima).
interface Look {
  speed: number // qué tan rápido fluye el plasma
  spin: number // qué tan rápido gira por dentro
  amp: number // cuánto ondula el contorno
  energy: number // brillo de las vetas y el borde
  glow: number // halo y corona
  core: number // brillo del núcleo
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

export function createPlasmaScene(canvas: HTMLCanvasElement): OrbScene {
  const uniforms = {
    uTime: { value: Math.random() * 100 },
    uFit: { value: new Vector2(1, 1) },
    uPixel: { value: 0.02 },
    uRadius: { value: 0.56 },
    uRoom: { value: 0.4 },
    uScale: { value: 1 },
    uAmp: { value: LOOKS.idle.amp },
    uEnergy: { value: LOOKS.idle.energy },
    uGlow: { value: LOOKS.idle.glow },
    uCore: { value: LOOKS.idle.core },
    uSpin: { value: new Matrix3() },
    uNight: { value: new Color(THEMES.dark.night) },
    uColor: { value: new Color(PALETTE.color) },
    uBright: { value: new Color(PALETTE.bright) }
  }

  const stage = createStage(canvas, (height, width) => {
    const side = Math.min(width, height)
    uniforms.uPixel.value = 2 / side
    const size = Math.min(canvas.clientWidth, canvas.clientHeight)
    const small = 1 - Math.min(Math.max((size - 32) / 64, 0), 1)
    uniforms.uRadius.value = 0.56 + small * 0.14
    uniforms.uRoom.value = 0.97 - uniforms.uRadius.value * 1.12
    uniforms.uFit.value.set(
      Math.max(width / height, 1),
      Math.max(height / width, 1)
    )
  })

  const material = new ShaderMaterial({
    vertexShader: PLASMA_VERTEX,
    fragmentShader: PLASMA_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    uniforms
  })
  const quad = new Mesh(new PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  stage.scene.add(quad)

  function applyTheme() {
    const dark = document.documentElement.classList.contains("dark")
    const theme = dark ? THEMES.dark : THEMES.light
    uniforms.uNight.value.set(theme.night)
    uniforms.uBright.value.set(theme.bright)
  }
  applyTheme()
  const themeObserver = new MutationObserver(applyTheme)
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"]
  })

  const calm = motionScale()
  let state: OrbState = "idle"
  const now = { ...LOOKS.idle, level: 0 }
  const spin = new Euler(0.3, 0, 0)
  const rotation = new Matrix4()
  let breath = Math.random() * 10

  stage.run((delta) => {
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
    uniforms.uTime.value += step * now.speed
    breath += step

    spin.y += step * now.spin
    spin.x = 0.3 + Math.sin(breath * 0.23) * 0.2
    spin.z = Math.sin(breath * 0.17) * 0.15
    uniforms.uSpin.value.setFromMatrix4(rotation.makeRotationFromEuler(spin))

    uniforms.uScale.value =
      1 + Math.sin(breath * 1.1) * 0.012 * calm + now.level * 0.07
    uniforms.uAmp.value = now.amp
    uniforms.uEnergy.value = now.energy
    uniforms.uGlow.value = now.glow
    uniforms.uCore.value = now.core
  })

  return {
    setState: (next) => {
      state = next
    },
    dispose: () => {
      themeObserver.disconnect()
      stage.dispose()
    }
  }
}
