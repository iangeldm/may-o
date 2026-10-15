import { MAX_STEPS_RANGE } from "./protocol"

/*
 * Los topes y tiempos del motor, en un solo lugar. Antes vivían en
 * `SITE.ai.agent` y `SITE.ai.work` del escritorio; las caras ya no los leen
 * (lo que una cara necesita mostrar viene de @may-o/agent/protocol).
 */
export const AGENT_CONFIG = {
  /** Pasos por turno según quién lo usa (las guardas cortan antes un bucle o un ciclo). */
  maxSteps: { work: 200, voice: 15, task: 60, job: 80 },
  /** Lo que la persona puede elegir en Configuración → Agente (pasos por turno de Work). */
  maxStepsRange: MAX_STEPS_RANGE,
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
  /** Traer sesiones de otros agentes (import/). */
  import: {
    /** Mensajes por conversación importada (de las largas, los últimos). */
    maxMessages: 400
  },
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
  /** Skills locales (docs/skills.md del escritorio). */
  skills: {
    /** Archivos de apoyo por skill (references/, templates/, examples/). */
    maxFiles: 12,
    /** Tope de cada archivo que lee read_skill_file. */
    fileChars: 16_000,
    /** Tope del índice de skills en el prompt. */
    indexChars: 3000,
    descriptionChars: 200,
    bodyChars: 20_000,
    /** Skills Hub: lo que se baja de GitHub o de una URL (skills/hub). */
    hub: {
      maxFiles: 40,
      /** Tope por archivo (los más grandes no se bajan). */
      fileBytes: 100_000,
      totalBytes: 1_000_000,
      /** Lo que espera cada petición. */
      timeoutMs: 20_000
    }
  },
  /** Las herramientas de archivos, comandos y deshacer. */
  tools: {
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
    checkpointTurns: 20
  }
} as const
