# Hoja de ruta de `mayo` (Rust)

**Fuente única de verdad** del orden de trabajo de `apps/mayo`. Estado al
2026-11-11. Si otro documento numera fases distinto, manda este; la tabla
de correspondencias (§3) explica de dónde viene cada número.

Regla de siempre: **hecho** = tiene tests, pasaron y se ejecutó de verdad.
Lo que no se pudo correr se escribe como «sin verificar».

## 1. Fases de desarrollo

Es la numeración que usan los commits (`feat(mayo): … (fase N)`),
`docs/VALIDACION.md` y `crates/mayo/tests/behavior.rs`. A partir de ahora es
la única que se usa al hablar de «la fase N».

| Fase | Qué | Commit | Estado |
| --- | --- | --- | --- |
| 1 | Base nativa: workspace, protocolo, núcleo (`Home`, configuración, secretos, registro), proveedores directos, base SQLite, TUI esqueleto, permisos portados, binario (`-p`, `doctor`, `providers`, `models`, `sessions`) | `5287660` | hecha |
| 2 | Motor de herramientas y ciclo del agente: `Tool`/`TypedTool`, `Registry`, `fs_*` y `sh_*`, permisos en vivo, modo manual/auto, tope de pasos | `a73f8eb` | hecha |
| 3 | Fiabilidad y contexto: leer antes de cambiar, escritura atómica, `fs_delete`, lecturas en paralelo, volcado de salidas enormes, estimar/podar/resumir, `ctx_recall`, topes de llamadas y tiempo, guardas, reanudar, comprobar antes de terminar | `e40b2f1` | hecha |
| 4 | Validación de comportamiento y estabilidad: escenarios de punta a punta con modelo simulado reactivo, arreglos (llamada cortada por el tope, `[DONE]` sin motivo, bloqueo de Google, `ctx_recall`), pruebas reales preparadas | `776df2a` | **implementada, sin cerrar** (§2) |
| 5 | **Web & Browser** (propuesta): prerrequisitos de seguridad, `web_search`/`web_fetch`, navegador por CDP | — | diseño en `docs/FASE5.md` |
| 6 | Control del equipo (`mayo-computer`): capturas, ratón, teclado, ventanas; validación visual | — | pendiente |
| 7 | Memoria, skills, jobs, import, insights | — | pendiente |
| 8 | Rendimiento: benchmarks, evals portados, fuzz de parsers | — | **en curso**: benchmarks y línea base (SPEC 70, `docs/PERFORMANCE.md`); evals (SPEC 71) y fuzz (SPEC 72) pendientes |
| 9 | Caras: `serve`, `gateway`, `acp`, Docker | — | pendiente |
| 10 | Escritorio y retiro: `mayo engine --stdio`, adaptador en `apps/desktop`, retirar `packages/agent` y `apps/cli` | — | pendiente |

Lo que quedó **pendiente de fases ya hechas** no es una fase propia: se
mete en la fase que lo necesite (§4).

## 2. Estado real de la fase 4

**Hecha el 2026-11-13** (SPEC 03; detalle en `VALIDACION.md`, «Resultados»).
El modelo fijo es `openrouter:nvidia/nemotron-3-ultra-550b-a55b:free`, por la
cuenta de May-O:

- `live.rs` imprime `OK cuenta` y `1 passed`.
- `live_agent.rs` pasa **3 de 3** en sus dos pruebas, y «recordar» tuvo
  5 compactaciones con resumen en cada corrida.
- El job `mayo-rust` pasa en Windows, Ubuntu y macOS: run 43370319028 del CI
  en `main`, también del 2026-11-13.

La tabla y la lista de abajo son el estado anterior al cierre (2026-11-11) y
quedan como historia. Lo que sigue **sin verificar**:

- Anthropic, Gemini y OpenAI con clave propia: no hay clave en este equipo.
- El llavero real de Linux: lo comprueba el paso «Llavero real de Linux» del
  job `mayo-rust` desde el SPEC 03. Hasta que ese paso pase en el CI, sigue
  sin verificar.

Comprobado en este equipo (sin repetir hoy; datos de `ARQUITECTURA.md` §4 y
`VALIDACION.md`):

