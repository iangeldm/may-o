# `mayo` en Rust: auditoría, arquitectura y hoja de ruta

Estado al 2026-11-10. Lo marcado **hecho** tiene tests y se ejecutó de verdad;
lo demás es diseño.

## 1. De dónde partimos

`mayo` era TypeScript: `apps/cli` (~19.000 líneas) conduce a `packages/agent`
(~16.600 líneas), el motor que también usa el escritorio (Electron).

| Área TypeScript | Líneas | Qué se hace |
| --- | --- | --- |
| `packages/agent/src/session` (loop, guards, retry, repair, compaction, cache, fallback, subagent, store) | 2.160 | **Reconstruir.** El bucle vive dentro de `streamText`/`prepareStep` del AI SDK; aquí es una máquina de estados propia. Se conservan las ideas: guardas (doom loop, ciclos A-B-A-B, 3 rechazos), poda + resumen, encaminar (steer), prefijo de prompt estable para el caché |
| `permissions/` (gate, command-policy, command-split, path-policy, hardline, rules, redact, smart-review) | 1.670 | **Conservar el diseño** y portar sus tests (son tablas de casos). Se añaden clases explícitas: lectura, escritura, ejecución, red, sistema, destructivo |
| `tools/` (`fs_*`, `apply_patch`, replacers, `sh_*`, `sys_*`, github, todo/clarify/plan_exit, task, memory, jobs, media, truncate/spill, external/taint) | 4.930 | **Reconstruir** sobre un trait `Tool` tipado. Se conservan los contratos: leer antes de editar, edición tolerante, spill a disco, marca de contenido externo |
| `prompt/text/*.md`, `profiles/` | — | **Conservar** los `.md` (se incrustan con `include_str!`) |
| `platform/` | 690 | **Reconstruir** con `cfg(target_os)` |
| `lsp/`, `skills/` (+hub), `custom/`, `jobs/`, `memory/`, `import/`, `insights/` | ~5.000 | Portar (fase 8) |
| `apps/cli/src/tui` (Ink/React) | 5.740 | **Eliminar y reconstruir** en ratatui; se conservan los papeles de color de `theme.ts`, los comandos y los atajos |
| `apps/cli/src/{models,providers,catalog,connections,account,secrets}` | ~1.500 | **Reconstruir** como capa de proveedores propia (eran SDK de terceros) |
| `server/`, `gateway/`, `acp/` | 7.300 | Portar al final (fase 10) |
| Escritorio: `pc_*`, `browser_*` | — | Pasan a ser herramientas nativas del motor |

Limitaciones que el rediseño ataca: necesita Node ≥ 22; el bucle depende de un
SDK; la TUI no tiene explorador de archivos ni panel de tareas; `pc_*` y
`browser_*` solo existen en el escritorio; los permisos no distinguen red ni
sistema.

Decisiones de la persona dueña: el motor Rust reemplazará también al del
escritorio; `serve`, `gateway` y `acp` se portan; el código vive junto al
actual hasta la paridad; se empieza con datos limpios (`<datos>/mayo/v2`).

## 2. Arquitectura

```
                    ┌──────────────── mayo (binario) ────────────────┐
                    │  clap · Context (config + secretos + base)     │
                    └───────┬────────────────────────────┬───────────┘
            Command ▼   ▲ AgentEvent                     │ arma
   mayo-tui ──────────────────► mayo-agent ──► mayo-providers ──► API del modelo
   (ratatui)   mayo-protocol    (actor por        (trait + SSE)
   -p / serve                    sesión)    ──► mayo-store (SQLite)
                                            ──► mayo-tools ──► mayo-permissions   (fases 5-6)
                                            ──► mayo-computer                     (fase 7)
            mayo-core: carpetas, configuración, secretos, registro
```

| Crate | Responsabilidad | Estado |
| --- | --- | --- |
| `mayo-protocol` | `Message`/`Part`, `ModelEvent`, `AgentEvent`, `Command`. Solo serde | hecho |
| `mayo-core` | `Home`, `config.toml` en capas, secretos (llavero; el entorno gana), registro redactado | hecho |
| `mayo-providers` | `Provider` + parser SSE propio + adaptadores Anthropic, OpenAI-compatible, Google; catálogo y `resolve` | hecho (ver §4) |
| `mayo-store` | SQLite: conversaciones y mensajes, migraciones numeradas | hecho (faltan tablas de fases 5–8) |
| `mayo-agent` | Un actor por sesión: turno, streaming, reintentos, cancelación, cola de mensajes | base hecha; herramientas en fase 5 |
| `mayo-tui` | Estado puro + vista + bucle de eventos | esqueleto hecho; ver §5 |
| `mayo` | Binario: TUI, `-p`, `doctor`, `providers`, `models`, `sessions` | hecho |
| `mayo-permissions` | Riesgo de comandos (PowerShell y bash), rutas (bloqueadas, sensibles, enlaces, jaula), hardline, reglas por patrón y la decisión final | hecho (portado con sus tablas de casos); falta conectarlo al motor |
| `mayo-tools` | Trait `Tool`, registro, familias fs/shell/code/git/web/system/plan/mcp/automation | fase 6 |
| `mayo-computer` | Pantalla, ratón, teclado, ventanas; navegador por CDP | fase 7 |
| `mayo-server` | `serve`, `gateway`, `acp`, `engine --stdio` | fases 10–11 |

