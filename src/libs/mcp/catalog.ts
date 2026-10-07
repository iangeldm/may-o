// Copiado de may-o/src/libs/mcp/catalog.ts (scripts/sync-shared.mjs). No editar aquí.
import { SITE } from "@/config/site"

/*
 * El catálogo de conectores: servidores MCP oficiales de cada servicio,
 * listos para conectar con un botón. Casi todos usan OAuth (la persona
 * inicia sesión en el servicio y autoriza); algunos solo piden una clave.
 */

export type CatalogAuth = "oauth" | "bearer" | "none"

/**
 * Servicios sin registro automático: usan el cliente OAuth de las variables de
 * entorno. Sin ellas no se ofrecen.
 */
export type RegisteredClient = "google" | "slack"

export interface CatalogConnector {
  id: string
  name: string
  description: string
  group: ConnectorGroup
  url: string
  auth: CatalogAuth
  /** Solo OAuth: cliente registrado por la app (si no, se registra solo). */
  client?: RegisteredClient
  /** Solo OAuth: los permisos que se piden. */
  scopes?: string[]
  /** Solo con clave: dónde se consigue y cómo se llama. */
  keyUrl?: string
  keyLabel?: string
}

export const CONNECTOR_GROUPS = [
  "Google",
  "Trabajo en equipo",
  "Diseño",
  "Desarrollo",
  "Negocio",
  "Conocimiento",
  "Todo en uno"
] as const

export type ConnectorGroup = (typeof CONNECTOR_GROUPS)[number]

const GOOGLE_DRIVE = [
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/drive.file"
]

