# SPEC 03 — Cerrar la fase 4 de verdad

> **Estado:** Implementado
> **Proyecto:** mayo (apps/mayo)
> **Depende de:** SPEC 01
> **Fecha:** 2026-11-13
> **Objetivo:** Cumplir con evidencia anotada lo que el SPEC 01 dio por hecho sin probar (agente real 3 de 3 con un modelo fijo y llavero de Linux), dejar estable el test intermitente de `sh_kill` y poner al día los documentos que se contradicen.

## Por qué existe

El SPEC 01 pasó a `Implementado` en un commit que solo marcó sus casillas.
La corrida del 2026-11-13 (`VALIDACION.md`, fila «Agente con modelo real»)
dio estos resultados con `openrouter:openrouter/free`:

- `un_modelo_real_arregla_un_fallo_y_lo_comprueba`: 3 de 3.
- `un_modelo_real_recuerda_tras_compactar`: 1 de 3.

Además, `openrouter/free` reparte cada llamada entre modelos distintos, así
que las corridas no fueron «el mismo proveedor». Tampoco hay evidencia del
llavero de Linux. Mientras tanto, `ROADMAP.md` §2, `FASE5.md` y
`VALIDACION.md` siguen diciendo que la fase 4 no está cerrada, lo que
contradice al SPEC 01.

## Alcance

**Entra:**

- Pruebas reales con **un modelo `:free` fijo por la cuenta de May-O**: `live.rs` una vez y `live_agent.rs` tres veces, con el mismo modelo.
- Una prueba de compactación que no pueda pasar sin medir: si no hubo compactación o el modelo no leyó los bloques, falla con un mensaje que lo diga.
- Si la compactación pierde datos con el modelo fijo, arreglar el resumen en `crates/mayo-agent/src/context.rs` y repetir las 3 corridas (lo que ya decía «Riesgos» del SPEC 01).
- Llavero real de Linux en el CI: una prueba de guardar, leer y borrar contra Secret Service, sin `MAYO_NO_KEYRING`, en el job `mayo-rust` de `ubuntu-latest`.
- Arreglar `shell::background::tests::detener_mata_el_proceso`, que falla de forma intermitente en Windows con carga. El arreglo va en `sh_kill`, no solo en el tiempo de espera del test.
- Poner al día los documentos: `ROADMAP.md` §2, `FASE5.md` (tabla de estado, fila «Fase 4 cerrada»), `VALIDACION.md` (filas «Fase 4 cerrada» y «Memoria del `Redactor`»), la fila R1 de `PARIDAD.md`, `specs/mayo/README.md` («Ya se puede empezar») y una nota en el SPEC 01 que remita a este.

**Fuera de alcance (para otros specs):**

- Probar Anthropic, Gemini u OpenAI con clave propia: siguen «sin verificar».
- Las cifras de N4 (D6): van con el SPEC 16.
- Medir si un modelo real repite lo ya escrito al continuar una respuesta cortada (riesgo del SPEC 02).
- Evals y benchmarks (bloque 7x).
- Cambios grandes en la compactación (otro algoritmo, memoria persistente): si el arreglo no cabe en el prompt del resumen y en `summary_notice`, se para y va a otro spec.
- Cambiar el estado o las casillas del SPEC 01: lo hace la persona dueña.

## Modelo de datos

Este spec no introduce estructuras nuevas. Solo agrega una prueba
(`crates/mayo-core/tests/keyring_real.rs`) y endurece una existente
(`crates/mayo/tests/live_agent.rs`).

## Plan de implementación

1. **La prueba de compactación siempre mide.** En `crates/mayo/tests/live_agent.rs`, `un_modelo_real_recuerda_tras_compactar`:
   - Cada turno de bloque tiene que haber llamado a `fs_read` sobre su `bloqueN.txt`. Si no, la prueba falla con «el modelo no leyó bloqueN.txt: la prueba no midió nada».
   - Agrandar los bloques lo justo para que seis lecturas pasen de la ventana de 16.000 tokens con margen.
   - Comprobar la compactación antes que la respuesta.

   Comprobar: `cargo test -p mayo --test live_agent` compila, y sin `MAYO_LIVE_AGENT_MODEL` dice SALTADO.

2. **Elegir el modelo fijo.** Correr `live.rs` por la cuenta con candidatos de `mayo models` que terminen en `:free`, en este orden: `google/gemma-4-31b-it:free` y luego `nvidia/nemotron-3-ultra-550b-a55b:free`. El primero que imprima `OK` y `1 passed` queda fijado. Anotar en `VALIDACION.md` el modelo, la fecha y la salida.
3. **Tres corridas de `live_agent.rs`** con `MAYO_LIVE_AGENT_MODEL=openrouter:<modelo fijado>`. Anotar en `VALIDACION.md` las dos pruebas por corrida (pasa o falla, cuántas compactaciones, la respuesta). Si «recordar» pasa 3 de 3, saltar el paso 4.
4. **Solo si «recordar» falla por perder datos:**
   - Guardar el resumen que produjo el modelo (`mayo sessions` o el store de la carpeta temporal) como caso de estudio en `VALIDACION.md`.
   - Ajustar `SUMMARY_SYSTEM` y/o `summary_notice` en `crates/mayo-agent/src/context.rs` para que conserven los datos exactos (códigos, puertos, rutas, reglas del usuario). Cada cambio lleva su prueba de unidad en `context.rs`.
   - Repetir las 3 corridas del paso 3.
