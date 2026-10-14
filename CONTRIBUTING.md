# Guía de contribución

¡Gracias por tu interés en contribuir a **May-O**! Esta guía explica cómo reportar problemas, proponer mejoras y enviar cambios en cualquier parte del monorepo. Lo propio de cada app (entorno, estilo y extras) está en su `CONTRIBUTING.md` y en su `AGENTS.md`.

Al participar en este proyecto aceptas cumplir nuestro [Código de Conducta](./CODE_OF_CONDUCT.md).

## Tabla de contenidos

- [Formas de contribuir](#formas-de-contribuir)
- [Reportar bugs](#reportar-bugs)
- [Proponer funciones](#proponer-funciones)
- [Configurar el entorno](#configurar-el-entorno)
- [Flujo de trabajo](#flujo-de-trabajo)
- [Convención de ramas](#convención-de-ramas)
- [Convención de commits](#convención-de-commits)
- [Estilo de código](#estilo-de-código)
- [Pull requests](#pull-requests)
- [Integración de nuevos modelos o proveedores](#integración-de-nuevos-modelos-o-proveedores)

## Formas de contribuir

- Reportar errores.
- Proponer nuevas funciones o mejoras.
- Mejorar la documentación.
- Integrar nuevos proveedores o modelos gratuitos.
- Corregir bugs o implementar issues abiertos (busca las etiquetas `good first issue` y `help wanted`).

Cada app tiene además sus propias formas de ayudar:

| Proyecto                                         | Guía propia                                    |
| ------------------------------------------------ | ---------------------------------------------- |
| Web (`apps/web`)                                 | [CONTRIBUTING](./apps/web/CONTRIBUTING.md)     |
| Escritorio (`apps/desktop`)                      | [CONTRIBUTING](./apps/desktop/CONTRIBUTING.md) |
| Teléfono (`apps/mobile`)                         | [CONTRIBUTING](./apps/mobile/CONTRIBUTING.md)  |
| Servidor (`apps/server`)                         | [CONTRIBUTING](./apps/server/CONTRIBUTING.md)  |
| Terminal (`apps/cli`) y motor (`packages/agent`) | Su `README.md` y su `AGENTS.md`                |

## Reportar bugs

1. Busca en los [issues existentes](https://github.com/iangelmanuel/may-o/issues) para evitar duplicados.
2. Abre un issue con la plantilla **Reporte de bug** e incluye:
   - El proyecto afectado (web, escritorio, teléfono, servidor, terminal o motor).
   - Pasos para reproducir el problema.
   - Comportamiento esperado y comportamiento actual.
   - Versión de la app, sistema operativo y, si corres el código, versión de Node.js.
   - Lo que pide la guía de la app (por ejemplo, el registro del escritorio o la petición y la respuesta del servidor).
   - Capturas o logs relevantes (**sin tokens de sesión, claves de API ni datos personales**).

> Las vulnerabilidades de seguridad **no** se reportan en issues públicos. Consulta [SECURITY.md](./SECURITY.md).

## Proponer funciones

Abre un issue con la plantilla **Solicitud de función** describiendo el problema que resuelve, la solución propuesta y las alternativas consideradas. Para cambios grandes, espera la discusión antes de empezar a programar.

## Configurar el entorno

Requisitos: Node.js (la versión de `engines` de cada `package.json`) y pnpm **11+**.

```bash
# 1. Haz fork del repositorio y clónalo
git clone https://github.com/<tu-usuario>/may-o.git
cd may-o

# 2. Agrega el repositorio original como upstream
git remote add upstream https://github.com/iangelmanuel/may-o.git

# 3. Instala dependencias (una sola vez, en la raíz)
pnpm install

# 4. Sigue la guía de la app: su .env y cómo abrirla
pnpm dev:web   # o dev:desktop, dev:mobile, dev:server, dev:cli
```

## Flujo de trabajo

1. Sincroniza tu fork con `upstream/main`.
2. Crea una rama desde `main` siguiendo la [convención de ramas](#convención-de-ramas).
3. Haz commits pequeños y enfocados.
4. Antes de abrir el PR, verifica que todo pase localmente:

   ```bash
   pnpm verify   # check + lint + test + prettier:check de todo (Turbo)
   pnpm build
   ```

5. Abre un pull request hacia `main` completando la plantilla.

## Convención de ramas

| Prefijo     | Uso                                  | Ejemplo                     |
| ----------- | ------------------------------------ | --------------------------- |
| `feat/`     | Nueva funcionalidad                  | `feat/image-generation`     |
| `fix/`      | Corrección de errores                | `fix/chat-scroll`           |
| `docs/`     | Documentación                        | `docs/update-readme`        |
| `refactor/` | Refactorización sin cambio funcional | `refactor/provider-adapter` |
| `chore/`    | Mantenimiento, dependencias, config  | `chore/update-deps`         |

## Convención de commits

Usamos [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/), con el proyecto como ámbito cuando el cambio es de una sola app:

```text
<tipo>(<ámbito opcional>): <descripción en imperativo>
```

Tipos permitidos: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.

Ejemplos:

```text
feat(web): agregar streaming de respuestas
fix(desktop): corregir el tamaño de la píldora de voz
docs: documentar variables de entorno
```

Los cambios que rompen compatibilidad se marcan con `!` o con `BREAKING CHANGE:` en el cuerpo. En el servidor y en `@may-o/agent/protocol` esto importa especialmente: los clientes dependen de su contrato.

## Estilo de código

- **TypeScript estricto**: evita `any`; tipa props, retornos públicos y respuestas de APIs.
- **Formato**: Prettier es la fuente de verdad (sin punto y coma, comillas dobles, 80 columnas). Ejecuta `pnpm prettier` en la app antes de hacer commit.
- **Imports**: se ordenan automáticamente; usa el alias `@/` para importar desde `src/`.
- **Idioma**: los textos de la interfaz, los mensajes y los comentarios van en español y en "tú".
- **Secretos**: nunca en el cliente ni en el repositorio. Las reglas comunes están en [AGENTS.md](./AGENTS.md).

## Pull requests

- Un PR debe resolver **un solo** problema o función.
- Enlaza el issue relacionado (`Closes #123`).
- Incluye capturas o videos si hay cambios visuales.
- Actualiza la documentación y la sección `[Unreleased]` del `CHANGELOG.md` de cada proyecto que cambie (o el [CHANGELOG](./CHANGELOG.md) de la raíz si el cambio es del monorepo: CI, Turbo, configuración compartida).
- El CI debe pasar antes de la revisión.
- Responde a los comentarios de revisión; los PR inactivos por más de 30 días pueden cerrarse.

## Integración de nuevos modelos o proveedores

Los modelos y proveedores viven en la web (y el escritorio y el teléfono los muestran solos). Al proponer uno nuevo, verifica e indica en el PR:

- Que ofrezca un **plan gratuito** utilizable y sus límites (peticiones, tokens, tasa).
- Que sus **términos de servicio** permitan el uso en una aplicación de este tipo.
- Las capacidades soportadas (texto, imágenes, visión, etc.).
- Las nuevas variables de entorno necesarias, documentadas en `.env.example` y en el `README` de la app.

---

¿Dudas? Revisa [SUPPORT.md](./SUPPORT.md) o abre una [discusión](https://github.com/iangelmanuel/may-o/discussions).