| | Windows 11 (MSVC) | Ubuntu 26.04 (WSL2) | macOS |
| --- | --- | --- | --- |
| `cargo test --workspace` | 271 pasan, 0 fallan | 272 pasan, 0 fallan | sin correr |
| `clippy -D warnings`, `fmt --check` | limpio | limpio | sin correr |
| Release + `--version`, `sessions`, `doctor` | sí | sí | sin correr |
| 10 escenarios de comportamiento (simulados) | verdes | verdes | sin correr |

**Sin verificar** (impide cerrar la fase):

1. **Ningún proveedor real.** Los 5 tests ignorados (§5) no se han corrido
   nunca. El formato de Anthropic y Google sale de su documentación y de SSE
   grabado; la `thoughtSignature` de Gemini, también.
2. **El agente con un modelo real** (`live_agent.rs`): cómo elige
   herramientas, si obedece la nota de comprobación, qué tan bien resume.
3. **macOS**: el job `mayo-rust` del CI no ha corrido nunca (los commits de
   `apps/mayo` no están en `origin`).
4. **Linux con llavero real** (Secret Service): los tests usan
   `MAYO_NO_KEYRING=1`.

Criterio de cierre de la fase 4: `live.rs` en verde con **al menos un**
proveedor y `live_agent.rs` en verde 3 de 3 veces con ese mismo proveedor,
resultados anotados en `VALIDACION.md` (fecha, modelo, salida). macOS cierra
con el primer CI verde tras el push.

## 3. Correspondencia entre numeraciones

Hay dos numeraciones históricas:

- **Arquitectura** (`ARQUITECTURA.md` §5, fases 0–11): se escribió al
  empezar, por **áreas** (proveedores, TUI, motor, herramientas…).
- **Desarrollo** (commits, `VALIDACION.md`): por **entregas**. Cada entrega
  cruzó varias áreas, así que los números no coinciden.

Además, dos inconsistencias concretas:

- `docs/TODO.md` (raíz) decía «hechas las fases 0–2 … sigue la fase 5 (motor
  con herramientas y permisos)»: numeración de arquitectura y anterior al
  commit `a73f8eb`; ese motor ya está hecho.
- `VALIDACION.md` decía «fase 4: fiabilidad», pero fiabilidad es la 3 del
  desarrollo (commit `e40b2f1`); la 4 es validación.

No se reescribe el historial (commits, CHANGELOG): solo se corrigen esas dos
líneas y `ARQUITECTURA.md` §5 apunta aquí.

| Arquitectura (§5) | Qué | Desarrollo |
| --- | --- | --- |
| 0 Toolchain y esqueleto | — | 1 |
| 1 Auditoría y arquitectura | `ARQUITECTURA.md` | 1 |
| 2 Núcleo | protocolo, `mayo-core`, store | 1 |
| 3 Proveedores | directos hechos; resto pendiente | 1 (+ arreglos en 3 y 4) |
| 4 TUI | esqueleto y acciones del agente; resto pendiente | 1, 2 |
| 5 Motor | ciclo y permisos / contexto, guardas, reanudar | 2 / 3 |
| 6 Herramientas | `fs_*`, `sh_*` / borrar, atómica, spill, `ctx_recall` | 2 / 3 |
| — | validación de comportamiento | 4 |
| 7 Web y ordenador | web + navegador / pantalla, ratón, teclado | **5** / 6 |
| 8 Memoria, skills, jobs… | | 7 |
| 9 Rendimiento | | 8 |
| 10 Caras | | 9 |
| 11 Escritorio y retiro | | 10 |

## 4. Pendientes de áreas ya empezadas

No bloquean la fase 5 salvo lo marcado **prerrequisito**, que entra como
subfase 5.0.

