import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  TorusGeometry
} from "three"
import {
  CORE_FRAGMENT,
  CORE_VERTEX,
  GLOW_FRAGMENT,
  PARTICLE_FRAGMENT,
  PARTICLE_VERTEX,
  RING_FRAGMENT,
  RING_VERTEX,
  SHELL_FRAGMENT,
  SHELL_VERTEX
} from "@/components/orb/libs/core-shaders"
import { createStage, ease, motionScale } from "@/components/orb/libs/stage"
import { readLevel } from "@/components/orb/libs/voice-level"
import type { OrbScene, OrbState } from "@/components/orb/types"

// Variante "core": núcleo, cáscara de cristal, tres anillos y partículas, todo de luz.

// Azul claro por tema: más profundo en claro (se ve sobre blanco), más luminoso en oscuro.
const PALETTES = {
  dark: { color: "#7c9cff", bright: "#dbe5ff", glow: "#8aa6ff" },
  light: { color: "#4f78e6", bright: "#86a5f5", glow: "#6d8ff0" }
}

// Cómo se ve cada estado (la voz suma encima).
interface Look {
  core: number // brillo del núcleo
  amp: number // cuánto se deforman núcleo y partículas
  speed: number // qué tan rápido fluye todo
  glow: number // brillo del borde de la cáscara
  rings: number // brillo de los anillos
  spin: number // velocidad de los anillos
}

const LOOKS: Record<OrbState, Look> = {
  idle: {
    core: 0.75,
    amp: 0.1,
    speed: 0.35,
    glow: 0.8,
    rings: 0.45,
    spin: 0.25
  },
  listening: {
    core: 0.9,
    amp: 0.14,
    speed: 0.55,
    glow: 1,
    rings: 0.6,
    spin: 0.4
  },
  thinking: {
    core: 0.85,
    amp: 0.2,
    speed: 1.2,
    glow: 0.95,
    rings: 0.8,
    spin: 1.3
  },
  speaking: {
    core: 0.95,
    amp: 0.14,
    speed: 0.6,
    glow: 1,
    rings: 0.65,
    spin: 0.5
  },
  asleep: {
    core: 0.3,
    amp: 0.04,
    speed: 0.12,
    glow: 0.45,
    rings: 0.18,
    spin: 0.06
  }
}

const SHELL_RADIUS = 0.95

function isDark(): boolean {
  return document.documentElement.classList.contains("dark")
}

