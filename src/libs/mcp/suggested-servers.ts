/*
 * Servidores MCP públicos y gratuitos para probar sin configurar nada (no
 * piden clave). Se abren en el editor ya llenos.
 */

export interface SuggestedServer {
  name: string
  url: string
  description: string
}

export const SUGGESTED_SERVERS: SuggestedServer[] = [
  {
    name: "DeepWiki",
    url: "https://mcp.deepwiki.com/mcp",
    description:
      "Pregunta por cualquier repositorio público de GitHub y lee su documentación."
  },
  {
    name: "Context7",
    url: "https://mcp.context7.com/mcp",
    description:
      "Documentación al día de librerías y frameworks para programar sin inventos."
  }
]