### Fronteras

- `mayo-protocol` no depende de ningún crate nuestro.
- `mayo-tui` depende solo de `mayo-protocol` y `mayo-core`. Habla con el motor
  por dos canales: `Command` hacia dentro, `AgentEvent` hacia fuera. Nunca lee
  la base ni llama a un proveedor.
- `mayo-permissions` no depende de ningún crate nuestro: texto y rutas entran, una decisión sale.
- `mayo-agent` no conoce ninguna cara. Recibe un `ModelResolver` (la cara
  decide de dónde salen las claves).
- Solo el binario lo arma todo.

### El ciclo del agente

Objetivo: `Entrada → Contexto → Razonar → Planificar → Elegir herramienta →
Permiso → Ejecutar → Observar → Evaluar → Iterar | Preguntar | Terminar`.

Hoy (`crates/mayo-agent/src/engine.rs`): `Entrada → Contexto (prompt de
sistema + historia) → Razonar (stream) → Evaluar (reintentar / truncado /
fallo) → Terminar`. Cada paso emite `AgentEvent::State`.

- **Un actor por sesión.** Una tarea de tokio dueña de su estado; las órdenes
  llegan por un canal acotado y se atienden también en pleno turno
  (`tokio::select!` entre el stream del modelo y las órdenes).
- **Cancelación.** `Cancel` corta el stream (soltarlo cierra la conexión) y lo
  ya escrito se guarda: la persona lo vio.
- **Reintentos.** Solo fallos pasajeros (red, 408/409/425/429/5xx,
  `overloaded`) y solo si aún no se mostró nada. Espera exponencial con tope,
  respetando `retry-after`. Nunca ante 4xx definitivos.
- **Mensajes durante un turno.** Se encolan y corren al terminar (encaminar el
  turno en curso llega con el motor de herramientas).
- **Persistencia.** La pregunta se guarda antes de llamar al modelo; la
  respuesta, completa o parcial, al cerrar. La conversación se crea con el
  primer mensaje, no al abrir `mayo`.
- **Contrapresión.** El canal de eventos es acotado: si la cara se atrasa, el
  motor espera en vez de acumular memoria.

### Proveedores

`Provider::stream(ModelRequest) -> Stream<ModelEvent>`. Cada adaptador son dos
funciones puras: `encode` (petición → JSON) y un `Decoder` (evento SSE →
`ModelEvent`), más el pegamento HTTP común (`http.rs`: un cliente por proceso,
`retry-after`, mensajes de error legibles y sin la URL). El modelo se nombra
`proveedor:modelo`; sin prefijo es de OpenRouter.

`Usage.input_tokens` nunca incluye lo leído del caché: cada adaptador lo
normaliza para que sumar sea correcto.

### Configuración y secretos

`config.toml` en capas: valores por defecto < persona (`<home>/config.toml`) <
proyecto (`.mayo/config.toml`) < entorno (`MAYO_MODEL`, `MAYO_THEME`) <
argumentos. Un proyecto solo puede fijar `model`, `aux_model` y
`max_output_tokens`: si pudiera cambiar la URL de un proveedor, un repositorio
ajeno recibiría la clave de la persona.

Las claves van al llavero del sistema (`mayo-v2` / `provider:<id>`); la
variable `<ID>_API_KEY` gana. `MAYO_NO_KEYRING=1` (contenedores) deja solo el
entorno. El registro (`<home>/logs/mayo.log`) pasa por `redact`.

## 3. Decisiones técnicas

| Tema | Decisión | Por qué |
| --- | --- | --- |
| Async | tokio multihilo, canales acotados | Streaming y órdenes a la vez sin bloquear la TUI |
| HTTP | reqwest + rustls; SSE propio | Sin SDK de proveedor: control del streaming y de los errores |
| TUI | ratatui + crossterm; estado puro, vista aparte | Se prueba sin terminal (`TestBackend` + snapshots) |
| Datos | rusqlite con SQLite incluido, WAL, `STRICT` | Un binario sin dependencias del sistema |
| Secretos | keyring (API v1) | Credential Manager, Keychain, Secret Service |
| Errores | `thiserror` en librerías, `anyhow` en el binario | Errores tipados donde se decide (reintentar o no) |
| Seguridad | `unsafe_code = "forbid"`, `Debug` a mano en proveedores | Ninguna clave sale por un `{:?}` |
| Release | `lto = "fat"`, `codegen-units = 1`, `panic = "abort"`, `strip` | Arranque y tamaño |

## 4. Qué está verificado y qué no

Verificado en este equipo (Windows 11, Rust 1.99.1, MSVC):

