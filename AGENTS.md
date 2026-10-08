# May-O App (Expo)

La app de May-O para iOS y Android. Es hermana de `../may-o`
(la web en Next.js): misma funcionalidad, misma UI y el mismo backend
(Supabase + las rutas `/api` de la web). Todo lo que se ve en pantalla está en
español.

## Reglas del proyecto

- **La web manda.** El diseño sale de `../may-o/DESIGN.md` y
  `../may-o/src/styles/globals.css`; sus tokens están transcritos en
  `src/theme/`. Si cambia algo allá, se cambia aquí.
- **Código compartido = copia sincronizada.** `scripts/sync-shared.mjs` copia
  la lógica pura de la web (`config/site.ts`, `types/`, `libs/ai/`,
  `features/chat/libs/`…) a las mismas rutas de `src/`. Esos archivos empiezan
  con `// Copiado de may-o/src/...`: **no se editan aquí**. Se cambian en la web
  y se corre `pnpm sync:shared` (`pnpm sync:check` avisa si quedaron viejos).
- **Las acciones de la web son `features/*/api/*.ts` aquí**: mismos nombres,
  mismas consultas, mismos mensajes y el mismo `ActionResult`. Van contra
  Supabase directo (las políticas RLS limitan cada tabla a su dueño).
- **Lo que necesita secretos va a la web** con `apiFetch` (`src/libs/api.ts`),
  que manda `Authorization: Bearer <jwt>`: chat, títulos, lista de modelos y
  perfil (`/api/profile`). **Nunca se lee `provider_keys.api_key`** desde la
  app: las claves solo se escriben.
- **May-O Server (`../may-o-server`, Express) en pruebas:** si
  `EXPO_PUBLIC_API_URL` tiene valor, `apiUrl` manda allá las rutas que ya
  sirve (lista en `src/config/api.ts`: chat, batalla, título, voz, modelos,
  perfil y documentos de proyectos), con los mismos contratos. `/api/app/*` y
  `/api/mcp/*` siguen en la web. Vacía = todo a la web.
- **El escritorio no usa este código:** `../may-o-desktop` es Electron con una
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
src/libs/                supabase/ (cliente y sesión), api.ts
scripts/sync-shared.mjs  la copia de la lógica de la web
```

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. Before writing code that touches
an Expo, EAS or React Native API, read the `expo` major version in
`package.json` and check `https://docs.expo.dev/versions/v<major>.0.0/` (or
https://docs.expo.dev/llms.txt).

## Comandos

```bash
pnpm start             # servidor de desarrollo (la web debe correr: pnpm dev en ../may-o)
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