5. **Llavero de Linux en el CI.**
   - Crear `crates/mayo-core/tests/keyring_real.rs`: una prueba `#[ignore]` que, con `Secrets::system` sin `MAYO_NO_KEYRING`, guarda una clave de prueba, la lee, la borra y comprueba que ya no está.
   - En `.github/workflows/ci.yml`, job `mayo-rust`, agregar un paso solo para `ubuntu-latest`: instala `gnome-keyring` y `dbus-x11`, y corre esa prueba con `--ignored` dentro de `dbus-run-session`, con el llavero desbloqueado y `MAYO_NO_KEYRING=0`.

   Comprobar: el paso pasa en el PR.

6. **`sh_kill` fiable en Windows.**
   - Reproducir la falla con carga (`cargo test -p mayo-tools` en paralelo varias veces) y anotar la causa.
   - Arreglar en `crates/mayo-tools/src/shell/` para que `sh_kill` espere a que el árbol de procesos termine de verdad, sin depender de un plazo fijo que PowerShell no alcanza.

   Comprobar: 20 corridas seguidas de `cargo test -p mayo-tools detener_mata_el_proceso` en verde en Windows con carga.

7. **Documentos al día.**
   - `ROADMAP.md` §2: fase 4 **hecha**, con la fecha y el modelo, o «no cerrada» y por qué, según el resultado.
   - `FASE5.md` y `VALIDACION.md`, filas «Fase 4 cerrada» y «Memoria del `Redactor`»: el estado real.
   - `PARIDAD.md`, fila R1.
   - `specs/mayo/README.md`: quitar «Ya se puede empezar: 01 … y 12» y anotar este spec.
   - SPEC 01: una línea bajo el encabezado que remita a este spec.

## Criterios de aceptación

- [x] `live.rs` imprime `OK` y `1 passed` con el modelo `:free` fijado por la cuenta, anotado en `VALIDACION.md` con fecha y salida.
- [x] `un_modelo_real_arregla_un_fallo_y_lo_comprueba` pasa 3 de 3 con ese mismo modelo.
- [x] `un_modelo_real_recuerda_tras_compactar` pasa 3 de 3 con ese mismo modelo, y cada corrida muestra al menos una compactación.
- [x] Una corrida en la que el modelo no lee un bloque o no hay compactación falla con un mensaje que lo dice (comprobado con un modelo simulado o leyendo la aserción).
- [x] Si se tocó `context.rs`: cada cambio tiene su prueba de unidad y `cargo test -p mayo-agent` pasa.
- [ ] El paso del llavero real pasa en `ubuntu-latest` en el CI del PR, sin `MAYO_NO_KEYRING`.
- [x] `detener_mata_el_proceso` pasa 20 de 20 en Windows con carga.
- [x] Ningún documento de `apps/mayo/docs/` ni `specs/mayo/README.md` dice «fase 4 pendiente» si la fase quedó cerrada, ni «hecha» si no.
- [ ] `cargo clippy --workspace --all-targets -- -D warnings`, `cargo fmt --check` y `cargo test --workspace` limpios; el job `mayo-rust` en verde en los tres sistemas.

## Decisiones

- **Sí:** un modelo `:free` fijo por la cuenta. No gasta dinero y, a diferencia de `openrouter/free`, siempre es el mismo modelo.
- **Sí:** se elige entre dos candidatos con `live.rs` antes de gastar corridas de `live_agent.rs`. Los modelos gratis cambian y a veces no soportan herramientas.
- **Sí:** si la compactación pierde datos, se arregla aquí. El criterio de la fase 4 es 3 de 3 y el SPEC 01 ya lo preveía.
- **Sí:** el llavero se prueba en el CI y no a mano. Así queda comprobado en cada PR.
- **Sí:** este spec toca `.github/workflows/ci.yml`, solo el job `mayo-rust`, que es del proyecto (el SPEC 01 ya lo hacía).
- **Sí:** spec nuevo en vez de reabrir el 01. Lo que un spec deja sin hacer va a otro spec (`AGENTS.md`).
- **No:** probar con clave propia (Anthropic u otros). La persona dueña eligió el modelo gratis; los adaptadores sin clave siguen «sin verificar».
- **No:** subir el tiempo de espera del test de `sh_kill` como único arreglo. Escondería la causa.

## Riesgos

- **Límites de los modelos gratis:** OpenRouter limita las llamadas por minuto de los `:free`. Si una corrida falla por un 429, se repite y se anota; no cuenta como fallo del agente.
- **Ningún candidato sirve:** si los dos fallan en `live.rs`, se prueba el siguiente `:free` de `mayo models` y se anota por qué se descartaron.
- **El arreglo del resumen no basta:** si tras ajustar el prompt sigue en 2 de 3, se para, se anota en `VALIDACION.md` y se propone un spec del bloque 3x. La fase 4 queda «no cerrada».
- **Secret Service en el runner:** `gnome-keyring` sin sesión gráfica puede necesitar desbloquear el llavero a mano en el script (`gnome-keyring-daemon --unlock`). Si el crate `keyring` no trae el backend de Linux activado, hay que activar su feature en `Cargo.toml`, y eso pasa por `scripts/check-age.mjs`.

## Qué no entra en este spec

- Proveedores con clave propia, cifras de N4, repetición al continuar, evals y benchmarks, y cambios de diseño de la compactación.
