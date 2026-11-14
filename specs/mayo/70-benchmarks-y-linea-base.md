# SPEC 70 — Benchmarks de rendimiento con línea base frente al CLI de TypeScript

> **Estado:** Implementado
> **Proyecto:** mayo (apps/mayo)
> **Depende de:** —
> **Fecha:** 2026-11-13
> **Objetivo:** Tener cifras reproducibles que comparen el `mayo` de Rust con el de TypeScript en lo que siente la persona, y un job del CI que falle si un cambio las empeora.

## Por qué

Sin medir, «más rápido y ligero» es una promesa. Este spec va primero en la
cola porque desde aquí todo spec que toque una ruta caliente (arranque,
tecla → pantalla, herramientas, contexto) añade o actualiza su benchmark
(`COLA.md`, reglas comunes). Solo mide: no optimiza nada.

## Alcance

**Entra:**

- Crate `crates/mayo-bench` (`publish = false`) con el binario `mayo-bench` (ejecutor de procesos completos, modelo simulado, panel, comparación) y sus `benches/` de criterion.
- Métricas de proceso, medidas por igual en Rust y en TS a través de una pseudoterminal (PTY) y del modelo simulado:
  - `tui_startup`: desde lanzar el proceso hasta que la TUI muestra el compositor listo.
  - `key_to_frame`: desde escribir una tecla en la PTY hasta que su carácter aparece en la salida.
  - `p_hello`: `mayo -p "hola"` contra el modelo simulado, hasta el exit.
  - `rss_idle`: memoria residente con la TUI lista y quieta.
  - `rss_200`: memoria residente tras 100 mensajes enviados por la PTY y sus 100 respuestas (200 mensajes).
  - `fs_grep_repo` y `fs_find_repo`: un `-p` cuyo modelo simulado pide `fs_grep`/`fs_find` sobre el repo sintético, menos `p_hello`.
  - `installed_size`: binario de release (Rust) frente a `apps/cli/dist` más sus dependencias de producción (TS); Node no se cuenta y se dice.
- Métricas internas, solo Rust (criterion y conteo de instrucciones): estimación de tokens (`context::estimate_request`), poda (`context::prune`), cargar una sesión larga de `mayo-store` (5 000 mensajes) y `fs_grep`/`fs_find` llamados directamente sobre el repo sintético.
- Repo sintético determinista con semilla, generado en una carpeta temporal por `mayo-bench` (decenas de miles de archivos, `.gitignore`, binarios, carpetas profundas).
- `apps/mayo/docs/PERFORMANCE.md`: método, máquina, fecha, versiones y un panel con la tabla Rust vs TS (mediana, p95, razón) entre marcas, regenerado con `pnpm --filter may-o-mayo bench:panel`.
- Job `mayo-bench` del CI (solo `ubuntu-latest`, cuando cambia `apps/mayo`) que compila `main` y la rama en el mismo runner, mide ambas en tandas alternadas y falla según `crates/mayo-bench/thresholds.toml`.

**Fuera de alcance (para otros specs):**

- Optimizar cualquier cosa: si una cifra sale mala, se anota en `PERFORMANCE.md` y va a otro spec.
- Evals de calidad con modelo real (SPEC 71).
- Fuzz de parsers (SPEC 72).
- Medir Windows y macOS en el CI: se miden a mano para el panel.
- Medir el TS en el CI: el CI solo compara Rust (`main` vs rama).
- Benchmarks de rutas que aún no existen (markdown, transcripción con 1 000 mensajes, LSP, git): los añade el spec que las crea.

## Modelo de datos

- `crates/mayo-bench/src/measurement.rs`: `Measurement { metric, side (Rust | Ts), unit (Ms | Bytes | Instructions), values, median, p95 }`; se escribe como JSON (una tanda = un `Batch` = un archivo `batch-<side>-<ms>.json` en `target/mayo-bench/`).
- `crates/mayo-bench/thresholds.toml`: por métrica, `class = "deterministic" | "clock"` y `threshold_pct`. Por defecto: deterministas (`installed_size`, `rss_*`, instrucciones de los internos) +5 %; reloj (`tui_startup`, `key_to_frame`, `p_hello`, `fs_*_repo`) +25 % sobre la mediana de 10 corridas.
- `PERFORMANCE.md`: bloque del panel entre `<!-- panel:start -->` y `<!-- panel:end -->`; el resto del documento es a mano.
- Sin cambios en `mayo-protocol`, `mayo-store` ni en el binario `mayo`.

Los identificadores, los nombres de archivo, los subcomandos y las claves de
datos (métricas, JSON, `thresholds.toml`) van en inglés; lo que se muestra a
la persona (mensajes, ayuda, el panel) va en español.

