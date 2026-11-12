# SPEC 10 — Estado de seguridad y contenido externo (5.0, parte 1)

> **Estado:** Implementado
> **Proyecto:** mayo (apps/mayo)
> **Depende de:** —
> **Fecha:** 2026-11-11
> **Objetivo:** Que el motor sepa, recuerde y muestre cuándo el modelo vio contenido externo (`tainted`) o sensible (`exposed`), y que tras contenido externo nada que cambie algo corra sin aprobación.

Diseño: `apps/mayo/docs/FASE5.md` §1.1 (contenido externo), §1.3
(responsabilidades), §1.4 (estados), §1.5 (migración), §6.1 (escenarios).
Primera de las cuatro entregas de la subfase 5.0 (SPEC 10–13).

## Alcance

**Entra:**

- `Provenance` (`Local`/`External`) y `sensitive` en `ToolOutput`; las herramientas de hoy los declaran (`fs_read`/`fs_grep` fuera de la carpeta → externo; ruta con `ResolvedPath.sensitive` → sensible).
- Procedencia de cada archivo de spill, devuelta al leerlo.
- `ExternalMark` y `SensitiveMark` en `Part::ToolResult`; `AgentEvent::Tainted`, `Exposed`, `SecurityState`; `Command::Trust`, `Command::ReviewExposure`.
- Modelo de estados de §1.4 en el motor: encender, `/confiar`, `/exposicion`, cargar y reparar al abrir, `ctx_recall` de una conversación marcada.
- Migración del estado de seguridad y escritura conjunta (resultado + transición en una transacción).
- `Engine::gate` con `tainted` y `exposed` reales (hoy `tainted: false` fijo).
- Delimitar el contenido externo al construir la petición; la poda corta el contenido, no la envoltura; el resumen anota fuentes.
- Prompt (`crates/mayo-agent/src/prompt.rs`): cómo tratar el bloque externo.
- TUI: indicadores de contaminado/expuesto y diálogos de `/confiar` y `/exposicion`.
- `FakeExternal` (herramienta de prueba).

**Fuera de alcance (para otros specs):**

- Detector de secretos en texto y entorno de los hijos (SPEC 11). Aquí `exposed` solo se enciende por ruta sensible y por `ctx_recall`.
- `Action::Network` con destino, reglas N0–N6 y **llenar** `thread_hosts`/`thread_egress` (SPEC 12). Aquí solo se crean las tablas.
- Código 4 y stderr de `-p` (SPEC 13); aquí `-p` ya niega lo que preguntaría, como hoy.

## Modelo de datos

- `crates/mayo-store/src/lib.rs`: una migración con todo el esquema de §1.5 — columnas de `threads` (`tainted`, `tainted_source`, `tainted_at`, `trusted_upto_seq`, `exposed`, `exposed_source`, `exposed_at`, `reviewed_upto_seq`) y tablas `thread_hosts`, `thread_egress`, `thread_security_log`. Número = `MIGRATIONS.len() + 1` del día (la 4 si el SPEC 02 ya entró; si no, la 3).
- `crates/mayo-tools/src/lib.rs`: `enum Provenance { Local, External { source } }` y `sensitive: bool` en `ToolOutput`.
- `crates/mayo-protocol/src/message.rs`, `event.rs`, `command.rs` (nombres y campos: §1.3): las marcas, los tres eventos y los dos comandos (las marcas van en `messages.parts`, JSON, sin columna).
- `crates/mayo-agent/src/security.rs` (nuevo): el estado y sus transiciones, puro.

## Plan de implementación

1. Tipos en `mayo-protocol` y `mayo-tools`, con todas las herramientas de hoy en `Local` y sin `sensitive`. Comprobar: `cargo test --workspace` sin cambios de comportamiento.
2. Migración y API del store: leer el estado, y `guardar resultado + transición` en una transacción. Comprobar: ida y vuelta, abrir una base del esquema anterior, cada fila de «Si falla una escritura» (§1.4).
3. `security.rs`: transiciones T1–T10 de §1.4 y las prohibidas sin camino. Comprobar: tests de tabla.
4. Motor: `keep` guarda marcas y estado; `open_thread` carga y repara; `gate` recibe el estado real; `fs_read`/`fs_grep`/spill/`ctx_recall` declaran procedencia y sensibilidad. `FakeExternal`. Comprobar: A4, A18–A23 (parte de motor), A25.
5. Delimitación en `history` → `ModelRequest` (determinista), poda en `context.rs`, nota en el resumen y texto del prompt. Comprobar: una página no puede cerrar ni falsificar el bloque (criterio 5 de §8).
6. `Command::Trust`/`ReviewExposure` en el motor (rechazados sin persona) y TUI: indicadores y los dos diálogos. Comprobar: snapshots `insta`; A22.
7. Escenario de inyección directa en `crates/mayo/tests/behavior.rs` (A1, sin la parte del código 4). `apps/mayo/AGENTS.md` (regla nueva: todo resultado declara su procedencia) y `CHANGELOG.md`.

## Criterios de aceptación

- [x] `tainted: false` ya no está fijo en `engine.rs` (§8.1.8).
- [x] Tras un resultado de `FakeExternal`, una escritura pregunta en manual y en auto; persiste al cerrar y reabrir (§8.4).
- [x] T1–T10 de §1.4 con su traza en `thread_security_log`; A18–A23 verdes (§8.1.4).
- [x] A4 y A25 verdes; leer un spill de origen externo vuelve a ser externo.
- [x] La migración abre una base del esquema anterior sin perder mensajes (§8.1.7).
- [x] `/confiar` solo apaga `tainted`; `/exposicion` exige segunda confirmación; desde `-p` se rechazan.
- [x] La TUI muestra contaminado y expuesto (snapshots) (§8.1.10).
- [x] Las 12 herramientas y los 10 escenarios de la fase 4 siguen verdes sin cambiar expectativas; `clippy -D warnings`, `fmt` y `cargo test --workspace` en Windows y Linux.

## Decisiones

- **Sí:** el esquema completo de §1.5 en una sola migración, aunque las tablas de red se llenen en el SPEC 12; evita dos migraciones seguidas.
- **Sí:** el estado es del motor y persistente; el diseño del motor TS (`tools/external.ts`, en memoria) no se copia.
- **No:** `/confiar` desde `-p` ni por variable de entorno.

## Riesgos

- Escritura conjunta: hoy cada mensaje se guarda solo (`FASE5.md` §9, riesgo medio).
- La poda no debe romper la envoltura ni el caché de prompts (construcción determinista).
- Si el modelo obedece o no el bloque externo solo se mide con modelo real (SPEC 15); aquí queda «sin verificar» en `VALIDACION.md`.

## Qué no entra en este spec

- Ninguna herramienta de red ni petición real: todo se prueba con `FakeExternal` y `ScriptedProvider`.
