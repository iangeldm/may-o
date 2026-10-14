# Changelog

Formato de [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/);
versiones con [SemVer](https://semver.org/lang/es/).

## [Unreleased]

### Agregado

- **`@may-o/agent`:** el motor que vivía en `may-o-desktop/src/agent`, sin
  cambios de comportamiento. Los topes que estaban en `SITE.ai.agent` y
  `SITE.ai.work` del escritorio ahora son `AGENT_CONFIG`. Subrutas
  `@may-o/agent/commands` (el clasificador de comandos, sin Node) y
  `@may-o/agent/testing` (el modelo guionado).
- **`@may-o/agent/protocol`:** `AgentEvent`, `toDataPart`, el esquema de `clarify`,
  `UndoPreview`, `MAX_STEPS_RANGE`, `lintSkill` y, en `protocol/wire`, el formato del
  stream entre el escritorio y May-O Server.
- Evals: las grabaciones van en `src/evals/recordings/`; para
  grabar, `MAYO_API_URL` (si falta, producción).
- `architecture.test.ts`, ESLint y CI (Ubuntu y Windows, evals en Windows).
- **`src/platform/`:** un adaptador por sistema (Windows, macOS, Linux) para la
  consola, la Papelera, los procesos y las rutas; el resto del motor ya no mira
  `process.platform` (lo revisa `architecture.test.ts`). Exporta
  `detectPlatform`, `currentPlatform` y `platformFor`.
- Linux sin `gio` (servidor, Docker): la Papelera de freedesktop.org se escribe
  a mano. Las carpetas con nombre salen de `xdg-user-dirs` («Escritorio»,
  «Descargas» en un Linux en español). `sys_info` dice la distribución.
- **`AgentHost.jail`** (servidor con varias personas): fuera de esa carpeta
  toda ruta queda bloqueada, también por enlaces, salvo el spill del agente;
  sin Escritorio ni Documentos y con `~` = la carpeta. Prompt de superficie
  `server`.
- macOS: `/usr/bin/trash` (macOS 15+) antes que el Finder, «videos» es
  `~/Movies` y `sys_info` dice la versión.
