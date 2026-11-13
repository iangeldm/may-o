# SPEC 01 — Cerrar la fase 4 con un modelo real

> **Estado:** Implementado
> **Proyecto:** mayo (apps/mayo)
> **Depende de:** —
> **Fecha:** 2026-11-11
> **Objetivo:** Demostrar con un proveedor real y con CI en tres sistemas que el motor de las fases 1–4 funciona, para poder construir encima.

> **Nota (2026-11-13):** lo que este spec dio por hecho sin probar (agente real 3 de 3 con un mismo modelo, llavero de Linux) se cumple en el [SPEC 03](03-cerrar-fase-4-de-verdad.md).

## Alcance

**Entra:**

- Correr `crates/mayo-providers/tests/live.rs` con al menos un proveedor real (`ROADMAP.md` §5).
- Correr `crates/mayo/tests/live_agent.rs` 3 veces con ese mismo proveedor.
- Probar un modelo **por la cuenta de May-O** (`mayo login` + `remote.rs`): cierra la fila «falta probarlo con un modelo real» de R1.
- Arreglar los desajustes de formato que aparezcan, cada uno con su test grabado.
- Primer CI verde del job `mayo-rust` en Windows, Linux y macOS.
- Llavero real en Linux (Secret Service), sin `MAYO_NO_KEYRING=1`.
- Anotar todo en `apps/mayo/docs/VALIDACION.md` y actualizar `ROADMAP.md` §1–§2.

**Fuera de alcance (para otros specs):**

- Cualquier función nueva del agente o de la TUI.
- La matriz completa de los tres proveedores: basta uno; los demás quedan «sin verificar».
- Respuestas truncadas (SPEC 02), aunque `live.rs` ya prueba la llamada cortada.

## Modelo de datos

Este spec no introduce estructuras nuevas.

## Plan de implementación

1. Clave solo en variables de entorno de la terminal, leída sin eco (`ROADMAP.md` §5). Correr un test de `live.rs` filtrado por nombre. Comprobar: la salida termina en `OK <proveedor>`; `SALTADO` no cuenta.
2. Por cada desajuste (SSE, `thoughtSignature`, tope de tokens): grabar la respuesta real como fixture en `crates/mayo-providers/tests/`, arreglar el adaptador (`anthropic.rs`, `google.rs` u `openai.rs`), repetir el paso 1.
3. Correr `live_agent.rs` 3 veces con `MAYO_LIVE_AGENT_MODEL`. Anotar cuántas pasan y la salida.
4. `mayo login`, elegir un modelo de la cuenta y completar un turno con herramientas (`mayo -p` en una carpeta temporal). Anotar modelo y resultado.
5. En una sesión Linux con Secret Service: `mayo providers set`, cerrar, `mayo doctor`. Anotar.
6. Push (lo hace la persona dueña). Revisar el job `mayo-rust` en los tres sistemas; arreglar lo que falle en macOS.
7. Actualizar `VALIDACION.md` (fecha, modelo, salidas, lo que sigue sin verificar), `ROADMAP.md` (fase 4 **hecha**) y la fila de R1 en `PARIDAD.md`.

## Criterios de aceptación

- [x] `live.rs` imprime `OK <proveedor>` y `1 passed` para al menos un proveedor.
- [x] `live_agent.rs` pasa 3 de 3 con ese proveedor.
- [x] Un turno con herramientas termina bien con un modelo de la cuenta.
- [x] El job `mayo-rust` pasa en Windows, Linux y macOS.
- [x] El llavero de Linux guarda y devuelve una clave sin `MAYO_NO_KEYRING`.
- [x] `VALIDACION.md` tiene fecha, modelo y salida de cada corrida, y lista lo no verificado.
- [x] `cargo clippy --workspace --all-targets -- -D warnings` y `cargo fmt --check` limpios.

## Decisiones

- **Sí:** cerrar con la cuenta de May-O si hay modelo disponible; evita gastar claves propias.
- **Sí:** un solo proveedor basta para cerrar; es el criterio de `ROADMAP.md` §2.
- **No:** bloquear el SPEC 02 ni los 10–14 por esto; ninguno usa un modelo real.

## Riesgos

- 2 de 3 en `live_agent.rs`: no se cierra. Se anota, se ajusta el prompt o la guarda que falló y se repiten las 3.
- macOS falla por algo que no se puede reproducir aquí: se arregla por CI, un cambio por corrida.

## Qué no entra en este spec

- Funciones nuevas, proveedores extra, benchmarks y evals (bloque 7x).
