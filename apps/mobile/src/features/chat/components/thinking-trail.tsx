import { useEffect, useState } from "react"
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native"
import {
  ChevronRightIcon,
  FileTextIcon,
  ImageIcon,
  type LucideIcon,
  PaperclipIcon
} from "lucide-react-native"
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import {
  ToolStep,
  describeToolCall
} from "@/features/tools/components/tool-call"
import { RADIUS, useTheme } from "@/theme"
import type { TrailStep } from "../libs/message-blocks"

/*
 * Port de thinking-trail.tsx (y chain-of-thought de la web): el hilo de
 * trabajo plegado. Mientras trabaja cuenta el paso actual; al terminar, un
 * resumen ("Pensó y usó 2 herramientas").
 */

export function ThinkingTrail({
  steps,
  active
}: {
  steps: TrailStep[]
  active: boolean
}) {
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)
  const failed = steps.filter(
    (step) =>
      step.kind === "tool" && describeToolCall(step.part).status === "failed"
  ).length

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.head}
      >
        <ThinkingMark active={active} />
        <Text
          variant="small"
          tone={active ? "default" : "muted"}
          style={styles.shrink}
        >
          {active ? liveLabel(steps.at(-1)) : summary(steps)}
          {!active && failed > 0 ? (
            <Text
              variant="small"
              tone="destructive"
            >
              {` · ${plural(failed, "falló", "fallaron")}`}
            </Text>
          ) : null}
        </Text>
        <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}>
          <Icon
            icon={ChevronRightIcon}
            size={14}
            color="mutedForeground"
          />
        </View>
      </Pressable>

      {open && (
        <View style={[styles.body, { borderLeftColor: colors.border }]}>
          {steps.map((step, index) => {
            const isLast = active && index === steps.length - 1

            if (step.kind === "reasoning") {
              return (
                <Step key={index}>
                  <Text
                    variant="small"
                    tone={isLast ? "default" : "muted"}
                  >
                    {step.text.trim()}
                  </Text>
                </Step>
              )
            }

            if (step.kind === "files") {
              return (
                <Step
                  key={index}
                  icon={PaperclipIcon}
                >
                  <Text
                    variant="small"
                    tone="muted"
                  >
                    Leyó {plural(step.files.length, "archivo", "archivos")}
                  </Text>
                  <View style={styles.files}>
                    {step.files.map((file, fileIndex) => (
                      <View
                        key={fileIndex}
                        style={[styles.file, { backgroundColor: colors.muted }]}
                      >
                        <Icon
                          icon={
                            file.mediaType.startsWith("image/")
                              ? ImageIcon
                              : FileTextIcon
                          }
                          size={14}
                          color="mutedForeground"
                        />
                        <Text
                          variant="xs"
                          numberOfLines={1}
                        >
                          {file.filename ?? "adjunto"}
                        </Text>
                      </View>
                    ))}
                  </View>
                </Step>
              )
            }

            const info = describeToolCall(step.part)
            return (
              <Step
                key={step.part.toolCallId}
                icon={info.Icon}
                failed={info.status === "failed"}
              >
                <ToolStep part={step.part} />
              </Step>
            )
          })}
        </View>
      )}
    </View>
  )
}

function Step({
  icon,
  failed = false,
  children
}: {
  icon?: LucideIcon
  failed?: boolean
  children: React.ReactNode
}) {
  return (
    <View style={styles.step}>
      {icon && (
        <View style={styles.stepIcon}>
          <Icon
            icon={icon}
            size={14}
            color={failed ? "destructive" : "mutedForeground"}
          />
        </View>
      )}
      <View style={styles.shrink}>{children}</View>
    </View>
  )
}

/**
 * La marca del hilo: un punto del orbe con sus azules (`.thinking-mark` de la
 * web). Respira mientras la IA piensa.
 */
function ThinkingMark({ active }: { active: boolean }) {
  const { scheme } = useTheme()
  const [pulse] = useState(() => new Animated.Value(0))

  useEffect(() => {
    if (!active) return
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true
        })
      ])
    )
    loop.start()
    return () => {
      loop.stop()
      pulse.setValue(0)
    }
  }, [active, pulse])

  const [light, body] =
    scheme === "dark" ? ["#87a3ff", "#19288f"] : ["#bccbff", "#3450d8"]

  return (
    <Animated.View
      style={{
        width: 14,
        height: 14,
        opacity: pulse.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 0.55]
        }),
        transform: [
          {
            scale: pulse.interpolate({
              inputRange: [0, 1],
              outputRange: [1, 0.7]
            })
          }
        ]
      }}
    >
      <Svg
        width={14}
        height={14}
      >
        <Defs>
          <RadialGradient
            id={`mark-${scheme}`}
            cx="35%"
            cy="30%"
            r="75%"
          >
            <Stop
              offset="0"
              stopColor={light}
            />
            <Stop
              offset="0.45"
              stopColor="#5b7ff5"
            />
            <Stop
              offset="1"
              stopColor={body}
            />
          </RadialGradient>
        </Defs>
        <Rect
          width={14}
          height={14}
          rx={7}
          fill={`url(#mark-${scheme})`}
        />
      </Svg>
    </Animated.View>
  )
}

// Lo que está haciendo ahora, según el último paso.
function liveLabel(step: TrailStep | undefined): string {
  if (step?.kind === "tool") {
    const info = describeToolCall(step.part)
    return info.status === "running" ? info.runningLabel : "Pensando…"
  }
  if (step?.kind === "files") return "Leyendo los archivos…"
  return "Pensando…"
}

// "Pensó", "Pensó y usó 2 herramientas", "Leyó 1 archivo y pensó"…
function summary(steps: TrailStep[]): string {
  const tools = steps.filter((step) => step.kind === "tool")
  const files = steps.flatMap((step) =>
    step.kind === "files" ? step.files : []
  )
  const thought = steps.some((step) => step.kind === "reasoning")

  if (tools.length === 1 && !thought && files.length === 0) {
    return describeToolCall(tools[0].part).label
  }

  const pieces = [
    files.length > 0 && `leyó ${plural(files.length, "archivo", "archivos")}`,
    thought && "pensó",
    tools.length > 0 &&
      `usó ${plural(tools.length, "herramienta", "herramientas")}`
  ].filter((piece): piece is string => Boolean(piece))

  const text =
    pieces.length > 1
      ? `${pieces.slice(0, -1).join(", ")} y ${pieces.at(-1)}`
      : (pieces[0] ?? "pensó")
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

const styles = StyleSheet.create({
  shrink: { flex: 1, minWidth: 0 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  body: {
    marginTop: 8,
    marginLeft: 6,
    paddingLeft: 16,
    borderLeftWidth: 1,
    gap: 10
  },
  step: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  stepIcon: { marginTop: 3 },
  files: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  file: {
    maxWidth: 224,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADIUS.md,
    paddingHorizontal: 8,
    paddingVertical: 4
  }
})
