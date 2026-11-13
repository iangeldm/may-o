# Cola de specs del teléfono (`apps/mobile`) — en orden

Specs que faltan escribir, en el orden en que se escriben. Cada entrada es el
texto que se pega para generarlo con `/spec`; al aprobarlo vive en
`specs/mobile/NN-slug.md` y entra en el índice (`specs/README.md`).

Antes de todas: la cuenta de expo.dev y `eas init` en `apps/mobile` (los
hace la persona dueña).

### [ ] 1. SPEC 01 — Sentry

```text
/spec mobile SPEC 01 — Sentry en el teléfono, filtrando datos personales.

Depende de: server/SPEC 01. Espera: el DSN del teléfono.
Entra: errores de JS y nativos; `beforeSend` con el filtro común; apagado si no hay DSN.
```

### [ ] 2. SPEC 02 — Notificaciones push

```text
/spec mobile SPEC 02 — Notificaciones push: permiso, token al server y abrir la conversación al tocar.

Depende de: server/SPEC 02.
Entra: pedir permiso en el momento justo (no al abrir la app); registrar y borrar el token al entrar y salir; tocar la notificación abre lo que la causó.
```

### [ ] 3. SPEC 03 — Actualizaciones con EAS Update

```text
/spec mobile SPEC 03 — EAS Update: canales de prueba y producción y cuándo aplicar una actualización.

Depende de: nada.
Entra: `expo-updates` configurado por perfil de build; aplicar al siguiente arranque, nunca a mitad de una conversación; cómo se publica en `apps/mobile/README.md`.
```