| Área | Pendiente | ¿Bloquea la 5? |
| --- | --- | --- |
| Motor | ~~`tainted` siempre `false`; falta el modelo de estados persistente~~ **Hecho el 2026-11-12** (SPEC 10): `tainted`/`exposed` reales y persistentes, contenido externo delimitado, `/confiar` y `/exposicion`, migración 4. `exposed` por secretos en texto, volcados de variables y lectores del llavero: **hecho el 2026-11-12** (SPEC 11). Queda para 12: llenar `visited_hosts`/`thread_egress` | **prerrequisito** (5.0), partes 1 y 2 hechas |
| Permisos | ~~`Action::Network` sin destino: no se puede decidir por URL ni frenar SSRF ni exfiltración~~ **Hecho el 2026-11-12** (SPEC 12): reglas N0–N6, presupuestos por conversación, `Decision` estructurada, `thread_egress` antes de salir (`docs/FASE5.md` §1.6) | **prerrequisito** (5.0), hecho |
| Herramientas | ~~Los procesos hijos heredan todo el entorno de `mayo`, claves incluidas~~ **Hecho el 2026-11-12** (SPEC 11): entorno por lista permitida y `[shell] pass_env`, `Redactor` por tubería y en todo resultado (también spill y errores), hardline de `<home>` también con `MAYO_HOME`, `doctor`. Sin correr en macOS (`docs/VALIDACION.md`) | **prerrequisito** (5.0), hecho |
| Binario | ~~`mayo -p` no informa las negaciones por falta de persona ni tiene código para ellas~~ **Hecho el 2026-11-12** (SPEC 13): `mayo: negado …` en stderr, código 4, `permission_denied` y la línea `exit` en `--json` (`docs/FASE5.md` §1.8, D3) | **prerrequisito** (5.0), hecho |
| Proveedores | API Responses de OpenAI, `effort`, marcas de caché de Anthropic, cuenta de May-O, precios, modelo auxiliar | no |
| Motor | encaminar un turno, `AGENTS.md` del proyecto, perfiles, reglas de proyecto que solo restrinjan | no |
| Herramientas | `apply_patch`, mover/copiar, borrar carpetas con papelera, spill en vivo, consola persistente, git, LSP, plan/todo, MCP, subagentes | no (MCP reutilizará lo de 5.0) |
| TUI | Markdown completo, `@archivos`, `!comando`, paleta, diálogos, árbol, tareas, temas | no |

**Conclusión de la auditoría:** no hay otra fase de desarrollo pendiente
antes de Web & Browser. La fase 4 está implementada y, desde el 2026-11-13,
**cerrada** (§2: SPEC 03, modelo `:free` fijo por la cuenta).
La fase 5 puede empezar por 5.0 y 5.1 (no usan modelo real); a partir de
5.2 se exige la fase 4 cerrada, porque sin un modelo real no se puede medir
si las defensas contra inyección funcionan.

## 5. Pruebas reales pendientes

Los 5 tests con `#[ignore]` (únicos en el workspace):

| Archivo | Test | Necesita |
| --- | --- | --- |
| `crates/mayo-providers/tests/live.rs` | `anthropic_de_verdad` | `ANTHROPIC_API_KEY` |
| `crates/mayo-providers/tests/live.rs` | `google_de_verdad` | `GEMINI_API_KEY` o `GOOGLE_API_KEY` |
| `crates/mayo-providers/tests/live.rs` | `openai_compatible_de_verdad` | `OPENAI_API_KEY`, o `MAYO_LIVE_OPENAI_BASE_URL` + `MAYO_LIVE_OPENAI_MODEL` (+ `MAYO_LIVE_OPENAI_API_KEY` si el servidor la pide) |
| `crates/mayo/tests/live_agent.rs` | `un_modelo_real_arregla_un_fallo_y_lo_comprueba` | `MAYO_LIVE_AGENT_MODEL` + la clave de ese proveedor |
| `crates/mayo/tests/live_agent.rs` | `un_modelo_real_recuerda_tras_compactar` | igual |

Cada uno de `live.rs` corre, por proveedor: lista de modelos, texto en
streaming con consumo, una llamada, dos llamadas en una respuesta con la
vuelta de resultados (uno con error), una llamada cortada por el tope de
tokens y una clave inventada (400/401/403, sin reintento, sin la clave en el
error). Sin configuración, imprime `SALTADO` y **pasa**: un test verde sin
`OK <proveedor>` en la salida no prueba nada.

Las claves van **solo** en variables de entorno de la terminal (nunca en el
repositorio, `config.toml` ni `.env`). Para que no queden en el historial,
léelas sin eco.

### Cada proveedor por separado

El filtro por nombre de test garantiza que solo corre ese proveedor aunque
haya otras claves en el entorno.

PowerShell (desde `apps/mayo`):

```powershell
# Anthropic
$env:ANTHROPIC_API_KEY = Read-Host -MaskInput 'Clave de Anthropic'
cargo test -p mayo-providers --test live -- --ignored --nocapture --test-threads 1 anthropic_de_verdad
Remove-Item Env:ANTHROPIC_API_KEY

# Google
$env:GEMINI_API_KEY = Read-Host -MaskInput 'Clave de Gemini'
cargo test -p mayo-providers --test live -- --ignored --nocapture --test-threads 1 google_de_verdad
Remove-Item Env:GEMINI_API_KEY

# OpenAI
$env:OPENAI_API_KEY = Read-Host -MaskInput 'Clave de OpenAI'
cargo test -p mayo-providers --test live -- --ignored --nocapture --test-threads 1 openai_compatible_de_verdad
Remove-Item Env:OPENAI_API_KEY
```

