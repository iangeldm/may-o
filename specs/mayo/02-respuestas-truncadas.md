# SPEC 02 — Respuestas truncadas por el tope de salida

> **Estado:** Implementado
> **Proyecto:** mayo (apps/mayo)
> **Depende de:** —
> **Fecha:** 2026-11-11
> **Objetivo:** Que una respuesta cortada por `max_output_tokens` continúe sola, se pueda reanudar y no salga con éxito falso en `mayo -p`.

Diseño completo: `apps/mayo/docs/TRUNCADO.md` (§2 propuesta, §3 pruebas
T1–T11). Este spec lo ordena; no lo repite.

## Alcance

**Entra:**

- Continuación automática de texto cortado sin llamadas, con tope `max_continuations` (por defecto 2; 0 lo apaga).
- Continuación distinta cuando todo el tope se fue en razonamiento.
- Tope de 2 respuestas seguidas con una llamada cortada → `Truncated` con un error que dice qué subir o cómo partir.
- `Truncated` reanudable: `/resume` y `mayo -c` tras reabrir.
- `messages.stop_reason` (migración).
- `mayo -p`: código de salida 2 y aviso con `mayo -c -p "sigue"`.

**Fuera de alcance (para otros specs):**

- Pegar una llamada a herramienta partida (no se hace: `TRUNCADO.md` §2).
- Paginar páginas largas de `web_fetch` (su propio spec).
- El código 4 de negaciones (SPEC 13).

## Modelo de datos

- `crates/mayo-core/src/config.rs`: `max_continuations: u8` (persona; **no** entra en `PROJECT_KEYS`).
- `crates/mayo-store/src/lib.rs`: migración `ALTER TABLE messages ADD COLUMN stop_reason TEXT;` (nula en los mensajes viejos). Número = `MIGRATIONS.len() + 1` el día que se implemente: hoy la **3**. Si el SPEC 10 llegó antes, la 4; se corrigen `TRUNCADO.md` y `SEGURIDAD.md` §1.5 en el mismo cambio.
- `crates/mayo-protocol/src/event.rs`: `FinishReason::is_resumable` incluye `Truncated`.
- Dos notas nuevas (`Part::Notice`) junto a la de reanudar (`crates/mayo-agent/src/prompt.rs`): continuación y «responde ya».

## Plan de implementación

1. Migración de `stop_reason` y guardarlo al escribir cada mensaje del asistente. Comprobar: T8 (`cargo test -p mayo-store`).
2. `max_continuations` en la configuración de la persona. Comprobar: T10 (`cargo test -p mayo-core`).
3. Continuación automática de texto en `crates/mayo-agent/src/engine.rs` (cuenta como paso). Comprobar: T1–T4.
4. Solo razonamiento cortado y tope de llamadas cortadas seguidas (`engine.rs`, `tools.rs`). Comprobar: T5, T6.
5. Reanudar: `is_resumable`, `resumable` acepta `stop_reason = max_tokens`; la TUI (`crates/mayo-tui/src/app.rs`) pinta las continuaciones seguidas. Comprobar: T7 y el snapshot.
6. `crates/mayo/src/headless.rs`: código 2 y aviso. Escenarios en `crates/mayo/tests/behavior.rs`. Comprobar: T5, T7, T9.
7. `CHANGELOG.md` (`### Changed`: el 0 pasa a 2), `TRUNCADO.md` («Solo especificación» → implementado), `apps/mayo/AGENTS.md`.

## Criterios de aceptación

- [x] T1–T10 de `TRUNCADO.md` §3 pasan en Windows y Linux.
- [x] `mayo -p` con una respuesta cortada y continuaciones agotadas sale con código 2.
- [x] Tras cerrar y reabrir, `mayo -c` continúa una respuesta cortada.
- [x] Ningún mensaje guardado se reescribe ni se borra (regla 11 de `apps/mayo/AGENTS.md`).
- [x] Los 10 escenarios de la fase 4 siguen verdes sin cambiar sus expectativas.
- [x] T11 (`live.rs` con un proveedor real) corrido, o anotado «sin verificar» en `VALIDACION.md` si el SPEC 01 no está cerrado.

## Decisiones

- **Sí:** antes del bloque 1x; es pequeño, no depende de nada y `-p` deja de mentir a los scripts.
- **Sí:** el tope lo pone solo la persona; un proyecto no puede subirlo (cuesta dinero).
- **No:** continuar una llamada a medias; no hay forma fiable de pegar JSON partido entre proveedores.

## Riesgos

- Cambio incompatible del código de salida (0 → 2): va en el CHANGELOG.
- El modelo repite lo ya escrito al continuar: solo se mide con modelo real (T11).

## Qué no entra en este spec

- Cambios en `--json` (ya da `reason = "truncated"`).
- Subir el tope por defecto de ningún adaptador.
