## Descripción

<!-- ¿Qué cambia este PR y por qué? -->

Closes #

## Proyectos

- [ ] Web (`apps/web`)
- [ ] Escritorio (`apps/desktop`)
- [ ] Teléfono (`apps/mobile`)
- [ ] May-O Server (`apps/server`)
- [ ] CLI (`apps/cli`)
- [ ] Motor (`packages/agent`)
- [ ] Configuración compartida o CI

## Tipo de cambio

- [ ] 🐛 Corrección de bug
- [ ] ✨ Nueva funcionalidad
- [ ] 🤖 Nuevo modelo / proveedor de IA
- [ ] 🎙️ Asistente de voz / acciones del computador
- [ ] 💥 Cambio que rompe compatibilidad
- [ ] ♻️ Refactorización
- [ ] 📝 Documentación
- [ ] 🔧 Mantenimiento / configuración

## Capturas de pantalla

<!-- Si hay cambios visuales, agrega capturas o un video. -->

## Checklist

- [ ] Leí la guía de contribución (`CONTRIBUTING.md` de la raíz y, si existe, la de la app).
- [ ] `pnpm verify` (check, lint, test y prettier:check de todo) pasa en la raíz.
- [ ] `pnpm build` del proyecto se completa correctamente.
- [ ] Probé los cambios en la app (`pnpm dev:<proyecto>`).
- [ ] Escritorio: si agregué una acción del computador, está en `desktop-tools.ts` y `electron/actions.ts`, valida su entrada y lo peligroso pide permiso.
- [ ] Actualicé la documentación y el `CHANGELOG.md` si corresponde.
- [ ] No incluí claves de API, secretos ni archivos `.env` (en el escritorio, lo de `.env` va dentro del instalador).
