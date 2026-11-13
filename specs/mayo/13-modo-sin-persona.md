# SPEC 13 — Modo sin persona: negaciones y código 4 (5.0, parte 4)

> **Estado:** Implementado
> **Proyecto:** mayo (apps/mayo)
> **Depende de:** SPEC 12
> **Fecha:** 2026-11-11
> **Objetivo:** Que `mayo -p` diga qué se negó por no haber una persona, lo distinga con el código de salida 4 y quede cerrada la subfase 5.0.

Diseño: `apps/mayo/docs/FASE5.md` §1.8 (modo sin persona, códigos de salida,
evento `exit`), D3, §8.1 puntos 6 y 11.

## Alcance

**Entra:**

- Cada negación a stderr: `mayo: negado <herramienta> <qué>: <motivo> [<reglas>]`; para red, el host y nunca la URL.
- Código de salida 4 cuando el turno terminó y hubo al menos una negación con causa `ApprovalRequired`, con su prioridad frente a 1, 2, 3 y 130.
- `--json`: evento `permission_denied` y línea final `exit`, también en los fallos de antes del motor y con `engine_lost`.
- Stdin nunca responde a un permiso; ninguna variable de entorno aprueba.
- Escenarios de punta a punta de `-p` por familia (lectura, escritura, red, destructivo).
- Cierre de 5.0: `VALIDACION.md`, `ARQUITECTURA.md`, `ROADMAP.md`.

**Fuera de alcance (para otros specs):**

- `Decision.cause` y `Decision.rules` (SPEC 12); aquí solo se consumen.
- Código 2 de las respuestas truncadas (SPEC 02).
- `--allow-tainted-create` u otra opción que permita más en `-p`: descartada (D3).

## Modelo de datos

- `crates/mayo-protocol/src/event.rs`: un evento de negación con los campos del JSON `permission_denied` de §1.8 (`call_id`, `tool`, motivo, causa, reglas).
- `crates/mayo/src/headless.rs`: cuenta de negaciones `ApprovalRequired`, tabla de prioridad de códigos y la línea `exit` (`type`, `code`, `reason`, `finish`…: formato de §1.8).
- Sin cambios en `mayo-store`.

## Plan de implementación

1. Evento de negación emitido por el motor en cada negación, con causa y reglas. Comprobar: tests de motor; la TUI lo ignora o lo pinta como hoy.
2. `headless.rs` sin `--json`: línea de stderr por negación. Comprobar: `behavior.rs`, sin URL completa en ningún caso.
3. Código 4 y su prioridad (`headless.rs`, `main.rs`). Comprobar: cada fila de A37 sin `--json`.
4. `--json`: `permission_denied` y `exit`, incluidos los caminos de `main.rs` anteriores al motor y `engine_lost`. Comprobar: cada fila de «Evento `exit`» de §1.8, también las que **no** lo emiten.
5. Escenarios A1 (completo), A32 y A37 en `crates/mayo/tests/behavior.rs`, en manual y auto, con `y` por stdin.
6. Cierre de 5.0: `VALIDACION.md` (lo no verificado y las limitaciones de §1.10 tal cual), `ARQUITECTURA.md`, `ROADMAP.md` (5.0 hecha), `CHANGELOG.md` (código nuevo), `README.md` de `apps/mayo` (tabla de códigos de salida).

## Criterios de aceptación

- [x] `mayo -p` tras `FakeExternal` que pide borrar: nada se borra, stderr lo explica y sale con 4 (A1).
- [x] Cada fila de la tabla de §1.8 da lo que dice en manual y en auto (A32). Las filas de red, en el motor con `FakeNet`: el binario aún no tiene herramientas de red (`VALIDACION.md`).
- [x] Solo hardline, solo N0, solo una regla «no» de la persona o solo `NeedsConfig` **no** dan 4 (A37). N0 y `NeedsConfig`, en el motor y en la tabla de códigos.
- [x] Negación + `StepLimit`, + `Stalled` y + Ctrl+C dan el código que fija la prioridad de §1.8 (A37). Ctrl+C de punta a punta solo en Unix, sin correr todavía en este equipo (lo corre el CI).
- [x] Una `y` por stdin no aprueba nada.
- [x] Con `--json`, stderr queda vacío salvo errores previos al motor, y la última línea es `exit` cuando §1.8 lo exige. `engine_lost`, con prueba de unidad.
- [x] §8.1 completo: sus 11 puntos marcados entre los SPEC 10–13, y `VALIDACION.md` lista lo no verificado de 5.0.

## Decisiones

- **Sí:** `-p` usa exactamente la misma `decide` que la TUI; la única diferencia es `interactive = false`.
- **Sí:** el 4 cuenta solo lo que una persona habría podido aprobar.
- **Sí (D10, provisional):** `NeedsConfig` sale 0, como dice §1.8. Un código propio (5) sigue abierto en `FASE5.md` §10; cambiarlo es una línea en `headless::exit_code`.

## Riesgos

- Código de salida nuevo: scripts que solo miran «distinto de 0» cambian de rama. CHANGELOG.
- El 2 sigue teniendo doble lectura (tope del turno y error de `clap`): no se toca aquí.

## Qué no entra en este spec

- Reglas nuevas de permisos; cambios en la TUI más allá de tolerar el evento.