- `cargo test --workspace`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo fmt --check`.
- Adaptadores: codificación y decodificación con SSE grabado (texto,
  razonamiento, llamadas a herramientas en paralelo, uso, errores y cortes) y
  contra un servidor HTTP local (cabeceras de clave, rutas, 429 con
  `retry-after`, 401, sin conexión).
- El binario de punta a punta contra un servidor compatible con OpenAI
  simulado: streaming palabra a palabra, reintento tras 503, `-c`, `sessions`,
  clave en el llavero y no en `config.toml`, stdin por tubería, `doctor`.
- La TUI en una pseudo-terminal real (ConPTY): streaming, panel lateral,
  autocompletado, lista de conversaciones, Esc detiene, Ctrl+C sale.

Medido en este equipo con el binario de release (15 corridas, lanzado desde
Node, que añade su propio costo de crear el proceso):

| Medida | `mayo` Rust | `mayo` TypeScript |
| --- | --- | --- |
| `--version` (mediana) | 34 ms | 1.548 ms |
| `sessions` (abre SQLite y el registro) | 41 ms | — |
| `providers` (lee el llavero) | 41 ms | — |
| Memoria pico de `-p` con una respuesta en streaming | ~13 MB | sin medir |
| Tamaño del binario | 7,8 MB | necesita Node ≥ 22 |

Sin medir aún: primer token contra un proveedor real, dibujo con
conversaciones largas, memoria de la TUI en sesiones largas (fase 9).

**No verificado todavía:**

- Ninguna llamada a un proveedor real (Anthropic, OpenAI, Google, OpenRouter,
  locales): el equipo no tenía claves ni servidores locales. El formato sale
  de la documentación de cada API; falta confirmarlo con una clave.
- Linux y macOS (compilación, llavero, terminal). El CI lo comprobará en Linux.
- Google: la ida y vuelta de llamadas a herramientas (firmas de pensamiento).

## 5. Lo que falta, por fase

0. ~~Toolchain y esqueleto~~ — hecho.
1. ~~Auditoría y arquitectura~~ — este documento.
2. ~~Núcleo~~ — hecho.
3. **Proveedores** — hechos los directos. Falta: OpenAI por la API Responses,
   razonamiento configurable (`effort`), marcas de caché de Anthropic, cuenta
   de May-O (`mayo login` + `/api/models/stream`, que hoy habla el formato
   `wire` del AI SDK: se decide entre reimplementarlo o un endpoint neutro en
   `apps/server`), precios para mostrar el costo, modelo auxiliar.
4. **TUI** — hecho: conversación con streaming, razonamiento, barra de estado
   (estado, modelo, proveedor, carpeta, tokens), compositor multilínea con
   historial y autocompletado de `/`, lista de conversaciones, panel lateral
   (archivos + contexto), dos temas, tres anchos. Falta: Markdown completo
   (listas, énfasis, tablas, resaltado), `@archivos`, `!comando`, paleta,
   diálogos de modelos/proveedores, árbol de archivos navegable, panel de
   tareas, resto de temas, caché de líneas ya cortadas.
5. **Motor** — hecho: `mayo-permissions` (55 tests: los casos de `command-policy`, `policy` y `gate` del motor TypeScript, más enlaces, jaula y «nada destructivo corre en silencio»). Falta: herramientas en el ciclo, pedir permiso a la cara, reglas desde `config.toml`, guardas, compactación,
   encaminar, reanudar un turno interrumpido, instrucciones del proyecto
   (`AGENTS.md`), perfiles y prompts del motor TypeScript.
6. **Herramientas** — fs (+`apply_patch`, edición tolerante), shell (sesiones,
   segundo plano), git, inteligencia de código (tree-sitter + LSP), sistema,
   plan/todo, MCP, automatización, subagentes.
7. **Web y ordenador** — búsqueda y extracción, navegador por CDP, capturas,
   ratón, teclado, ventanas; validación visual.
8. **Memoria, skills, jobs, import, insights.**
9. **Rendimiento** — benchmarks (arranque, memoria, primer token, dibujo con
   conversaciones largas), evals portados, fuzz de parsers.
10. **Caras** — `serve`, `gateway`, `acp`, Docker.
11. **Escritorio y retiro** — `mayo engine --stdio`, adaptador en
    `apps/desktop`, retirar `packages/agent` y `apps/cli`, publicar binarios.

## 6. Riesgos

1. **Tamaño.** ~45.000 líneas TypeScript con tests. Mitiga: fases con puerta
   de verificación; el `mayo` de TypeScript sigue vivo hasta la paridad.
2. **Dos motores** hasta la fase 11: en `packages/agent`, solo arreglos.
3. **Cuenta de May-O** atada al formato `wire` del AI SDK (fase 3).
4. **Ordenador multiplataforma** (Wayland, permisos de macOS): Windows
   primero; lo que no funcione se anuncia en `mayo doctor`, no se simula.
5. **Dependencias transitivas.** Cargo no tiene edad mínima de publicación:
   las directas se fijan a mano y `node scripts/check-age.mjs [--fix]` revisa
   (y baja) las del `Cargo.lock`. Hay que correrlo tras cada `cargo update`.
6. **Fidelidad** de prompts y guardas: se portan los tests del motor como
   escenarios con `ScriptedProvider`.