export const CONNECTORS: CatalogConnector[] = [
  // --- Google (cliente registrado: GOOGLE_MCP_CLIENT_ID / _SECRET) -------------
  {
    id: "gmail",
    name: "Gmail",
    description: "Busca, lee y resume correos, y deja borradores listos.",
    group: "Google",
    url: "https://gmailmcp.googleapis.com/mcp/v1",
    auth: "oauth",
    client: "google",
    scopes: [
      "https://www.googleapis.com/auth/gmail.readonly",
      "https://www.googleapis.com/auth/gmail.compose"
    ]
  },
  {
    id: "google-calendar",
    name: "Google Calendar",
    description: "Consulta tu agenda, eventos y horarios libres.",
    group: "Google",
    url: "https://calendarmcp.googleapis.com/mcp/v1",
    auth: "oauth",
    client: "google",
    scopes: [
      "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
      "https://www.googleapis.com/auth/calendar.events.freebusy",
      "https://www.googleapis.com/auth/calendar.events.readonly"
    ]
  },
  {
    id: "google-drive",
    name: "Google Drive",
    description: "Encuentra y lee archivos de tu Drive.",
    group: "Google",
    url: "https://drivemcp.googleapis.com/mcp/v1",
    auth: "oauth",
    client: "google",
    scopes: GOOGLE_DRIVE
  },
  {
    id: "google-docs",
    name: "Google Docs",
    description: "Lee y edita tus documentos.",
    group: "Google",
    url: "https://docsmcp.googleapis.com/mcp/v1",
    auth: "oauth",
    client: "google",
    scopes: [
      ...GOOGLE_DRIVE,
      "https://www.googleapis.com/auth/documents.readonly",
      "https://www.googleapis.com/auth/documents"
    ]
  },
  {
    id: "google-sheets",
    name: "Google Sheets",
    description: "Lee y actualiza tus hojas de cálculo.",
    group: "Google",
    url: "https://sheetsmcp.googleapis.com/mcp/v1",
    auth: "oauth",
    client: "google",
    scopes: [
      ...GOOGLE_DRIVE,
      "https://www.googleapis.com/auth/spreadsheets.readonly",
      "https://www.googleapis.com/auth/spreadsheets"
    ]
  },

  // --- Trabajo en equipo ---------------------------------------------------------
  {
    id: "notion",
    name: "Notion",
    description: "Busca, lee y crea páginas y bases de datos de tu Notion.",
    group: "Trabajo en equipo",
    url: "https://mcp.notion.com/mcp",
    auth: "oauth"
  },
  {
    id: "slack",
    name: "Slack",
    description: "Busca conversaciones, lee canales y envía mensajes.",
    group: "Trabajo en equipo",
    url: "https://mcp.slack.com/mcp",
    auth: "oauth",
    client: "slack"
  },
  {
    id: "linear",
    name: "Linear",
    description: "Consulta, crea y actualiza issues y proyectos.",
    group: "Trabajo en equipo",
    url: "https://mcp.linear.app/mcp",
    auth: "oauth"
  },
  {
    id: "asana",
    name: "Asana",
    description: "Tareas, proyectos y estado del equipo.",
    group: "Trabajo en equipo",
    url: "https://mcp.asana.com/sse",
    auth: "oauth"
  },
  {
    id: "monday",
    name: "monday.com",
    description: "Tableros, elementos y actualizaciones de tu equipo.",
    group: "Trabajo en equipo",
    url: "https://mcp.monday.com/sse",
    auth: "oauth"
  },
  {
    id: "atlassian",
    name: "Jira y Confluence",
    description: "Issues de Jira y páginas de Confluence (Atlassian).",
    group: "Trabajo en equipo",
    url: "https://mcp.atlassian.com/v1/sse",
    auth: "oauth"
  },
  {
    id: "todoist",
    name: "Todoist",
    description: "Tus tareas y proyectos personales.",
    group: "Trabajo en equipo",
    url: "https://ai.todoist.net/mcp",
    auth: "oauth"
  },

  // --- Diseño ------------------------------------------------------------------
  {
    id: "canva",
    name: "Canva",
    description: "Busca y crea diseños en tu cuenta de Canva.",
    group: "Diseño",
    url: "https://mcp.canva.com/mcp",
    auth: "oauth"
  },
  {
    id: "figma",
    name: "Figma",
    description: "Lee archivos, frames y variables de diseño.",
    group: "Diseño",
    url: "https://mcp.figma.com/mcp",
    auth: "oauth"
  },
  {
    id: "miro",
    name: "Miro",
    description: "Lee y crea contenido en tus tableros.",
    group: "Diseño",
    url: "https://mcp.miro.com/",
    auth: "oauth"
  },
  {
    id: "webflow",
    name: "Webflow",
    description: "Sitios, páginas y colecciones de tu CMS.",
    group: "Diseño",
    url: "https://mcp.webflow.com/sse",
    auth: "oauth"
  },

  // --- Desarrollo ----------------------------------------------------------------
  {
    id: "github",
    name: "GitHub",
    description: "Repositorios, issues y pull requests.",
    group: "Desarrollo",
    url: "https://api.githubcopilot.com/mcp/",
    auth: "bearer",
    keyLabel: "Token personal de GitHub",
    keyUrl: "https://github.com/settings/personal-access-tokens"
  },
  {
    id: "vercel",
    name: "Vercel",
    description: "Proyectos, despliegues y registros.",
    group: "Desarrollo",
    url: "https://mcp.vercel.com/",
    auth: "oauth"
  },
  {
    id: "sentry",
    name: "Sentry",
    description: "Errores y problemas de tus aplicaciones.",
    group: "Desarrollo",
    url: "https://mcp.sentry.dev/mcp",
    auth: "oauth"
  },
  {
    id: "deepwiki",
    name: "DeepWiki",
    description: "Pregunta por cualquier repositorio público de GitHub.",
    group: "Desarrollo",
    url: "https://mcp.deepwiki.com/mcp",
    auth: "none"
  },
  {
    id: "context7",
    name: "Context7",
    description: "Documentación al día de librerías y frameworks.",
    group: "Desarrollo",
    url: "https://mcp.context7.com/mcp",
    auth: "none"
  },

  // --- Negocio -------------------------------------------------------------------
  {
    id: "stripe",
    name: "Stripe",
    description: "Pagos, clientes, suscripciones y facturas.",
    group: "Negocio",
    url: "https://mcp.stripe.com/",
    auth: "oauth"
  },
  {
    id: "paypal",
    name: "PayPal",
    description: "Pagos, facturas y transacciones.",
    group: "Negocio",
    url: "https://mcp.paypal.com/sse",
    auth: "oauth"
  },
  {
    id: "intercom",
    name: "Intercom",
    description: "Conversaciones y contactos de soporte.",
    group: "Negocio",
    url: "https://mcp.intercom.com/sse",
    auth: "oauth"
  },
  {
    id: "hubspot",
    name: "HubSpot",
    description: "Contactos, empresas y negocios de tu CRM.",
    group: "Negocio",
    url: "https://app.hubspot.com/mcp/v1/http",
    auth: "bearer",
    keyLabel: "Token de app privada de HubSpot",
    keyUrl: "https://developers.hubspot.com/docs/api/private-apps"
  },

  // --- Conocimiento --------------------------------------------------------------
  {
    id: "airtable",
    name: "Airtable",
    description: "Bases, tablas y registros.",
    group: "Conocimiento",
    url: "https://mcp.airtable.com/mcp",
    auth: "oauth"
  },

  // --- Todo en uno (miles de apps con una clave) --------------------------------
  {
    id: "zapier",
    name: "Zapier (Microsoft 365 y 8000 apps)",
    description: `Outlook, Teams, OneDrive, Excel y miles de apps más. Eliges las acciones en Zapier y ${SITE.brand.name} las usa.`,
    group: "Todo en uno",
    url: "https://mcp.zapier.com/api/mcp/mcp",
    auth: "bearer",
    keyLabel: "Clave de tu servidor MCP de Zapier",
    keyUrl: "https://mcp.zapier.com"
  }
]

export function findConnector(id: string | null): CatalogConnector | undefined {
  if (!id) return undefined
  return CONNECTORS.find((connector) => connector.id === id)
}