export function createCoreScene(canvas: HTMLCanvasElement): OrbScene {
  const small = canvas.clientWidth < 64

  const particleUniforms = {
    uPhase: { value: 0 },
    uAmp: { value: LOOKS.idle.amp },
    uSize: { value: 1 },
    uBright: { value: new Color() },
    uOpacity: { value: 1 }
  }
  const stage = createStage(canvas, (height) => {
    particleUniforms.uSize.value = height * 0.03
  })

  const orb = new Group()
  stage.scene.add(orb)

  const glow = new Mesh(
    new PlaneGeometry(3.4, 3.4),
    new ShaderMaterial({
      vertexShader: RING_VERTEX,
      fragmentShader: GLOW_FRAGMENT,
      transparent: true,
      depthWrite: false,
      uniforms: { uColor: { value: new Color() }, uIntensity: { value: 0.3 } }
    })
  )
  glow.position.z = -1
  stage.scene.add(glow)

  const core = new Mesh(
    new IcosahedronGeometry(0.42, small ? 6 : 20),
    new ShaderMaterial({
      vertexShader: CORE_VERTEX,
      fragmentShader: CORE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uPhase: { value: 0 },
        uAmp: { value: 0.1 },
        uColor: { value: new Color() },
        uBright: { value: new Color() },
        uIntensity: { value: 0.75 }
      }
    })
  )
  orb.add(core)

  const shell = new Mesh(
    new IcosahedronGeometry(SHELL_RADIUS, small ? 8 : 24),
    new ShaderMaterial({
      vertexShader: SHELL_VERTEX,
      fragmentShader: SHELL_FRAGMENT,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uColor: { value: new Color() },
        uBright: { value: new Color() },
        uGlow: { value: 0.8 },
        uPhase: { value: 0 },
        uRadius: { value: SHELL_RADIUS }
      }
    })
  )
  shell.renderOrder = 2
  orb.add(shell)

  const ringSpecs = [
    { radius: 1.12, tilt: [1.2, 0.3], dashes: 0, speed: 1 },
    { radius: 1.2, tilt: [1.75, -0.6], dashes: 48, speed: -0.7 },
    { radius: 1.05, tilt: [0.5, 1.1], dashes: 120, speed: 0.45 }
  ]
  const rings = ringSpecs.map((spec) => {
    const ring = new Mesh(
      new TorusGeometry(spec.radius, small ? 0.018 : 0.007, 6, 180),
      new ShaderMaterial({
        vertexShader: RING_VERTEX,
        fragmentShader: RING_FRAGMENT,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uColor: { value: new Color() },
          uBright: { value: new Color() },
          uOpacity: { value: 0.45 },
          uDashes: { value: spec.dashes },
          uHead: { value: Math.random() }
        }
      })
    )
    ring.rotation.set(spec.tilt[0], spec.tilt[1], 0)
    ring.renderOrder = 3
    orb.add(ring)
    return { ring, spec }
  })

  const count = small ? 40 : 160
  const positions = new Float32Array(count * 3)
  const seeds = new Float32Array(count)
  for (let index = 0; index < count; index += 1) {
    const u = Math.random() * 2 - 1
    const angle = Math.random() * Math.PI * 2
    const distance = 1.0 + Math.random() * 0.2
    const flat = Math.sqrt(1 - u * u)
    positions[index * 3] = flat * Math.cos(angle) * distance
    positions[index * 3 + 1] = u * distance
    positions[index * 3 + 2] = flat * Math.sin(angle) * distance
    seeds[index] = Math.random()
  }
  const particleGeometry = new BufferGeometry()
  particleGeometry.setAttribute("position", new BufferAttribute(positions, 3))
  particleGeometry.setAttribute("aSeed", new BufferAttribute(seeds, 1))
  const particles = new Points(
    particleGeometry,
    new ShaderMaterial({
      vertexShader: PARTICLE_VERTEX,
      fragmentShader: PARTICLE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      uniforms: particleUniforms
    })
  )
  particles.renderOrder = 4
  orb.add(particles)

  const materials = [
    glow,
    core,
    shell,
    particles,
    ...rings.map((r) => r.ring)
  ].map((object) => object.material as ShaderMaterial)
  function applyTheme() {
    const dark = isDark()
    const palette = dark ? PALETTES.dark : PALETTES.light
    for (const material of materials) {
      material.blending = dark ? AdditiveBlending : NormalBlending
      material.needsUpdate = true
      material.uniforms.uColor?.value.set(palette.color)
      material.uniforms.uBright?.value.set(palette.bright)
    }
    ;(glow.material as ShaderMaterial).uniforms.uColor.value.set(palette.glow)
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
  let phase = 0

  stage.run((delta) => {
    const look = LOOKS[state]
    const level =
      state === "speaking"
        ? readLevel("ai")
        : state === "listening"
          ? readLevel("user")
          : 0

    now.level = ease(now.level, level, delta)
    now.core = ease(now.core, look.core + now.level * 0.5, delta)
    now.amp = ease(now.amp, look.amp + now.level * 0.22, delta)
    now.speed = ease(now.speed, look.speed + now.level * 1.2, delta)
    now.glow = ease(now.glow, look.glow + now.level * 0.5, delta)
    now.rings = ease(now.rings, look.rings + now.level * 0.4, delta)
    now.spin = ease(now.spin, look.spin + now.level * 1.2, delta)

    const step = delta * calm
    phase += step * now.speed

    core.scale.setScalar(1 + now.level * 0.35 + Math.sin(phase * 1.5) * 0.03)
    orb.rotation.y += step * 0.15
    orb.rotation.x = Math.sin(phase * 0.25) * 0.12

    const coreUniforms = (core.material as ShaderMaterial).uniforms
    coreUniforms.uPhase.value = phase
    coreUniforms.uAmp.value = now.amp * 0.6
    coreUniforms.uIntensity.value = Math.min(now.core, 1.2)

    const shellUniforms = (shell.material as ShaderMaterial).uniforms
    shellUniforms.uPhase.value = phase
    shellUniforms.uGlow.value = now.glow

    for (const { ring, spec } of rings) {
      ring.rotation.z += step * now.spin * spec.speed
      const uniforms = (ring.material as ShaderMaterial).uniforms
      uniforms.uOpacity.value = now.rings
      uniforms.uHead.value =
        (uniforms.uHead.value + step * 0.12 * spec.speed) % 1
    }

    particleUniforms.uPhase.value = phase
    particleUniforms.uAmp.value = now.amp
    particleUniforms.uOpacity.value = Math.min(0.25 + now.rings * 0.7, 0.9)

    const glowUniforms = (glow.material as ShaderMaterial).uniforms
    glowUniforms.uIntensity.value = 0.18 + now.core * 0.18 + now.level * 0.3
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
