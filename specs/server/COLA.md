# Cola de specs del server (`apps/server`) — en orden

Specs que faltan escribir, en el orden en que se escriben. Cada entrada es el
texto que se pega para generarlo con `/spec`; al aprobarlo vive en
`specs/server/NN-slug.md` y entra en el índice (`specs/README.md`).

### [ ] 1. SPEC 01 — Sentry y el filtro de datos personales

```text
/spec server SPEC 01 — Sentry en May-O Server y el filtro común de datos personales que usan las cuatro apps.

Depende de: nada. Espera: el DSN del server.
Entra: errores de Express con contexto de la ruta, nunca del cuerpo; la lista de lo que se filtra (correos, tokens, claves, contenido de chats y archivos) como contrato que copian web, escritorio y teléfono; apagado si no hay DSN.
```

### [ ] 2. SPEC 02 — Notificaciones push

```text
/spec server SPEC 02 — Registrar tokens de push del teléfono y enviar notificaciones (jobs terminados, recordatorios).

Depende de: nada. Lo usa mobile/SPEC 02.
Entra: tabla y migración de tokens por dispositivo con RLS; rutas para registrar y borrar; envío por el servicio de push de Expo; quién dispara cada notificación.
Fuera: correo y otros canales.
```
