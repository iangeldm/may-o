import { useEffect } from "react"
import { View } from "react-native"
import { FunnelDisplay_600SemiBold } from "@expo-google-fonts/funnel-display"
import {
  FunnelSans_400Regular,
  FunnelSans_500Medium,
  FunnelSans_600SemiBold,
  FunnelSans_700Bold
} from "@expo-google-fonts/funnel-sans"
import { useFonts } from "expo-font"
import { Slot } from "expo-router"
import * as SplashScreen from "expo-splash-screen"
import { StatusBar } from "expo-status-bar"
import { SafeAreaProvider } from "react-native-safe-area-context"
import { SessionProvider } from "@/libs/supabase/session-provider"
import { ThemeProvider, useTheme } from "@/theme"

SplashScreen.preventAutoHideAsync().catch(() => {})

/** Fuentes, tema y sesión para toda la app. */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    FunnelDisplay_600SemiBold,
    FunnelSans_400Regular,
    FunnelSans_500Medium,
    FunnelSans_600SemiBold,
    FunnelSans_700Bold
  })
  const ready = fontsLoaded || fontError !== null

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {})
  }, [ready])

  if (!ready) return null

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SessionProvider>
          <Frame />
        </SessionProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  )
}

function Frame() {
  const { colors, scheme } = useTheme()
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Slot />
    </View>
  )
}