## Plan de implementación

1. **Esqueleto y `p_hello`.** `crates/mayo-bench` con el modelo simulado (servidor local de Chat Completions por SSE, respuestas fijas), `MAYO_HOME` temporal, `Measurement` en JSON, `mayo-bench measure --side rust --metric p_hello,installed_size`. `crates/mayo/tests/architecture.rs` lo admite como hoja (puede depender de todo; nadie depende de él). Comprobar: `cargo run -p mayo-bench --release -- measure --side rust` escribe el JSON con 10 valores.
2. **Ejecutor PTY.** `tui_startup`, `key_to_frame`, `rss_idle` y `rss_200`: abrir el binario en una PTY (ConPTY en Windows, openpty en Unix), esperar texto esperado con tope de tiempo, leer RSS del proceso. Comprobar: las cuatro métricas salen en Windows (máquina de la persona dueña) y en Linux.
3. **Repo sintético y herramientas.** Generador con semilla (mismo árbol byte a byte en cada máquina) y `fs_grep_repo`/`fs_find_repo` por `-p`. Comprobar: dos generaciones con la misma semilla dan el mismo hash del árbol.
4. **Internos.** `benches/` de criterion para estimación, poda, sesión larga del store y `fs_grep`/`fs_find` directos; conteo de instrucciones en Linux (valgrind) para los mismos. Comprobar: `cargo bench -p mayo-bench` corre en Windows; el conteo de instrucciones, en Linux.
5. **Lado TS y panel.** `--side ts` lanza `node apps/cli/dist/mayo.js` con la misma PTY, el mismo modelo simulado y carpetas de datos temporales; `mayo-bench panel` corre ambos lados y reescribe solo el bloque del panel de `PERFORMANCE.md`. Script `bench:panel` en `apps/mayo/package.json`. Primera línea base medida en la máquina de la persona dueña. Comprobar: correr `bench:panel` dos veces deja todo igual salvo cifras y fecha.
6. **Comparación y CI.** `mayo-bench compare <base> <branch>`: tandas alternadas base/rama; si una métrica de reloj pasa su umbral, repite una segunda tanda y falla solo si se confirma; tabla en `$GITHUB_STEP_SUMMARY`. Job `mayo-bench` en `.github/workflows/ci.yml` (worktree de `main`, `cargo build --release` de ambos con caché). Comprobar: una regresión inyectada a propósito en una rama de prueba (p. ej. una espera de 200 ms al arrancar) pone el job en rojo; sin ella, verde.
7. **Documentos.** `AGENTS.md` de `apps/mayo` (crate en «Layout», comandos, regla: una ruta caliente nueva trae su benchmark), `README.md`, `ROADMAP.md` (fila 8), `VALIDACION.md` (lo medido y lo no verificado), `CHANGELOG.md`, `specs/mayo/README.md` y `COLA.md`.

## Criterios de aceptación

- [ ] `mayo-bench measure --side rust` produce las 8 métricas de proceso con 10 valores cada una en Windows y en Linux. — Windows: sí (panel del 2026-11-13). Linux: **sin verificar**; lo corre el job `mayo-bench` del primer PR.
- [x] `mayo-bench measure --side ts` produce las mismas métricas para `apps/cli` (o dice cuál no se pudo y por qué, y el panel lo muestra como «—»). — 6 de 8; `fs_grep_repo` y `fs_find_repo` salen como «—» con su razón (el `fs_grep` de TS recorre como mucho 5 000 archivos; su `fs_find` no respeta `.gitignore`).
- [ ] `cargo bench -p mayo-bench` corre los cuatro internos; en Linux también da el conteo de instrucciones. — criterion: sí en Windows. Instrucciones (valgrind): **sin verificar**; las corre el job `mayo-bench`.
- [x] El repo sintético es idéntico (mismo hash) en dos generaciones con la misma semilla. — test `same_seed_same_hash` y a mano con `mayo-bench repo`.
- [x] `PERFORMANCE.md` tiene el panel Rust vs TS con máquina, sistema, fecha, commit, versión de `mayo` y de `@may-o/cli`, y Node usado.
- [x] `pnpm --filter may-o-mayo bench:panel` regenera el panel sin tocar nada fuera de las marcas. — con las mismas tandas, el documento queda idéntico byte a byte (y un test lo cubre con otras cifras). Se corrieron a mano los tres pasos del script: el `pnpm` del equipo de la persona dueña no arranca.
- [x] Ningún benchmark usa red fuera de `127.0.0.1` ni toca `<data>/mayo` o `<home>` reales de la persona. — `%APPDATA%\mayo` sin cambios tras todas las corridas de los dos lados; tests de `Sandbox` y del modelo simulado.
- [ ] El job `mayo-bench` sale rojo con la regresión inyectada y verde sin ella, y publica la tabla en el resumen del job. — en local con binarios reales: rojo con 200 ms de espera (`tui_startup` +211 %, `p_hello` +383 %, confirmadas en la segunda tanda), verde sin ella, tabla en `$GITHUB_STEP_SUMMARY`. En GitHub: **sin verificar**.
- [x] Una métrica de reloj que pasa el umbral en la primera tanda pero no en la segunda no falla el job. — test `a_clock_spike_that_does_not_repeat_is_noise` (`compare.rs`).
- [x] `cargo clippy --workspace --all-targets -- -D warnings` y `cargo test --workspace` pasan con el crate nuevo, y `architecture.rs` comprueba que nadie depende de `mayo-bench`. — Windows: 537 tests, 0 fallos (`nothing_depends_on_bench`).

