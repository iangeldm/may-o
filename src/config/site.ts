/*
 * Los datos fijos de May-O: todo lo que no cambia con el uso de la app y
 * que, si hay que cambiarlo algún día, se cambia solo aquí.
 *
 * Se lee así: SITE.<categoría>.<dato> (p. ej. SITE.limits.chat.titleLength).
 *
 * 1. Identidad: brand, site, location, contact, social, businessHours, legal.
 * 2. La app: desktop, routes, ai, limits, voice, assistant.
 * 3. SEO: seo (metadatos, Open Graph, JSON-LD, manifest).
 *
 * Lo que NO va aquí: los textos de la interfaz (viven con su componente),
 * los catálogos de cada feature (PROVIDERS, LANGUAGES, EFFORTS), las
 * instrucciones del modelo (solo servidor) y el diseño (globals.css).
 */

function readSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000"
  const url = (/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).replace(
    /\/+$/,
    ""
  )
  if (!URL.canParse(url)) {
    throw new Error(
      `NEXT_PUBLIC_SITE_URL no es una URL válida: "${raw}". Usa p. ej. https://may-o.vercel.app`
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
    repository: "https://github.com/iangelmanuel/may-o"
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

  /**
   * La app de escritorio (Electron). Google no deja iniciar sesión dentro de
   * una ventana de la app: May-O Server (`/api/auth/google`) lo abre en el
   * navegador y vuelve por `mayo://` (electron/main.ts la pasa a
   * `/auth/callback` en la ventana).
   */
  desktop: {
    authReturn: "mayo://auth/callback",
    /** La vuelta del inicio de sesión de un conector (electron/main.ts la pasa a `/api/mcp/oauth/callback`). */
    connectorReturn: "mayo://mcp-oauth"
  },

  /** Las páginas de la app (las usan enlaces, redirecciones y el proxy). */
  routes: {
    home: "/",
    chat: "/chat",
    signIn: "/signin",
    signUp: "/signup",
    battle: "/battle",
    projects: "/projects",
    /** Una conversación compartida por enlace (pública, solo lectura). */
    share: "/share",
    /** Extensiones: las propias, las de la comunidad y las conexiones MCP. */
    extensions: "/extensions",
    /** El invocador rápido del escritorio (su propia ventana; electron/main.ts la abre). */
    quick: "/quick",
    /** El asistente de voz (ventana escondida) y su HUD flotante (escritorio). */
    assistant: "/assistant",
    hud: "/hud",
    /** Pulso: las métricas del asistente de voz (escritorio). */
    pulse: "/pulse",
    /** Lo que hizo el agente (línea de tiempo, deshacer) y sus trabajos programados. */
    activity: "/actividad",
    /** Work: el agente del PC, con sus proyectos (carpetas) guardados solo en el equipo. */
    work: "/work",
    /** Las páginas legales (públicas). */
    legal: {
      privacy: "/privacidad",
      terms: "/terminos",
      cookies: "/cookies"
    },
    /**
     * Rutas de streaming. `chat`, `battle`, `speech` y `title` (el de Chat) son
     * de May-O Server (`apiUrl`); `work`, `title` de Work y `mcpOAuthCallback`
     * son route handlers del Next local.
     */
    api: {
      chat: "/api/chat",
      /** Las conversaciones de Work y de la voz (se guardan en el equipo). */
      work: "/api/work",
      /** Mensajes para el agente mientras trabaja (Work y voz). */
      workSteer: "/api/work/steer",
      /** Trabajos programados: los corre el proceso de Electron cada minuto. */
      workJobs: "/api/work/jobs",
      battle: "/api/battle",
      speech: "/api/speech",
      /** El nombre de una conversación nueva, en streaming. */
      title: "/api/title",
      /** Adonde vuelve el inicio de sesión (OAuth) de un conector MCP. */
      mcpOAuthCallback: "/api/mcp/oauth/callback"
    }
  },

  ai: {
    /** "openrouter/free": OpenRouter elige un modelo gratuito disponible. */
    defaultModelId: "openrouter:openrouter/free",
    /** Tokens para pensar según el esfuerzo (Anthropic y Google). */
    thinkingBudget: { low: 2048, medium: 8192, high: 16_384 },
    /** Cada cuánto se redibuja una respuesta mientras llega (ms). */
    streamThrottleMs: 50,
    /** Herramientas máximas por respuesta (OpenAI no acepta más de 128). */
    maxTools: 128,
    /** Si un servidor MCP no responde en este tiempo, se omite. */
    mcpTimeoutMs: 10_000,
    /** Lo que puede tardar una herramienta MCP (generar un diseño tarda más que conectarse). */
    mcpToolTimeoutMs: 30_000,
    /** Texto máximo que devuelve la herramienta "leer página". */
    readUrlChars: 20_000,
    /** El agente del PC (src/features/work). */
    work: {
      /** Lo que puede tardar un comando (la IA puede pedir hasta `shellMaxMs`). */
      shellTimeoutMs: 120_000,
      shellMaxMs: 600_000,
      /** Salida máxima de un comando que ve el modelo (el resto se recorta). */
      maxOutputChars: 30_000,
      /** Archivos más pesados no se leen enteros. */
      maxReadBytes: 2_000_000,
      maxReadLines: 2000,
      maxListEntries: 400,
      maxSearchResults: 100,
      /** Tiempo máximo buscando archivos o texto. */
      searchBudgetMs: 8000,
      /** Procesos en segundo plano (servidores) a la vez. */
      maxBackground: 6,
      /*
       * Deshacer: antes de cambiar algo se guarda una copia. Lo más pesado no
       * se copia (ese cambio no se puede deshacer, y se avisa).
       */
      checkpointMaxBytes: 200_000_000,
      checkpointMaxFiles: 5000,
      /** Turnos que se pueden deshacer por conversación (los más viejos se borran). */
      checkpointTurns: 20,
      /** Proyectos y conversaciones de Work (son locales, pero con tope). */
      maxProjects: 200,
      maxThreads: 2000,
      projectNameLength: 80
    },
    /** El motor del agente (src/agent): topes y tiempos en un solo lugar. */
    agent: {
      /** Pasos por turno según quién lo usa (las guardas cortan antes un bucle o un ciclo). */
      maxSteps: { work: 200, voice: 15, task: 60, job: 80 },
      /** Lo que la persona puede elegir en Configuración → Agente (pasos por turno de Work). */
      maxStepsRange: { min: 10, max: 1000 },
      /** Una salida más grande se guarda en disco y el modelo ve una vista. */
      truncate: { maxLines: 2000, maxBytes: 50_000, turnChars: 200_000 },
      compaction: {
        /** Ventanas hasta este tamaño compactan al `smallRatio`; las más grandes al `largeRatio`. */
        smallWindow: 64_000,
        smallRatio: 0.75,
        largeRatio: 0.5,
        /** Lo reservado para la respuesta al calcular el contexto usable. */
        outputReserve: 20_000,
        /** Las salidas de herramientas de los últimos N tokens no se podan. */
        keepToolTokens: 40_000,
        /** Ventana supuesta si no conocemos la del modelo. */
        defaultWindow: 128_000
      },
      /** MEMORY.md y USER.md (caracteres). */
      memory: { memoryChars: 2200, userChars: 1400 },
      /** Cada cuántos turnos se repasa la conversación para aprender. */
      reviewEvery: 10,
      guards: {
        /** Llamadas idénticas seguidas antes de preguntar. */
        doomRepeats: 3,
        /** Ciclos A-B-A-B de hasta este período. */
        cyclePeriod: 4,
        /** Un resultado igual al anterior desde este tamaño se resume. */
        repeatedResultChars: 512,
        /** Rechazos de permisos en un turno antes de detenerse. */
        denialLimit: 3,
        /** Al llegar a esta fracción de los pasos se avisa al modelo. */
        budgetWarnRatio: 0.8
      },
      retry: { attempts: 5, initialMs: 2000, maxMs: 30_000 },
      /** AGENTS.md / CLAUDE.md: tope de lo que entra al prompt. */
      instructionsChars: 20_000,
      /** Subagentes a la vez. */
      parallelTasks: 3,
      /** Más herramientas de conectores que esto: se buscan con tool_search. */
      bridgeConnectorsAbove: 40,
      /** Trabajos programados: tope de inactividad y de duración. */
      jobs: { idleMs: 600_000, tickMs: 60_000 },
      /** Skills creadas por el agente sin usar en estos días se archivan. */
      curatorDays: 30,
      /** Skills locales (docs/skills.md). */
      skills: {
        /** Archivos de apoyo por skill (references/, templates/, examples/). */
        maxFiles: 12,
        /** Tope de cada archivo que lee read_skill_file. */
        fileChars: 16_000,
        /** Tope del índice de skills en el prompt. */
        indexChars: 3000,
        descriptionChars: 200,
        bodyChars: 20_000
      }
    }
  },

  limits: {
    chat: {
      /** El título automático: el inicio del primer mensaje. */
      titleLength: 60,
      /** El nombre que se escribe al renombrar. */
      renameLength: 80,
      /** Respuestas anteriores que se guardan al regenerar. */
      answerVersions: 5,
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
    /*
     * En el escritorio el detector de voz es local y más fino: pausas más
     * cortas (y respuestas más rápidas).
     */
    localPauseMs: 900,
    /** Pausa que manda a transcribir lo dictado hasta ahí (escritorio). */
    dictationPauseMs: 700,
    /** Largo mínimo de cada trozo leído (después de la primera frase). */
    minChunkChars: 80,
    /** Dónde se guardan en el navegador la voz, el micrófono y el idioma. */
    storageKeys: {
      voice: "may-o:voice",
      mic: "may-o:mic",
      language: "may-o:voice-language",
      /** Cómo se limpia el micrófono ("on" / "off"; ver `micConstraints`). */
      echo: "may-o:mic-echo",
      noise: "may-o:mic-noise",
      gain: "may-o:mic-gain"
    }
  },

  /** El asistente de voz del escritorio (src/features/assistant). */
  assistant: {
    /** Cómo se le llama (libs/wake-phrase.ts reconoce «Mayo» al principio). */
    wakePhrase: "Hey Mayo",
    /** Pausa que cierra una frase mientras espera su nombre (más corta: despierta antes). */
    wakePauseMs: 500,
    /** Frases más largas no se revisan buscando el nombre (ahorra cálculo). */
    wakeMaxPhraseMs: 10_000,
    /** Para buscar «Mayo» solo se transcribe el principio de la frase. */
    wakeHeadMs: 2500,
    /** Una frase que espera turno más que esto ya no despierta (ruido acumulado). */
    staleCandidateMs: 5000,
    /** Tope de una frase hablada. */
    maxPhraseMs: 20_000,
    /** Sin hablarle en este tiempo, lo anterior deja de ser contexto (sigue en «Mayo · voz»). */
    sessionIdleMs: 10 * 60_000,
    /** Mensajes de «Mayo · voz» que ve el modelo como contexto. */
    historyMessages: 20,
    /** Tope de lo que se le lee al HUD de la respuesta (caracteres). */
    hudAnswerChars: 280,
    /** Pausa que cierra lo que pides (más larga que la del nombre: piensas mientras hablas). */
    commandPauseMs: 1100,
    /** Si lo que dijiste queda colgado («abre la carpeta de…»), espera esto a que sigas. */
    continuationMs: 1500,
    /** Lo que se lee en voz alta de una respuesta; el resto queda en pantalla. */
    spokenMaxChars: 450,
    /** Lo que dice antes o entre acciones solo se lee si es así de corto. */
    spokenStepChars: 160,
    /** Trabajando sin decir nada este tiempo: avisa una vez «Dame un momento». */
    fillerAfterMs: 4000,
    /** Pulso: los días que mira hacia atrás. */
    pulseDays: 30,
    /*
     * Pulso → "Tiempo devuelto": lo que tardarías sin el asistente, en segundos,
     * por cada cosa que hizo (estimación conservadora: buscar, hacer clic, escribir).
     */
    savingsSeconds: {
      /** Una pregunta respondida en voz (abrir, escribir, leer). */
      answer: 30,
      /** Una herramienta de un conector (correo, calendario…). */
      connector: 60,
      read_url: 90,
      pc_open_app: 8,
      pc_find_apps: 10,
      pc_open_url: 10,
      pc_open_path: 12,
      pc_search_files: 45,
      pc_media: 4,
      pc_set_volume: 6,
      pc_system_info: 20,
      pc_clipboard_read: 5,
      pc_clipboard_write: 5,
      pc_screenshot: 8,
      pc_timer: 10,
      pc_reminder: 25,
      pc_list_reminders: 10,
      pc_lock: 3,
      pc_windows: 5,
      pc_focus_window: 4,
      pc_close_window: 4,
      pc_type_text: 20,
      pc_press_keys: 3,
      pc_open_settings: 12,
      pc_brightness: 6,
      pc_notify: 5,
      browser_navigate: 15,
      browser_click: 5,
      browser_type: 15
    } as Record<string, number>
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
