// Copiado de may-o/src/config/site.ts (scripts/sync-shared.mjs). No editar aquí.
/*
 * Los datos fijos de May-O: todo lo que no cambia con el uso de la app y
 * que, si hay que cambiarlo algún día, se cambia solo aquí.
 *
 * Se lee así: SITE.<categoría>.<dato> (p. ej. SITE.limits.chat.titleLength).
 *
 * 1. Identidad: brand, site, location, contact, social, businessHours, legal.
 * 2. La app: routes, ai, limits, voice.
 * 3. SEO: seo (metadatos, Open Graph, JSON-LD, manifest).
 *
 * Lo que NO va aquí: los textos de la interfaz (viven con su componente),
 * los catálogos de cada feature (PROVIDERS, LANGUAGES, EFFORTS), las
 * instrucciones del modelo (solo servidor) y el diseño (globals.css).
 */

function readSiteUrl(): string {
  const raw =
    process.env.EXPO_PUBLIC_SITE_URL?.trim() || "http://localhost:3000"
  const url = (/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).replace(
    /\/+$/,
    ""
  )
  if (!URL.canParse(url)) {
    throw new Error(
      `EXPO_PUBLIC_SITE_URL no es una URL válida: "${raw}". Usa p. ej. https://may-o.vercel.app`
    )
  }
  return url
}

const SITE_URL = readSiteUrl()

