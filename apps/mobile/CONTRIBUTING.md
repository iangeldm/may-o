# Guía de contribución

¡Gracias por tu interés en contribuir a **May-O App**, la app de May-O para iOS y Android! Esta guía explica cómo reportar problemas, proponer mejoras y enviar cambios.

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
- Mejorar la experiencia en el teléfono (gestos, rendimiento, accesibilidad).
- Traer a la app funciones que ya existen en la web.
- Corregir bugs o implementar issues abiertos (busca las etiquetas `good first issue` y `help wanted`).

## Reportar bugs

1. Busca en los [issues existentes](https://github.com/iangelmanuel/may-o/issues) para evitar duplicados.
2. Abre un issue con la plantilla **Reporte de bug** e incluye:
   - Pasos para reproducir el problema.
   - Comportamiento esperado y comportamiento actual.
   - Teléfono, sistema (iOS o Android y su versión) y si usas Expo Go, un development build o la app instalada.
   - Si corres el código: versión de Node.js y el May-O Server (`EXPO_PUBLIC_API_URL`) al que apunta la app.
   - Capturas o logs relevantes (**sin claves de API ni datos personales**).

> Las vulnerabilidades de seguridad **no** se reportan en issues públicos. Consulta [SECURITY.md](./SECURITY.md).

## Proponer funciones

Abre un issue con la plantilla **Solicitud de función** describiendo el problema que resuelve, la solución propuesta y las alternativas consideradas. Para cambios grandes, espera la discusión antes de empezar a programar.

## Configurar el entorno

Requisitos: Node.js **20.9+**, pnpm **11+**, un teléfono con [Expo Go](https://expo.dev/go) o un emulador, y [May-O Server](https://github.com/iangelmanuel/may-o) al alcance del teléfono (el de producción, `https://may-o-server.vercel.app`, o uno local con `HOST=0.0.0.0`). Junto a este repo debe estar `../web`: `pnpm sync:shared` copia de ahí la lógica compartida.

```bash
# 1. Haz fork del repositorio y clónalo
git clone https://github.com/<tu-usuario>/may-o.git
cd may-o

# 2. Agrega el repositorio original como upstream
git remote add upstream https://github.com/iangelmanuel/may-o.git

# 3. Instala dependencias
pnpm install   # en la raíz del monorepo
cd apps/mobile

# 4. Configura las variables de entorno (EXPO_PUBLIC_API_URL = May-O Server visto desde el teléfono)
cp .env.example .env

# 5. Inicia Expo y abre la app en Expo Go o en el emulador
pnpm start
```

## Flujo de trabajo

1. Sincroniza tu fork con `upstream/main`.
2. Crea una rama desde `main` siguiendo la [convención de ramas](#convención-de-ramas).
3. Haz commits pequeños y enfocados.
4. Antes de abrir el PR, verifica que todo pase localmente:

   ```bash
   pnpm check
   pnpm lint
   pnpm test
   pnpm prettier:check
   pnpm sync:check   # si tocaste la lógica copiada de la web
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

Usamos [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/):

```text
<tipo>(<ámbito opcional>): <descripción en imperativo>
```

Tipos permitidos: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.

Ejemplos:

```text
feat(chat): agregar streaming de respuestas
fix(images): corregir tamaño de previsualización en móvil
docs: documentar variables de entorno
```

Los cambios que rompen compatibilidad se marcan con `!` o con `BREAKING CHANGE:` en el cuerpo.

## Estilo de código

- **TypeScript estricto**: evita `any`; tipa props, retornos públicos y respuestas de APIs.
- **Formato**: Prettier es la fuente de verdad (sin punto y coma, comillas dobles, 80 columnas). Ejecuta `pnpm prettier` antes de hacer commit.
- **Imports**: se ordenan automáticamente; usa el alias `@/` para importar desde `src/`.
- **Estilos**: Tailwind CSS; las clases se ordenan automáticamente con Prettier.
- **Expo / React Native**: usa los componentes y APIs de Expo SDK 57 y Expo Router. Lo que solo existe en un development build (reconocimiento de voz) debe avisar en vez de fallar en Expo Go.
- **Lógica compartida**: lo que copia `pnpm sync:shared` desde la web no se edita aquí: se cambia en `../web` y se vuelve a copiar.
- **Secretos**: la app no tiene servidor propio; todo lo `EXPO_PUBLIC_*` queda dentro de la app. Las claves de IA nunca llegan al teléfono: las usa la web.
- Las reglas completas están en [AGENTS.md](./AGENTS.md).

## Pull requests

- Un PR debe resolver **un solo** problema o función.
- Enlaza el issue relacionado (`Closes #123`).
- Incluye capturas o videos si hay cambios visuales.
- Actualiza la documentación y la sección `[Unreleased]` del [CHANGELOG](./CHANGELOG.md) cuando aplique.
- El CI debe pasar antes de la revisión.
- Responde a los comentarios de revisión; los PR inactivos por más de 30 días pueden cerrarse.

## Integración de nuevos modelos o proveedores

Los modelos y proveedores viven en la web: proponlos en [May-O](https://github.com/iangelmanuel/may-o). La app los muestra sola.

---

¿Dudas? Revisa [SUPPORT.md](./SUPPORT.md) o abre una [discusión](https://github.com/iangelmanuel/may-o/discussions).
