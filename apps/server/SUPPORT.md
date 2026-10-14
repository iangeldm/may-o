# Soporte

¿Necesitas ayuda con **May-O Server**? Elige el canal adecuado:

| Necesito…                        | Canal                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Hacer una pregunta o pedir ayuda | [GitHub Discussions](https://github.com/iangelmanuel/may-o-server/discussions)                         |
| Reportar un bug                  | [Abrir un issue](https://github.com/iangelmanuel/may-o-server/issues/new?template=bug_report.yml)      |
| Proponer una función             | [Abrir un issue](https://github.com/iangelmanuel/may-o-server/issues/new?template=feature_request.yml) |
| Reportar una vulnerabilidad      | Sigue la [política de seguridad](./SECURITY.md) — **nunca** en público                                 |

## Antes de preguntar

1. Lee el [README](./README.md), en especial la sección de instalación y variables de entorno.
2. Busca en los [issues](https://github.com/iangelmanuel/may-o-server/issues?q=is%3Aissue) y [discusiones](https://github.com/iangelmanuel/may-o-server/discussions) existentes.
3. Verifica que usas Node.js 22.9+, que ejecutaste `pnpm install` y que `GET /api/health` responde.

## Problemas frecuentes

| Síntoma                             | Qué revisar                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------- |
| El servidor no arranca              | El mensaje "Revisa el archivo .env": falta `SUPABASE_URL` o `SUPABASE_PUBLISHABLE_KEY`            |
| `401 Inicia sesión.`                | El cliente no manda `Authorization: Bearer <token>`, o el token venció                            |
| El escritorio no llega (CORS)       | `ALLOWED_ORIGINS` debe incluir `http://127.0.0.1:47831`                                           |
| El teléfono no llega                | `HOST=0.0.0.0`, la misma red Wi-Fi y el firewall de Windows abierto para redes privadas           |
| `429`                               | Los límites por minuto de `SITE.server.rateLimit`                                                 |
| Errores del modelo (límites, saldo) | Suelen depender del proveedor de IA: revisa su página de estado y tu clave en May-O → Proveedores |

## Tiempo de respuesta

Este es un proyecto mantenido en tiempo libre. Intentamos responder lo antes posible, pero no garantizamos tiempos de respuesta.
