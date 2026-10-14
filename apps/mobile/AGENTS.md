# May-O App (Expo)

La app de May-O para iOS y Android. Es hermana de `../web`
(la web en Next.js): misma funcionalidad, misma UI y el mismo backend,
May-O Server (`../server`, producción `https://may-o-server.vercel.app`).
Todo lo que se ve en pantalla está en español.

## Sistema May-O

Cuatro repos, un solo backend:

| Repo               | Qué es                                                                                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `../server`        | Express (`https://may-o-server.vercel.app`). **El único backend**: cuenta, sesión, datos, modelos, voz, conectores (guarda sus secretos). Solo él habla con Supabase. |
| `../web`           | La web en Next.js (`https://may-o.vercel.app`). Cliente.                                                                                                              |
| `../desktop`       | Electron con una copia de la web. Cliente.                                                                                                                            |
| `may-o-app` (este) | Expo / React Native para iOS y Android. Cliente.                                                                                                                      |

Los clientes no guardan secretos: llaman a las rutas `/api` del servidor con
`Authorization: Bearer <token>`. Supabase solo conoce el callback del servidor
(`https://may-o-server.vercel.app/api/auth/callback`); el servidor devuelve a
la app por `mayo://` (o `exp://` en Expo Go).

## Reglas del proyecto

- **La web manda.** El diseño sale de `../web/DESIGN.md` y
  `../web/src/styles/globals.css`; sus tokens están transcritos en
  `src/theme/`. Si cambia algo allá, se cambia aquí.
- **Código compartido = copia sincronizada.** `scripts/sync-shared.mjs` copia
  la lógica pura de la web (`config/site.ts`, `types/`, `libs/ai/`,
  `features/chat/libs/`…) a las mismas rutas de `src/`. Esos archivos empiezan
  con `// Copiado de may-o/src/...`: **no se editan aquí**. Se cambian en la web
  y se corre `pnpm sync:shared` (`pnpm sync:check` avisa si quedaron viejos).
- **Las acciones de la web son `features/*/api/*.ts` aquí** (agrupadas por
  recurso: `chats.ts`, `projects.ts`, `voices.ts`…): mismos nombres, mismas
  rutas del servidor, mismos mensajes, el mismo `ActionResult` y el mismo
  patrón (lecturas `.catch(() => [] | null)`, escrituras `.catch(apiError)`).
  Nada de `fetch` suelto en pantallas ni hooks: llaman a esas funciones.
- **May-O Server (`../server`, Express) es el backend:** cada función de
  `features/*/api/*.ts` llama a sus rutas con `api` (`src/libs/api/index.ts`:
  `api.get/post/put/patch/delete`, hecho con `createApi` de
  `src/libs/api/create-api.ts`, copia sincronizada de la web, la misma carpeta
  `libs/api/` que allá) y `Authorization: Bearer <jwt>` (`apiHeaders`); lo que
  llega en streaming (chat, batalla, títulos, voz) usa `apiFetch` (o
  `apiUrl`). `EXPO_PUBLIC_API_URL` es obligatoria (`readApiUrl` de
  `create-api.ts`). La sesión también
  viene del servidor (`/api/auth/*`): se guarda en el teléfono
  (`src/libs/session.ts`, `getAccessToken` la renueva) y `SessionProvider`
  (`src/libs/session-provider.tsx`) avisa al marco. La app no usa Supabase. **Nunca se lee
  `provider_keys.api_key`**: las claves solo se escriben, en el servidor.
- **El escritorio no usa este código:** `../desktop` es Electron con una
  copia de la web. Aquí se prefiere JS puro, `react-native-svg` y `Animated`
  de React Native (nada de Reanimated ni Skia) para que la web de Expo siga
  funcionando.
- Estilos con `StyleSheet` y `useTheme()` (sin NativeWind). Íconos de
  `lucide-react-native` con `<Icon>` (`src/components/ui/icon.tsx`).
- Enlaces con forma de botón o fila: `<LinkButton href>`
  (`src/components/ui/link-button.tsx`). **Nunca `<Link asChild>` con un
  Pressable cuyo `style` es función**: el Slot de expo-router lo descarta.
- **Teléfono primero, adaptado (PRODUCT.md → Platform: adaptive).** La app no
  copia la web; en ventana angosta (`useCompact()`, < 768):
  - Diálogos y menús son hojas que suben (`Dialog` y `Menu` lo hacen solos;
    `Sheet` en `src/components/ui/sheet.tsx`). Lo que abre otra hoja desde un
    menú espera a `onClosed` (iOS no presenta dos modales a la vez).
  - Configuración es pantalla completa con lista y secciones
    (`settings-screen.tsx`).
  - Toques de `TOUCH` (44 iOS / 48 Android) como mínimo: `minHeight`, nunca
    `height` fija (el texto crece con Ajustes). `ripple()` para la onda de
    Android. `haptic()` en acciones clave.
  - `KEYBOARD_BEHAVIOR` en todo `KeyboardAvoidingView` (Android es borde a
    borde) y `useReducedMotion()` en toda animación.
    Todo en `src/theme/platform.ts`.
- Textos con `<Text variant tone>` (`src/components/ui/text.tsx`): la escala de
  DESIGN.md.

## Estructura

```
index.ts                 entrada: polyfills y luego expo-router
src/app/                 rutas (las mismas que la web: /signin, /chat/[id]…)
src/theme/               tokens, tipografía y tema (Sistema / Claro / Oscuro)
src/components/          piezas compartidas (ui/, orbe, markdown, diálogos)
src/features/<x>/        api/ (las acciones), components/, sections/, hooks/
src/libs/                api/ (index.ts + create-api.ts: May-O Server, como en la web), session.ts (la sesión)
scripts/sync-shared.mjs  la copia de la lógica de la web
```

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. Before writing code that touches
an Expo, EAS or React Native API, read the `expo` major version in
`package.json` and check `https://docs.expo.dev/versions/v<major>.0.0/` (or
https://docs.expo.dev/llms.txt).

## Comandos

`pnpm install` va en la raíz del monorepo (ver el `AGENTS.md` de la raíz); los scripts de abajo corren dentro de `apps/mobile` (o `pnpm dev:mobile` desde la raíz).

```bash
pnpm start             # servidor de desarrollo (May-O Server al alcance del teléfono: EXPO_PUBLIC_API_URL)
pnpm check             # tsc --noEmit
pnpm lint              # expo lint
pnpm test              # vitest (los tests copiados de la web)
pnpm sync:shared       # copiar otra vez la lógica de la web
npx expo install <pkg> # SIEMPRE en vez de pnpm add para paquetes nativos
```

Correr `check`, `lint` y `test` antes de dar algo por terminado.

## Reglas de Expo

- `ios/` y `android/` se generan (CNG): no se editan a mano; se configura en
  `app.json` y plugins.
- Expo Go solo trae sus módulos. Con un paquete nativo nuevo hace falta un
  development build (`npx expo run:android` o `eas build --profile development`).
