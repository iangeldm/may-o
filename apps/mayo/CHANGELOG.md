# Changelog

Los cambios de `mayo` en Rust (`apps/mayo`). El formato se basa en
[Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto
sigue [Versionado Semántico](https://semver.org/lang/es/).

## [Unreleased]

### Added

- **Workspace de Cargo** con ocho crates: `mayo-protocol`, `mayo-core`, `mayo-permissions`, `mayo-providers`, `mayo-store`, `mayo-agent`, `mayo-tui` y el binario `mayo`.
- **Proveedores propios, sin SDK:** un trait `Provider`, un parser SSE incremental y adaptadores para Anthropic, Google y cualquier API compatible con OpenAI (OpenAI, OpenRouter, Groq, DeepSeek, Mistral, xAI, Ollama, LM Studio, llama.cpp, vLLM).
- **Motor:** un actor por sesión con streaming, reintentos de fallos pasajeros (respeta `retry-after`), cancelación que conserva lo ya escrito y cola de mensajes.
- **TUI** en ratatui: conversación en streaming, razonamiento, barra de estado, compositor multilínea con historial y autocompletado de `/`, lista de conversaciones, panel lateral con archivos y contexto, temas `mayo` y `claro`.
- **`mayo -p`** (texto o `--json`, lee stdin), **`mayo doctor`**, **`mayo providers`**, **`mayo models`** y **`mayo sessions`**.
- **Configuración en capas** (`config.toml` de la persona y del proyecto, entorno, argumentos) y claves en el llavero del sistema.
- **Permisos (`mayo-permissions`):** riesgo de comandos de PowerShell y bash, clasificación de rutas (sistema, secretos, enlaces, jaula), lista de lo que nunca se hace, reglas por patrón y la decisión final. Portado del motor de TypeScript con sus tablas de casos; aún no conectado al motor.
- **Conversaciones en SQLite** con migraciones numeradas, en `<datos>/mayo/v2`.