export const SITE = {
  /*
   * ---------------------------------------------------------------------------
   * 1. Identidad
   * ---------------------------------------------------------------------------
   */

  brand: {
    name: "May-O",
    legalName: "May-O",
    description:
      "May-O, tu asistente personal de IA al estilo de Jarvis: chatea o habla con él usando modelos gratuitos o tus propias claves.",
    slogan: "IA gratis para quien no puede pagarla.",
    /** Una línea que dice qué es (imagen al compartir). */
    tagline: "Tu asistente personal de IA, por texto y por voz.",
    /** Etiqueta de la etapa del proyecto (barra superior de la landing). */
    phase: "experimental",
    founded: 2026,
    founders: [{ name: "Angel DM", role: "Creador" }]
  },

  /** Dirección pública, idioma y moneda. */
  site: {
    url: SITE_URL,
    locale: "es-CO",
    lang: "es",
    timezone: "America/Bogota",
    currency: "COP",
    /** El código fuente (enlaces a la guía de plugins). */
    repository: "https://github.com/iangelmanuel/may-o",
    /** Los instaladores de la app de escritorio (la última versión). */
    desktopDownload:
      "https://github.com/iangelmanuel/may-o-desktop-releases/releases/latest"
  },

  location: {
    address: "No disponible.",
    city: "Barranquilla",
    state: "Atlántico",
    country: "Colombia",
    countryCode: "CO",
    postalCode: "080001",
    display: "Barranquilla, Colombia"
  },

  contact: {
    email: "iangelmanuel02@gmail.com",
    countryCode: "+57",
    phone: "317 611 5270",
    whatsapp: () =>
      `${SITE.contact.countryCode}${SITE.contact.phone.replace(/\s/g, "")}`
  },

  social: {
    instagram: "https://instagram.com/iangelmanuel",
    linkedin: "https://linkedin.com/company/iangelmanuel",
    x: "https://x.com/iangelmanuel",
    github: "https://github.com/iangelmanuel",
    tiktok: null as string | null,
    youtube: "https://youtube.com/@iangelmanuel"
  },

  /** Horario de atención (JSON-LD). `null` = cerrado. */
  businessHours: [
    { day: "Lunes", open: "09:00", close: "18:00" },
    { day: "Martes", open: "09:00", close: "18:00" },
    { day: "Miércoles", open: "09:00", close: "18:00" },
    { day: "Jueves", open: "09:00", close: "18:00" },
    { day: "Viernes", open: "09:00", close: "18:00" },
    { day: "Sábado", open: "10:00", close: "14:00" },
    { day: "Domingo", open: null, close: null }
  ],

  /**
   * Quién responde por los datos (Ley 1581 de 2012) y la versión vigente de
   * los documentos legales. Al cambiar un documento, cambia `version`: el
   * registro guarda la versión que aceptó cada persona.
   */
  legal: {
    owner: "Angel DM",
    ownerType: "persona natural",
    /** Cédula o NIT; vacío = "a solicitud por correo". */
    ownerId: "",
    /** Dirección física; vacía = "a solicitud por correo". */
    address: "",
    version: "2026-10-08",
    /** Desde qué edad se puede crear una cuenta. */
    minAge: 18
  },

  /*
   * ---------------------------------------------------------------------------
   * 2. La app
   * ---------------------------------------------------------------------------
   */

  /** Las páginas de la app (las usan enlaces, redirecciones y el proxy). */
  routes: {
    home: "/",
    chat: "/chat",
    signIn: "/signin",
    signUp: "/signup",
    battle: "/battle",
    /** Tu servidor (mayo serve): conversaciones con tu agente allá. */
    remote: "/remoto",
    projects: "/projects",
    /** Una conversación compartida por enlace (pública, solo lectura). */
    share: "/share",
    /** Extensiones: las propias, las de la comunidad y las conexiones MCP. */
    extensions: "/extensions",
    authCallback: "/auth/callback",
    /** Autorizar `mayo` (la terminal) con el código que muestra. */
    cli: "/cli",
    cliCallback: "/cli/callback",
    /** Las páginas legales (públicas). */
    legal: {
      privacy: "/privacidad",
      terms: "/terminos",
      cookies: "/cookies"
    },
    /*
     * Rutas de May-O Server (se llaman con `apiUrl(path)` de `@/libs/api`),
     * salvo `mcpOAuthCallback`, el único route handler que queda en esta web.
     */
    api: {
      chat: "/api/chat",
      battle: "/api/battle",
      speech: "/api/speech",
      /** El nombre de una conversación nueva, en streaming. */
      title: "/api/title",
      /** Route handler de esta web: adonde el servidor reenvía el OAuth de un conector MCP. */
      mcpOAuthCallback: "/api/mcp/oauth/callback"
    }
  },

  ai: {
    /** "openrouter/free": OpenRouter elige un modelo gratuito disponible. */
    defaultModelId: "openrouter:openrouter/free",
    /** Cada cuánto se redibuja una respuesta mientras llega (ms). */
    streamThrottleMs: 50
  },

  limits: {
    chat: {
      /** El título automático: el inicio del primer mensaje. */
      titleLength: 60,
      /** El nombre que se escribe al renombrar. */
      renameLength: 80,
      /** Lo que se escribe en el buscador. */
      searchLength: 100,
      /** Conversaciones por envío al importar (van en tandas) y largo de cada mensaje. */
      importBatch: 20,
      importMessageChars: 20_000
    },
    attachments: {
      maxFiles: 4,
      maxFileMb: 5
    },
    account: {
      passwordMinLength: 8,
      nameMaxLength: 80,
      /** El @usuario: letras, números o _ (sin contar la @). */
      usernameMinLength: 3,
      usernameMaxLength: 20
    },
    personalization: {
      nicknameMaxLength: 60,
      occupationMaxLength: 80,
      /** "Más sobre ti" e instrucciones personalizadas. */
      textMaxLength: 2000,
      /** Largo máximo de lo que la IA recuerda de la persona. */
      memoryChars: 2000
    },
    projects: {
      nameLength: 60,
      descriptionLength: 200,
      instructionsLength: 8000,
      filesPerProject: 20,
      fileSizeMb: 10,
      /** Largo máximo de la memoria del proyecto. */
      memoryChars: 3000
    },
    /** Las skills de un plugin (el manifiesto las valida). */
    skills: {
      nameLength: 40,
      descriptionLength: 200,
      instructionsLength: 8000,
      /** Archivos de apoyo por skill (references/, templates/, examples/). */
      maxFiles: 8,
      fileLength: 12_000
    },
    connections: {
      nameLength: 40
    },
    plugins: {
      /** Largo máximo del manifiesto (YAML o JSON). */
      manifestChars: 200_000,
      nameLength: 40,
      /** El slug de la dirección (/extensions/<slug>). */
      slugLength: 40,
      descriptionLength: 300,
      /** Cada servidor MCP del manifiesto y el nombre de su clave. */
      serverNameLength: 40,
      secretLabelLength: 60
    },
    battle: {
      /** Modelos que pueden pelear a la vez (tope de seguridad). */
      maxModels: 8,
      promptMaxLength: 8000,
      /** Las instrucciones avanzadas (el prompt de competencia). */
      instructionsMaxLength: 4000
    },
    /** Límites de gasto al mes, en dólares (Configuración → Uso). */
    spend: {
      /** Desde qué parte del límite avisa el chat (0.8 = 80%). */
      warnAt: 0.8,
      maxAmount: 100_000
    }
  },

  voice: {
    /** Idioma en el que hablas, si no eliges otro. */
    defaultLanguage: "es-CO",
    /** Silencio que da tu frase por terminada en la llamada. */
    pauseMs: 1800,
    /** Largo mínimo de cada trozo leído (después de la primera frase). */
    minChunkChars: 80,
    /** Dónde se guardan en el navegador la voz, el micrófono y el idioma. */
    storageKeys: {
      voice: "may-o:voice",
      mic: "may-o:mic",
      language: "may-o:voice-language"
    }
  },

  /*
   * ---------------------------------------------------------------------------
   * 3. SEO
   * ---------------------------------------------------------------------------
   */

  seo: {
    title: "May-O — Tu asistente personal de IA",
    titleTemplate: "%s | May-O",
    description:
      "May-O, tu asistente personal de IA al estilo de Jarvis: chatea o habla con él usando modelos gratuitos o tus propias claves.",
    keywords: [
      "asistente de IA",
      "asistente personal",
      "chat con IA",
      "IA gratis",
      "modelos de IA gratuitos",
      "asistente de voz",
      "OpenRouter",
      "OpenAI",
      "Anthropic",
      "Gemini",
      "Colombia"
    ],

    author: "Angel DM",
    creator: "Angel DM",
    publisher: "May-O",

    contactRegion: "LATAM",
    languages: ["Spanish", "English"],
    locales: [{ hreflang: "es-CO", default: true }] as const,
    geo: { region: "ATL", latitude: 10.96854, longitude: -74.78132 },

    image: "/opengraph-image",
    imageAlt: "May-O, tu asistente personal de IA",
    imageWidth: 1200,
    imageHeight: 630,
    logo: "/icon",

    ogType: "website" as "website" | "article",
    twitterAuthor: "@iangelmanuel" as string | null,
    twitterHandle: "@iangelmanuel" as string | null,
    twitterCard: "summary_large_image" as
      "summary" | "summary_large_image" | "app" | "player",
    noindex: false,

    category: "technology",
    classification: "Software",
    priceRange: "$$",

    themeColor: { light: "#ffffff", dark: "#0b0b0b" },
    manifestCategories: ["productivity", "utilities"],

    areaServed: [
      { type: "Country", name: "Colombia" },
      { type: "Place", name: "Latin America" }
    ]
  }
} as const
