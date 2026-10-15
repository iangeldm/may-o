# Guía de contribución: May-O App

Lo común a todo el monorepo (bugs, ramas, commits, pull requests y proveedores nuevos) está en la [guía de contribución](../../CONTRIBUTING.md) de la raíz. Aquí va solo lo propio del teléfono.

## Formas de contribuir

- Mejorar la experiencia en el teléfono (gestos, rendimiento, accesibilidad).
- Traer a la app funciones que ya existen en la web.

## Reportar bugs

Además de lo que pide la guía común, incluye:

- Teléfono, sistema (iOS o Android y su versión) y si usas Expo Go, un development build o la app instalada.
- Si corres el código: el May-O Server (`EXPO_PUBLIC_API_URL`) al que apunta la app.

## Configurar el entorno

Requisitos: Node.js **20.9+**, pnpm **11+**, un teléfono con [Expo Go](https://expo.dev/go) o un emulador, y May-O Server al alcance del teléfono (el de producción, `https://may-o-server.vercel.app`, o uno local con `HOST=0.0.0.0`). `pnpm sync:shared` copia la lógica compartida desde `../web`.

```bash
pnpm install   # en la raíz del monorepo
cd apps/mobile

# Configura las variables de entorno (EXPO_PUBLIC_API_URL = May-O Server visto desde el teléfono)
cp .env.example .env

# Inicia Expo y abre la app en Expo Go o en el emulador
pnpm start
```

## Antes del PR

```bash
pnpm check
pnpm lint
pnpm test
pnpm prettier:check
pnpm sync:check   # si tocaste la lógica copiada de la web
```

## Estilo de código

- **Estilos**: Tailwind CSS; las clases se ordenan automáticamente con Prettier.
- **Expo / React Native**: usa los componentes y APIs de Expo SDK 57 y Expo Router. Lo que solo existe en un development build (reconocimiento de voz) debe avisar en vez de fallar en Expo Go.
- **Lógica compartida**: lo que copia `pnpm sync:shared` desde la web no se edita aquí: se cambia en `../web` y se vuelve a copiar.
- **Secretos**: la app no tiene servidor propio; todo lo `EXPO_PUBLIC_*` queda dentro de la app. Las claves de IA nunca llegan al teléfono.
- Las reglas completas están en [AGENTS.md](./AGENTS.md).
