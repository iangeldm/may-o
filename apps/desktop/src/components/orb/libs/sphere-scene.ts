import {
  AdditiveBlending,
  Color,
  IcosahedronGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial
} from "three"
import {
  HALO_FRAGMENT,
  HALO_VERTEX,
  ORB_FRAGMENT,
  ORB_VERTEX
} from "@/components/orb/libs/sphere-shaders"
import { createStage, ease, motionScale } from "@/components/orb/libs/stage"
import { readLevel } from "@/components/orb/libs/voice-level"
import type { OrbScene, OrbState } from "@/components/orb/types"

// Variante "sphere": esfera sólida azul noche que fluye, con halo.

const COLORS = {
  deep: "#0b1532",
  mid: "#3a5599",
  light: "#bdd0ff",
  halo: "#7593ff"
}

// Cómo se ve cada estado (la voz suma encima).
const LOOKS: Record<
  OrbState,
  {
    amp: number
    speed: number
    glow: number
    halo: number
    dim: number
    spin: number
  }
> = {
  idle: { amp: 0.06, speed: 0.25, glow: 0.65, halo: 0.5, dim: 0, spin: 0.12 },
  listening: {
    amp: 0.08,
    speed: 0.45,
    glow: 0.85,
    halo: 0.65,
    dim: 0,
    spin: 0.18
  },
  thinking: { amp: 0.14, speed: 1.1, glow: 0.8, halo: 0.6, dim: 0, spin: 0.7 },
  speaking: { amp: 0.08, speed: 0.5, glow: 0.9, halo: 0.7, dim: 0, spin: 0.2 },
  asleep: {
    amp: 0.03,
    speed: 0.1,
    glow: 0.35,
    halo: 0.12,
    dim: 0.45,
    spin: 0.05
  }
}

export function createSphereScene(canvas: HTMLCanvasElement): OrbScene {
  const stage = createStage(canvas)
  const small = canvas.clientWidth < 64

  const orbMaterial = new ShaderMaterial({
    vertexShader: ORB_VERTEX,
    fragmentShader: ORB_FRAGMENT,
    uniforms: {
      uPhase: { value: 0 },
      uAmp: { value: LOOKS.idle.amp },
      uGlow: { value: LOOKS.idle.glow },
      uDim: { value: 0 },
      uDeep: { value: new Color(COLORS.deep) },
      uMid: { value: new Color(COLORS.mid) },
      uLight: { value: new Color(COLORS.light) }
    }
  })
  const orb = new Mesh(
    new IcosahedronGeometry(0.9, small ? 10 : 36),
    orbMaterial
  )
  stage.scene.add(orb)

  const haloMaterial = new ShaderMaterial({
    vertexShader: HALO_VERTEX,
    fragmentShader: HALO_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uColor: { value: new Color(COLORS.halo) },
      uIntensity: { value: LOOKS.idle.halo }
    }
  })
  const halo = new Mesh(new PlaneGeometry(3.2, 3.2), haloMaterial)
  halo.position.z = -0.6
  stage.scene.add(halo)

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
    now.amp = ease(now.amp, look.amp + now.level * 0.16, delta)
    now.speed = ease(now.speed, look.speed + now.level * 1.4, delta)
    now.glow = ease(now.glow, look.glow + now.level * 0.8, delta)
    now.halo = ease(now.halo, look.halo + now.level * 0.7, delta)
    now.dim = ease(now.dim, look.dim, delta)
    now.spin = ease(now.spin, look.spin, delta)

    phase += delta * now.speed * calm
    orb.rotation.y += delta * now.spin * calm
    orb.rotation.x = Math.sin(phase * 0.3) * 0.15
    orb.scale.setScalar(1 + now.level * 0.08)

    orbMaterial.uniforms.uPhase.value = phase
    orbMaterial.uniforms.uAmp.value = now.amp
    orbMaterial.uniforms.uGlow.value = now.glow
    orbMaterial.uniforms.uDim.value = now.dim
    haloMaterial.uniforms.uIntensity.value = now.halo * (1 - now.dim)
  })

  return {
    setState: (next) => {
      state = next
    },
    dispose: stage.dispose
  }
}
