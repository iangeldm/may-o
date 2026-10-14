# Soporte

¿Necesitas ayuda con **May-O Desktop**? Elige el canal adecuado:

| Necesito…                        | Canal                                                                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Hacer una pregunta o pedir ayuda | [GitHub Discussions](https://github.com/iangelmanuel/may-o-desktop/discussions)                         |
| Reportar un bug                  | [Abrir un issue](https://github.com/iangelmanuel/may-o-desktop/issues/new?template=bug_report.yml)      |
| Proponer una función             | [Abrir un issue](https://github.com/iangelmanuel/may-o-desktop/issues/new?template=feature_request.yml) |
| Reportar una vulnerabilidad      | Sigue la [política de seguridad](./SECURITY.md) — **nunca** en público                                  |

## Antes de preguntar

1. Lee el [README](./README.md), en especial la sección de instalación y variables de entorno.
2. Busca en los [issues](https://github.com/iangelmanuel/may-o-desktop/issues?q=is%3Aissue) y [discusiones](https://github.com/iangelmanuel/may-o-desktop/discussions) existentes.
3. Si usas el instalador, verifica que tienes la última versión (Configuración → Escritorio → Buscar actualizaciones).
4. Si corres el código, verifica que usas Node.js 20.9+ y que ejecutaste `pnpm install`.

## Problemas con la voz

- **No despierta o no entiende:** prueba el micrófono en Configuración → Escritorio, sube la sensibilidad en Configuración → Asistente, elige un modelo de transcripción más preciso y agrega tus palabras en «Palabras que debe entender».
- **Tarda en entender:** si tienes una tarjeta NVIDIA, activa «Usar la tarjeta gráfica».
- **Errores del motor de voz:** el modelo se descarga en `%APPDATA%\May-O\models`; borrarlo lo vuelve a descargar.

## Problemas con modelos de IA

May-O utiliza modelos gratuitos de terceros. Errores como límites de uso (`429`), caídas del servicio o cambios en los modelos disponibles suelen depender del proveedor y no del proyecto. Revisa la página de estado del proveedor antes de reportar.

## Tiempo de respuesta

Este es un proyecto mantenido en tiempo libre. Intentamos responder lo antes posible, pero no garantizamos tiempos de respuesta.
