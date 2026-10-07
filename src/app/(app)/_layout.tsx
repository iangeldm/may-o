import { ActivityIndicator, StyleSheet, View } from "react-native"
import { type Href, Redirect, Slot } from "expo-router"
import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { ShellProvider } from "@/features/shell"
import { AppFrame } from "@/features/shell/components/app-frame"
import { signOut } from "@/features/user/api/auth"
import { useSession } from "@/libs/supabase/session-provider"
import { useTheme } from "@/theme"

/**
 * Las páginas privadas: sin sesión, a iniciar sesión (el `proxy.ts` de la
 * web); con ella, dentro del marco (sidebar, menú de usuario, Configuración).
 */
export default function AppLayout() {
  const { session, loading } = useSession()
  if (loading) return null
  if (!session) return <Redirect href={SITE.routes.signIn as Href} />

  return (
    <ShellProvider
      fallback={(status, retry) => (
        <ShellStatus
          status={status}
          retry={retry}
        />
      )}
    >
      <AppFrame>
        <Slot />
      </AppFrame>
    </ShellProvider>
  )
}

function ShellStatus({
  status,
  retry
}: {
  status: "loading" | "error"
  retry: () => void
}) {
  const { colors } = useTheme()

  if (status === "loading") {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.mutedForeground} />
      </View>
    )
  }

  return (
    <View style={styles.center}>
      <Text variant="dialogTitle">No pudimos cargar tu cuenta.</Text>
      <Text
        variant="small"
        tone="muted"
        style={styles.copy}
      >
        Revisa tu conexión. Si sigue pasando, la dirección de {SITE.brand.name}{" "}
        ({SITE.site.url}) puede no responder.
      </Text>
      <View style={styles.buttons}>
        <Button
          variant="ghost"
          onPress={signOut}
        >
          Cerrar sesión
        </Button>
        <Button onPress={retry}>Reintentar</Button>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24
  },
  copy: { textAlign: "center", maxWidth: 384 },
  buttons: { flexDirection: "row", gap: 8 }
})
