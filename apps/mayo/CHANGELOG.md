# Changelog

Los cambios de `mayo` en Rust (`apps/mayo`). El formato se basa en
[Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto
sigue [Versionado Semántico](https://semver.org/lang/es/).

## [Unreleased]

### Added

- **Herramientas (`mayo-tools`):** el trait `Tool` (`plan` dice qué va a hacer, `run` lo hace), entrada tipada con `TypedTool`, `Registry` y once herramientas nativas. Archivos: `fs_read`, `fs_write`, `fs_edit`, `fs_list`, `fs_find`, `fs_grep`, `fs_info`. Consola: `sh_run` (PowerShell o `cmd` en Windows, bash en Linux y macOS; salida en vivo, tiempo límite, cancelación que mata el árbol de procesos), `sh_start`, `sh_output`, `sh_kill`.
- **Ciclo de ejecución del agente:** el modelo pide herramientas, `mayo` las ejecuta y le devuelve los resultados hasta terminar. Varias llamadas por paso, errores que vuelven al modelo, tope de pasos (`max_steps`), corte de llamadas repetidas y cancelación inmediata. Todo se guarda y se reabre con la conversación.
- **Permisos en vivo:** cada llamada pasa por `mayo-permissions`. La TUI muestra herramienta, acción, clase y riesgo y deja aprobar una vez, aprobar para la sesión o negar; `-p` niega lo que preguntaría. Modo `manual` o `auto` (`--mode`, `/mode`, `mode` en `config.toml`) y reglas `[[permissions]]` de la persona.
- **TUI:** las acciones del agente con su estado, resultado, duración y salida en vivo; el paso del turno y el modo en la barra de estado.
- **Google:** firma de pensamiento (`thoughtSignature`) de las llamadas a herramientas, de ida y de vuelta.
- **Workspace de Cargo** con nueve crates: `mayo-protocol`, `mayo-core`, `mayo-permissions`, `mayo-tools`, `mayo-providers`, `mayo-store`, `mayo-agent`, `mayo-tui` y el binario `mayo`.
- **Proveedores propios, sin SDK:** un trait `Provider`, un parser SSE incremental y adaptadores para Anthropic, Google y cualquier API compatible con OpenAI (OpenAI, OpenRouter, Groq, DeepSeek, Mistral, xAI, Ollama, LM Studio, llama.cpp, vLLM).
- **Motor:** un actor por sesión con streaming, reintentos de fallos pasajeros (respeta `retry-after`), cancelación que conserva lo ya escrito y cola de mensajes.
- **TUI** en ratatui: conversación en streaming, razonamiento, barra de estado, compositor multilínea con historial y autocompletado de `/`, lista de conversaciones, panel lateral con archivos y contexto, temas `mayo` y `claro`.
- **`mayo -p`** (texto o `--json`, lee stdin), **`mayo doctor`**, **`mayo providers`**, **`mayo models`** y **`mayo sessions`**.
- **Configuración en capas** (`config.toml` de la persona y del proyecto, entorno, argumentos) y claves en el llavero del sistema.
- **Permisos (`mayo-permissions`):** riesgo de comandos de PowerShell y bash, clasificación de rutas (sistema, secretos, enlaces, jaula), lista de lo que nunca se hace, reglas por patrón y la decisión final. Portado del motor de TypeScript con sus tablas de casos.
- **Conversaciones en SQLite** con migraciones numeradas, en `<datos>/mayo/v2`.
