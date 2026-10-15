# Soporte

¿Necesitas ayuda con **May-O**? Elige el canal adecuado:

| Necesito…                        | Canal                                                                                           |
| -------------------------------- | ----------------------------------------------------------------------------------------------- |
| Hacer una pregunta o pedir ayuda | [GitHub Discussions](https://github.com/iangelmanuel/may-o/discussions)                         |
| Reportar un bug                  | [Abrir un issue](https://github.com/iangelmanuel/may-o/issues/new?template=bug_report.yml)      |
| Proponer una función             | [Abrir un issue](https://github.com/iangelmanuel/may-o/issues/new?template=feature_request.yml) |
| Reportar una vulnerabilidad      | Sigue la [política de seguridad](./SECURITY.md) — **nunca** en público                          |

## Antes de preguntar

1. Lee el [README](./README.md) y el de la app que usas (`apps/<proyecto>/README.md`), en especial la instalación y las variables de entorno.
2. Busca en los [issues](https://github.com/iangelmanuel/may-o/issues?q=is%3Aissue) y [discusiones](https://github.com/iangelmanuel/may-o/discussions) existentes.
3. Si corres el código, verifica la versión de Node.js que pide la app (`engines` en su `package.json`) y que ejecutaste `pnpm install` en la raíz.

## Problemas con modelos de IA

May-O utiliza modelos gratuitos de terceros o tus propias claves. Errores como límites de uso (`429`), saldo, caídas del servicio o cambios en los modelos disponibles suelen depender del proveedor y no del proyecto. Revisa la página de estado del proveedor y tu clave en May-O → Proveedores antes de reportar.

## Escritorio

- **Versión:** si usas el instalador, verifica que tienes la última (Configuración → Escritorio → Buscar actualizaciones).
- **No despierta o no entiende:** prueba el micrófono en Configuración → Escritorio, sube la sensibilidad en Configuración → Asistente, elige un modelo de transcripción más preciso y agrega tus palabras en «Palabras que debe entender».
- **Tarda en entender:** si tienes una tarjeta NVIDIA, activa «Usar la tarjeta gráfica».
- **Errores del motor de voz:** el modelo se descarga en `%APPDATA%\May-O\models`; borrarlo lo vuelve a descargar.

## Teléfono

- **No carga el chat ni los modelos:** el teléfono no llega a May-O Server. Usa `https://may-o-server.vercel.app`, o para un server local la IP de tu equipo en la red (no `localhost`, y el server con `HOST=0.0.0.0`) o `http://10.0.2.2:4000` en el emulador de Android.
- **No escucha:** el reconocimiento de voz necesita un development build (`npx expo run:android` o EAS); en Expo Go la app avisa en vez de escuchar.
- **Google no vuelve a la app:** el ida y vuelta lo hace May-O Server. En Supabase solo va el callback del servidor (`https://may-o-server.vercel.app/api/auth/callback`); el servidor devuelve a `mayo://auth/callback` (o `exp://` con Expo Go). Revisa que `EXPO_PUBLIC_API_URL` apunte al servidor correcto.

## Servidor

Verifica primero que `GET /api/health` responde.

| Síntoma                       | Qué revisar                                                                             |
| ----------------------------- | --------------------------------------------------------------------------------------- |
| El servidor no arranca        | El mensaje "Revisa el archivo .env": falta `SUPABASE_URL` o `SUPABASE_PUBLISHABLE_KEY`  |
| `401 Inicia sesión.`          | El cliente no manda `Authorization: Bearer <token>`, o el token venció                  |
| El escritorio no llega (CORS) | `ALLOWED_ORIGINS` debe incluir `http://127.0.0.1:47831`                                 |
| El teléfono no llega          | `HOST=0.0.0.0`, la misma red Wi-Fi y el firewall de Windows abierto para redes privadas |
| `429`                         | Los límites por minuto de `SITE.server.rateLimit`                                       |

## Terminal

- **Algo no anda:** `mayo doctor` dice qué está bien y qué falta; `mayo setup` vuelve a configurar.

## Tiempo de respuesta

Este es un proyecto mantenido en tiempo libre. Intentamos responder lo antes posible, pero no garantizamos tiempos de respuesta.
