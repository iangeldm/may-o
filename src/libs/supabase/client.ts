import { AppState, Platform } from "react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { createClient } from "@supabase/supabase-js"
import type { Database } from "./database.types"

/*
 * El cliente de Supabase de la app. A diferencia de la web (todo en el
 * servidor), aquí se consulta directo: las políticas RLS limitan cada tabla a
 * su dueño. Nunca se lee `provider_keys.api_key`: el perfil llega de /api/profile.
 */

const url = process.env.EXPO_PUBLIC_SUPABASE_URL
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error(
    "Faltan EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY en .env (ver .env.example)."
  )
}

export const supabase = createClient<Database>(url, key, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // Google vuelve a la app con un código (PKCE), no con el token en la URL.
    flowType: "pkce"
  }
})

export type Supabase = typeof supabase

// La sesión se renueva solo mientras la app está abierta.
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") supabase.auth.startAutoRefresh()
    else supabase.auth.stopAutoRefresh()
  })
}

/** El usuario de la sesión guardada, o `null`. */
export async function getUser() {
  const {
    data: { session }
  } = await supabase.auth.getSession()
  return session?.user ?? null
}