Las tres casillas sin marcar dependen del CI (Linux y GitHub Actions). Se dio
el spec por implementado con ellas pendientes; se verifican en el PR de esta
rama (verde) y en un PR de prueba con la regresión inyectada (rojo), y el
resultado se anota en `apps/mayo/docs/VALIDACION.md`.

## Decisiones

- **Sí:** umbral híbrido. Deterministas (tamaño, RSS, instrucciones) bloquean al +5 %; las de reloj al +25 % sobre la mediana de 10 corridas, confirmado con una segunda tanda. Porque los runners compartidos tienen ±10–20 % de ruido en tiempo de reloj.
- **Sí:** el CI compara contra `main` en el mismo runner con tandas alternadas. El ruido de la máquina se cancela; una línea base fija envejece con el hardware del runner.
- **Sí:** la línea base fija (Rust vs TS) vive solo en `PERFORMANCE.md`, para el panel; el CI no la usa.
- **Sí:** PTY externo para arranque y tecla → cuadro, igual en Rust y en TS. Mide lo que ve la persona y no toca el código de ninguno de los dos.
- **No:** marcas de tiempo internas (`MAYO_BENCH`). No existen en TS y romperían la comparación.
- **Sí:** solo `ubuntu-latest` en el CI; Windows y macOS a mano para el panel.
- **Sí:** crate `mayo-bench` propio en vez de `benches/` repartidos y `xtask`. Un solo sitio, y `architecture.rs` lo aísla.
- **Sí:** repo sintético con semilla. Sin red e idéntico en `main` y en la rama; el propio monorepo cambia con cada commit.
- **Sí:** 200 mensajes conducidos por la PTY, no una sesión precargada. No obliga a escribir el formato del store de TS.
- **Sí:** la línea base TS es `apps/cli` construido del mismo commit, no la versión de npm. Sin red y siempre al día con el repo.
- **Sí:** las métricas internas (estimación, poda, sesión larga) son solo de Rust. En TS no hay un punto de entrada equivalente sin escribir un arnés de Node, y eso no aporta a la persona.
- **Sí (por confirmar al aprobar):** una etiqueta de PR `bench:aceptado` deja el job en verde con la tabla igualmente publicada, para regresiones queridas; la razón se anota en `Decisiones` del spec que la causa (`COLA.md`).
- **Sí:** las dependencias nuevas (criterion, PTY, conteo de instrucciones) van solo en `mayo-bench` y siguen la regla de 2 semanas (`scripts/check-age.mjs`).

## Riesgos

| Riesgo                                                                          | Mitigación                                                                                                                                        |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| El CLI de TS no permite cambiar la URL de su proveedor local por configuración. | No hizo falta: sí la permite (`config.json` → `local.custom.baseUrl`), así que el modelo simulado usa un puerto libre cualquiera.            |
| El TS lee o escribe la carpeta de datos real de la persona.                     | `HOME`/`APPDATA`/`XDG_*` temporales para el proceso TS; criterio de aceptación lo verifica.                                                       |
| Compilar dos veces con `lto = "fat"` alarga el job varios minutos.              | Caché de `target/` por commit; el job corre en paralelo a `mayo-rust`.                                                                            |
| ConPTY se comporta distinto a openpty (tiempos, eco).                           | La PTY solo espera texto; tope de tiempo por paso; lo no verificado en macOS va a `VALIDACION.md`.                                                |
| Ruido aun con tandas alternadas.                                                | Segunda tanda de confirmación; umbrales en `thresholds.toml` ajustables con su razón en el commit.                                                  |

## Qué no entra en este spec

- Optimizar nada; medir en el CI Windows, macOS o el TS; evals de calidad (SPEC 71); fuzz (SPEC 72); benchmarks de rutas que aún no existen.
