# Soporte

¿Necesitas ayuda con **May-O App**? Elige el canal adecuado:

| Necesito…                        | Canal                                                                                               |
| -------------------------------- | --------------------------------------------------------------------------------------------------- |
| Hacer una pregunta o pedir ayuda | [GitHub Discussions](https://github.com/iangelmanuel/may-o-app/discussions)                         |
| Reportar un bug                  | [Abrir un issue](https://github.com/iangelmanuel/may-o-app/issues/new?template=bug_report.yml)      |
| Proponer una función             | [Abrir un issue](https://github.com/iangelmanuel/may-o-app/issues/new?template=feature_request.yml) |
| Reportar una vulnerabilidad      | Sigue la [política de seguridad](./SECURITY.md) — **nunca** en público                              |

## Antes de preguntar

1. Lee el [README](./README.md), en especial la sección de instalación y variables de entorno.
2. Busca en los [issues](https://github.com/iangelmanuel/may-o-app/issues?q=is%3Aissue) y [discusiones](https://github.com/iangelmanuel/may-o-app/discussions) existentes.
3. Verifica que usas Node.js 20.9+, que ejecutaste `pnpm install` y que May-O Server se ve desde el teléfono (`EXPO_PUBLIC_API_URL`).

## Problemas comunes

- **No carga el chat ni los modelos:** el teléfono no llega a May-O Server. Usa `https://may-o-server.vercel.app`, o para un server local la IP de tu equipo en la red (no `localhost`, y el server con `HOST=0.0.0.0`) o `http://10.0.2.2:4000` en el emulador de Android.
- **No escucha:** el reconocimiento de voz necesita un development build (`npx expo run:android` o EAS); en Expo Go la app avisa en vez de escuchar.
- **Google no vuelve a la app:** el ida y vuelta lo hace May-O Server. En Supabase solo va el callback del servidor (`https://may-o-server.vercel.app/api/auth/callback`); el servidor devuelve a `mayo://auth/callback` (o `exp://` con Expo Go). Revisa que `EXPO_PUBLIC_API_URL` apunte al servidor correcto.

## Problemas con modelos de IA

May-O utiliza modelos gratuitos de terceros. Errores como límites de uso (`429`), caídas del servicio o cambios en los modelos disponibles suelen depender del proveedor y no del proyecto. Revisa la página de estado del proveedor antes de reportar.

## Tiempo de respuesta

Este es un proyecto mantenido en tiempo libre. Intentamos responder lo antes posible, pero no garantizamos tiempos de respuesta.