bash (desde `apps/mayo`):

```bash
read -rsp 'Clave de Anthropic: ' ANTHROPIC_API_KEY; echo; export ANTHROPIC_API_KEY
cargo test -p mayo-providers --test live -- --ignored --nocapture --test-threads 1 anthropic_de_verdad
unset ANTHROPIC_API_KEY
# Google: GEMINI_API_KEY + google_de_verdad · OpenAI: OPENAI_API_KEY + openai_compatible_de_verdad
```

Modelos por defecto: `claude-haiku-5-5`, `gemini-2.5-flash`, `gpt-5-mini`.
Se cambian con `MAYO_LIVE_ANTHROPIC_MODEL`, `MAYO_LIVE_GOOGLE_MODEL`,
`MAYO_LIVE_OPENAI_MODEL`. Ojo: si `MAYO_LIVE_OPENAI_BASE_URL` está definida,
`OPENAI_API_KEY` se ignora y hace falta `MAYO_LIVE_OPENAI_MODEL` (sin él,
`SALTADO`).

Éxito por proveedor: la salida termina en `OK anthropic` (o `google`,
`openai-compatible`) y `test result: ok. 1 passed`.

### El agente entero

`live_agent.rs` lanza el binario con `MAYO_NO_KEYRING=1`: la clave sale del
entorno con el nombre que usa `mayo` (`ANTHROPIC_API_KEY`;
`GOOGLE_API_KEY`, `GEMINI_API_KEY` o `GOOGLE_GENERATIVE_AI_API_KEY`;
`OPENAI_API_KEY`).

```powershell
$env:ANTHROPIC_API_KEY = Read-Host -MaskInput 'Clave de Anthropic'
$env:MAYO_LIVE_AGENT_MODEL = 'anthropic:claude-haiku-5-5'
1..3 | ForEach-Object { cargo test -p mayo --test live_agent -- --ignored --nocapture --test-threads 1 }
Remove-Item Env:ANTHROPIC_API_KEY, Env:MAYO_LIVE_AGENT_MODEL
```

Con Google: `google:gemini-2.5-flash` y `GEMINI_API_KEY`. Con OpenAI:
`openai:gpt-5-mini` y `OPENAI_API_KEY`. Tres corridas porque un modelo real
no es determinista; se anota cuántas pasaron.

Hasta que alguien corra esto y pegue la salida en `VALIDACION.md`, los
resultados son **desconocidos**.

## 6. Siguiente paso

**Decisión del 2026-11-11:** `mayo` en Rust reemplaza por completo al CLI
de TypeScript. Lo que falta para eso está en `docs/PARIDAD.md` (R1–R9, cada
etapa con su fase); este orden sigue mandando.

1. ~~Cerrar la fase 4: correr §5 con la clave que haya **o con la cuenta**
   (`mayo login` y un modelo de la cuenta: ya no hace falta una clave en el
   equipo); push para que corra el CI en macOS.~~ Hecho el 2026-11-13
   (SPEC 03, §2).
2. Fase 5 según `docs/FASE5.md`, empezando por 5.0 (seguridad). La 5.0 va
   en cuatro entregas (`specs/mayo/README.md`, SPEC 10–13), **todas hechas
   el 2026-11-12: la subfase 5.0 está cerrada** (§8.1 de `FASE5.md`
   repartido entre los cuatro specs; lo no verificado, en
   `docs/VALIDACION.md`). Sigue 5.1 (`mayo-web` sin modelo real); 5.2 y
   las siguientes esperaban a la fase 4, cerrada el 2026-11-13.
3. ~~Decidir el comportamiento de las respuestas truncadas antes de 5.3.~~
   Hecho el 2026-11-12 (SPEC 02, `docs/TRUNCADO.md`): continuación
   automática (`max_continuations`), reanudable con `/resume` y `mayo -c`,
   código 2 en `mayo -p`. Sin medir con modelo real: si repite lo ya escrito
   al continuar (`docs/VALIDACION.md`).
