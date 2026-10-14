import { useEffect, useRef, useState } from "react"
import { AccessibilityInfo, Animated, Easing, View } from "react-native"
import { GLView } from "expo-gl"
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg"
import {
  type PlasmaColors,
  type PlasmaScene,
  createPlasmaGL
} from "@/components/orb/libs/plasma-gl"
import { useReducedMotion, useTheme } from "@/theme"

/** Qué está haciendo May-O (el orbe lo muestra). */
export type OrbState = "idle" | "listening" | "thinking" | "speaking" | "asleep"

// Cuánto respira y a qué ritmo, según lo que hace.
const MOTION: Record<OrbState, { scale: number; ms: number }> = {
  idle: { scale: 0.04, ms: 2400 },
  listening: { scale: 0.1, ms: 900 },
  thinking: { scale: 0.3, ms: 800 },
  speaking: { scale: 0.12, ms: 500 },
  asleep: { scale: 0, ms: 0 }
}

/**
 * El orbe de May-O: el plasma de la web (su mismo shader) con expo-gl. Si no
 * hay GPU o el shader no compila, el disco de respaldo que respira según el
 * estado.
 */
export function Orb({
  state = "idle",
  size = 64
}: {
  state?: OrbState
  size?: number
}) {
  const [failed, setFailed] = useState(!GLView)

  return failed ? (
    <Disc
      state={state}
      size={size}
    />
  ) : (
    <Plasma
      state={state}
      size={size}
      onFail={() => setFailed(true)}
    />
  )
}

function Plasma({
  state,
  size,
  onFail
}: {
  state: OrbState
  size: number
  onFail: () => void
}) {
  const { colors } = useTheme()
  const calm = useReducedMotion()
  const sceneRef = useRef<PlasmaScene | null>(null)
  const { body, main, veins } = colors.orb
  // Lo último que pidió el componente, para la escena que nace después.
  const latest = useRef<{
    state: OrbState
    calm: boolean
    palette: PlasmaColors
  }>({
    state,
    calm,
    palette: { night: body, color: main, bright: veins }
  })

  useEffect(() => {
    const palette = { night: body, color: main, bright: veins }
    latest.current = { state, calm, palette }
    sceneRef.current?.setState(state)
    sceneRef.current?.setCalm(calm)
    sceneRef.current?.setColors(palette)
  }, [state, calm, body, main, veins])
  useEffect(
    () => () => {
      sceneRef.current?.dispose()
      sceneRef.current = null
    },
    []
  )

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    >
      <GLView
        // Otro tamaño, otra escena (el radio depende del tamaño).
        key={size}
        style={{ width: size, height: size }}
        onContextCreate={(gl) => {
          sceneRef.current?.dispose()
          try {
            const { state, calm, palette } = latest.current
            sceneRef.current = createPlasmaGL(gl, {
              size,
              calm,
              colors: palette
            })
            sceneRef.current.setState(state)
          } catch {
            sceneRef.current = null
            onFail()
          }
        }}
      />
    </View>
  )
}

/** El disco de respaldo de la web: gradiente radial con borde de venas. */
function Disc({ state, size }: { state: OrbState; size: number }) {
  const { colors, scheme } = useTheme()
  const [pulse] = useState(() => new Animated.Value(0))

  useEffect(() => {
    const { ms } = MOTION[state]
    let loop: Animated.CompositeAnimation | null = null
    let cancelled = false

    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled || reduce || ms === 0) return
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(pulse, {
              toValue: 1,
              duration: ms / 2,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true
            }),
            Animated.timing(pulse, {
              toValue: 0,
              duration: ms / 2,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true
            })
          ])
        )
        loop.start()
      })

    return () => {
      cancelled = true
      loop?.stop()
      pulse.setValue(0)
    }
  }, [state, pulse])

  const { orb } = colors
  const amount = MOTION[state].scale
  const scale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1 - amount]
  })
  const opacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, state === "thinking" ? 0.55 : 1]
  })
  const id = `orb-${scheme}`

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    >
      <Animated.View
        style={{
          width: size,
          height: size,
          opacity: state === "asleep" ? 0.5 : opacity,
          transform: [{ scale }]
        }}
      >
        <Svg
          width={size}
          height={size}
          viewBox="0 0 100 100"
        >
          <Defs>
            <RadialGradient
              id={`${id}-glow`}
              cx="50%"
              cy="50%"
              r="50%"
            >
              <Stop
                offset="0.55"
                stopColor={orb.main}
                stopOpacity={0.35}
              />
              <Stop
                offset="1"
                stopColor={orb.main}
                stopOpacity={0}
              />
            </RadialGradient>
            <RadialGradient
              id={`${id}-body`}
              cx="50%"
              cy="45%"
              r="50%"
            >
              <Stop
                offset="0"
                stopColor={orb.main}
              />
              <Stop
                offset="0.75"
                stopColor={orb.body}
              />
              <Stop
                offset="1"
                stopColor={orb.body}
              />
            </RadialGradient>
          </Defs>
          <Circle
            cx="50"
            cy="50"
            r="50"
            fill={`url(#${id}-glow)`}
          />
          <Circle
            cx="50"
            cy="50"
            r="30"
            fill={`url(#${id}-body)`}
            stroke={orb.veins}
            strokeOpacity={0.6}
            strokeWidth={1}
          />
        </Svg>
      </Animated.View>
    </View>
  )
}
