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

  /** Lo propio del servidor: rutas, límites de peticiones y tamaños. */
  server: {
    version: "0.1.0",
    /** Todas las rutas cuelgan de aquí: los clientes solo cambian la URL base. */
    apiPrefix: "/api",
    /** Cuerpo JSON máximo (los adjuntos llegan como data: en el mensaje). */
    jsonLimit: "25mb",
    rateLimit: {
      windowMs: 60_000,
      /** Peticiones por minuto en todo el API (por usuario, o por IP sin sesión). */
      general: 120,
      /** Peticiones por minuto a las rutas que llaman a un modelo. */
      ai: 30
    },
    /** Hasta cuánto puede durar una respuesta en streaming antes de cortarla. */
    streamTimeoutMs: 120_000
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
    readUrlChars: 20_000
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
      answerVersions: 5
    },
    personalization: {
      memoryChars: 2000
    },
    projects: {
      filesPerProject: 20,
      fileSizeMb: 10,
      maxTextChars: 400_000,
      memoryChars: 3000,
      retrievedChunks: 6
    },
    battle: {
      promptMaxLength: 8000,
      instructionsMaxLength: 4000
    },
    spend: {
      /** Desde qué parte del límite (0 a 1) se avisa bajo la respuesta. */
      warnAt: 0.8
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
