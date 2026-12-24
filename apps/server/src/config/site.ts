import { ENV } from "./env"

/*
 * Los datos fijos del servidor: todo lo que, si hay que cambiarlo algún día,
 * se cambia solo aquí. Se lee así: SITE.<categoría>.<dato>.
 *
 * `brand`, `site`, `ai`, `storage`, `limits` y `voice` son una copia de
 * may-o-desktop/src/config/site.ts (solo lo que usa el servidor): si allá
 * cambia un número, cámbialo también aquí. `server` es propio.
 */

export const SITE = {
  brand: {
    name: "May-O"
  },

  site: {
    locale: "es-CO",
    timezone: "America/Bogota"
  },

  /** La versión vigente de los documentos legales (la que acepta quien entra). */
  legal: {
    version: "2026-12-24"
  },

  /** Lo propio del servidor: rutas, límites de peticiones y tamaños. */
  server: {
    version: "0.4.0",
    /** Todas las rutas cuelgan de aquí: los clientes solo cambian la URL base. */
    apiPrefix: "/api",
    /** Cuerpo JSON máximo (los adjuntos llegan como data: en el mensaje). */
    jsonLimit: "25mb",
    rateLimit: {
      windowMs: 60_000,
      /** Peticiones por minuto en todo el API (por usuario, o por IP sin sesión). */
      general: 120,
      /** Peticiones por minuto a las rutas que llaman a un modelo. */
      ai: 30,
      /** Peticiones por minuto al Skills Hub (cada una pide varias cosas a GitHub). */
      hub: 10
    },
    /**
     * Skills Hub: skills de GitHub o de una URL guardadas en la cuenta. Más
     * holgado que una skill del editor (las de afuera suelen ser largas).
     */
    skillsHub: {
      /** Caracteres del cuerpo de SKILL.md. */
      instructionsLength: 50_000,
      descriptionLength: 1024,
      maxFiles: 20,
      /** Tope por archivo de apoyo (los más grandes no se bajan). */
      fileBytes: 50_000,
      totalBytes: 300_000,
      /** Lo que espera cada petición a GitHub. */
      timeoutMs: 15_000
    },
    /** Hasta cuánto puede durar una respuesta en streaming antes de cortarla. */
    streamTimeoutMs: 120_000,
    /** Adonde vuelve el inicio de sesión (OAuth) de un conector MCP. */
    mcpOAuthCallback: "/api/mcp/oauth/callback",
    /** Adonde vuelve Google al iniciar sesión (registrar en Supabase → Auth → URLs). */
    authCallback: "/api/auth/callback",
    /** Cookie que guarda el verificador PKCE mientras la persona está en Google. */
    oauthCookie: "mayo_oauth",
    oauthCookieSeconds: 600
  },

  ai: {
    defaultModelId: "openrouter:openrouter/free",
    modelsTimeoutMs: 8000,
    /** Cuánto se guarda la lista pública de OpenRouter (1 hora). */
    modelsCacheSeconds: 60 * 60,
    thinkingBudget: { low: 2048, medium: 8192, high: 16_384 },
    memoryEveryTurns: 4,
    embeddingDimensions: 768,
    maxToolSteps: 6,
    maxTools: 128,
    mcpTimeoutMs: 10_000,
    mcpToolTimeoutMs: 30_000,
    readUrlChars: 20_000,
    /** Lo máximo que se baja de una página antes de recortarla (2 MB). */
    readUrlMaxBytes: 2 * 1024 * 1024
  },

  storage: {
    bucket: "attachments",
    prefix: "storage:",
    signedUrlSeconds: 60 * 60,
    projectFilesBucket: "project-files"
  },

  limits: {
    chat: {
      titleLength: 60,
      renameLength: 80,
      sidebarChats: 100,
      searchLength: 100,
      searchResults: 20,
      answerVersions: 5,
      importBatch: 20,
      importMessageChars: 20_000
    },
    account: {
      passwordMinLength: 8,
      nameMaxLength: 80,
      usernameMinLength: 3,
      usernameMaxLength: 20
    },
    personalization: {
      nicknameMaxLength: 60,
      occupationMaxLength: 80,
      textMaxLength: 2000,
      memoryChars: 2000
    },
    sentFiles: 200,
    projects: {
      nameLength: 60,
      descriptionLength: 200,
      instructionsLength: 8000,
      filesPerProject: 20,
      fileSizeMb: 10,
      maxTextChars: 400_000,
      memoryChars: 3000,
      retrievedChunks: 6
    },
    skills: {
      nameLength: 40,
      descriptionLength: 200,
      instructionsLength: 8000,
      /** Archivos de apoyo por skill (references/, templates/, examples/). */
      maxFiles: 8,
      fileLength: 12_000
    },
    connections: {
      perUser: 10,
      nameLength: 40
    },
    plugins: {
      manifestChars: 200_000,
      nameLength: 40,
      slugLength: 40,
      descriptionLength: 300,
      serverNameLength: 40,
      secretLabelLength: 60,
      reviewNoteLength: 500
    },
    models: {
      hiddenMax: 2000
    },
    battle: {
      promptMaxLength: 8000,
      instructionsMaxLength: 4000
    },
    spend: {
      /** Desde qué parte del límite (0 a 1) se avisa bajo la respuesta. */
      warnAt: 0.8,
      maxAmount: 100_000
    },
    /** La copia de una conversación de Work compartida por enlace. */
    workShare: {
      titleLength: 200,
      messages: 1000,
      partsPerMessage: 400,
      partChars: 200_000,
      labelLength: 300,
      /** La copia entera, en caracteres de JSON (Vercel corta en 4,5 MB). */
      totalChars: 4_000_000
    }
  },

  voice: {
    maxSpeechChars: 4000
  }
} as const

/**
 * Los proveedores locales hacen que el servidor llame a `localhost`: solo
 * cuando corre en el equipo de la persona.
 */
export const LOCAL_MODELS_ENABLED = ENV.ENABLE_LOCAL_MODELS
