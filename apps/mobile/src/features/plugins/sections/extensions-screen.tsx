import { useState } from "react"
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions
} from "react-native"
import { type Href, router, useLocalSearchParams } from "expo-router"
import { ShieldCheckIcon } from "lucide-react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { PageBar } from "@/components/page-bar"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { useShell } from "@/features/shell"
import { LAYOUT, RADIUS, TYPE, useTheme } from "@/theme"
import { ExtensionsBrowser } from "../components/extensions-browser"
import type { ExtensionsKind, ExtensionsScope } from "../types"

const KINDS: ExtensionsKind[] = ["skills", "connectors", "extensions"]

/** /extensions (web: sections/extensions.tsx). `?kind=` y `?scope=` como allá. */
export function ExtensionsScreen() {
  const shell = useShell()
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const params = useLocalSearchParams<{ kind?: string; scope?: string }>()
  const [kind, setKind] = useState<ExtensionsKind>(
    KINDS.includes(params.kind as ExtensionsKind)
      ? (params.kind as ExtensionsKind)
      : "extensions"
  )
  const scope: ExtensionsScope = params.scope === "mine" ? "mine" : "discover"
  const wide = width >= LAYOUT.md

  return (
    <View style={[styles.page, { paddingTop: insets.top }]}>
      <PageBar
        title="Extensiones"
        onOpenSidebar={shell.openSidebar}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: wide ? 24 : 16, paddingTop: wide ? 32 : 16 }
        ]}
      >
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text
              style={[TYPE.display, wide && { fontSize: 36, lineHeight: 40 }]}
            >
              Extensiones
            </Text>
            <Text
              tone="muted"
              style={styles.subtitle}
            >
              Enséñale a {SITE.brand.name} a trabajar a tu manera y conéctalo
              con tus herramientas.
            </Text>
          </View>
          {shell.profile.isAdmin && (
            <Pressable
              accessibilityRole="link"
              onPress={() =>
                router.push(`${SITE.routes.extensions}/review` as Href)
              }
              style={({ pressed }) => [
                styles.review,
                pressed && { backgroundColor: colors.muted }
              ]}
            >
              <Icon
                icon={ShieldCheckIcon}
                color="mutedForeground"
              />
              <Text
                variant="label"
                tone="muted"
              >
                Revisar
              </Text>
            </Pressable>
          )}
        </View>

        <ExtensionsBrowser
          kind={kind}
          onKindChange={setKind}
          showKinds
          initialScope={scope}
        />
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  content: {
    width: "100%",
    maxWidth: 1024,
    alignSelf: "center",
    gap: 24,
    paddingBottom: 64
  },
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 16
  },
  subtitle: { marginTop: 8, maxWidth: 576 },
  review: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12
  }
})
