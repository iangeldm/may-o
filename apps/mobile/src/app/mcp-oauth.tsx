import { type Href, Redirect } from "expo-router"
import { SITE } from "@/config/site"

/**
 * Adonde vuelve el inicio de sesión de un conector (mayo://mcp-oauth). Lo
 * termina `finishServiceLogin`; si la app se abrió por este enlace, sigue a
 * Conectores.
 */
export default function McpOAuth() {
  return (
    <Redirect
      href={`${SITE.routes.extensions}?kind=connectors&scope=mine` as Href}
    />
  )
}
