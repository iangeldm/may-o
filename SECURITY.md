# Política de seguridad

La seguridad de **May-O** y de las personas que lo usan es una prioridad. Agradecemos a quienes reportan vulnerabilidades de forma responsable.

Esta política cubre todo el monorepo: la web, el escritorio, el teléfono, el servidor, la terminal `mayo` y el motor del agente.

## Versiones soportadas

El proyecto está en desarrollo temprano. Solo la última versión publicada de cada app recibe correcciones de seguridad.

| Versión      | Soportada          |
| ------------ | ------------------ |
| `main`       | :white_check_mark: |
| Última `0.x` | :white_check_mark: |
| Anteriores   | :x:                |

## Reportar una vulnerabilidad

> **No abras un issue, discusión ni pull request público para reportar vulnerabilidades.**

Usa uno de estos canales privados:

1. **Recomendado:** [GitHub Private Vulnerability Reporting](https://github.com/iangelmanuel/may-o/security/advisories/new).
2. **Correo electrónico:** [iangelmanuel02@gmail.com](mailto:iangelmanuel02@gmail.com) con el asunto `[SECURITY] May-O <proyecto>` (por ejemplo, `[SECURITY] May-O Desktop`).

Incluye, en la medida de lo posible:

- El proyecto afectado (`apps/web`, `apps/desktop`, `apps/mobile`, `apps/server`, `apps/cli` o `packages/agent`).
- Tipo de vulnerabilidad (p. ej. XSS, exposición de claves, acceso a datos de otra persona, inyección de prompts con impacto, SSRF, bypass de límites o de permisos).
- Archivos, rutas o endpoints afectados.
- Pasos detallados para reproducirla y prueba de concepto.
- Impacto potencial y posible mitigación.

## Qué esperar

| Etapa                                  | Plazo estimado |
| -------------------------------------- | -------------- |
| Confirmación de recepción              | 72 horas       |
| Evaluación inicial y severidad         | 7 días         |
| Corrección para severidad crítica/alta | 30 días        |

Te mantendremos informado durante el proceso. Una vez publicada la corrección, podemos darte crédito en el aviso de seguridad y en el `CHANGELOG.md` del proyecto, si así lo deseas.

## Divulgación coordinada

Te pedimos no divulgar públicamente la vulnerabilidad hasta que se haya publicado una corrección o hayan pasado 90 días desde el reporte, lo que ocurra primero.

## Alcance

**Dentro del alcance, en todo el repositorio:**

- Exposición de claves de API, tokens o secretos a través de un cliente, una respuesta o un registro.
- Vulnerabilidades en las rutas de API y en el manejo de entradas del usuario.
- Contenido generado por la IA que se renderice de forma insegura (p. ej. HTML o Markdown sin sanitizar).

**Además, por proyecto:**

- **Servidor (`apps/server`):**
  - Leer o cambiar datos de otra persona (saltarse la sesión o RLS).
  - Conexiones a la red interna del servidor (SSRF), por ejemplo con la herramienta de leer páginas.
  - Saltarse la validación de entradas o los límites de peticiones.
- **Escritorio (`apps/desktop`):**
  - Acceso de la página o del navegador de Mayo a Node, a Electron o a IPC que no sea `window.mayoDesktop`.
  - Formas de que el agente (Work, «Mayo» por voz) borre, sobrescriba, ejecute o lea secretos sin pedir permiso, saltándose la tabla de `approval.ts`.
  - Que una página web o un archivo leído por el agente consiga que ejecute acciones en el equipo (inyección de prompts con impacto real).
  - Secretos dentro del instalador.
- **Teléfono (`apps/mobile`):**
  - Artefactos en el WebView que se rendericen de forma insegura.
  - Manejo de la sesión en el teléfono, enlaces profundos (`mayo://`) y vuelta de OAuth.
  - Datos sensibles guardados sin protección en el dispositivo.
- **Terminal y motor (`apps/cli`, `packages/agent`):**
  - Formas de que el agente ejecute, borre o sobrescriba sin pedir permiso.
  - Acceso a `mayo serve` o `mayo gateway` sin un token válido, o a los datos de otra persona del mismo servidor.

**Fuera del alcance:**

- Vulnerabilidades en servicios de terceros (Supabase, proveedores de modelos de IA); repórtalas directamente a ellos.
- Respuestas incorrectas, sesgadas o "jailbreaks" de los modelos sin impacto de seguridad sobre la aplicación.
- Ataques de denegación de servicio o pruebas automatizadas de alto volumen.
- Ingeniería social o ataques físicos.
- Problemas en dependencias ya reportados públicamente y sin exploit aplicable al proyecto.

## Cómo protege los datos el servidor

- Cada petición privada exige `Authorization: Bearer <token de Supabase>`, validado con Supabase.
- Todas las consultas usan el token de la persona: las políticas RLS limitan cada fila a su dueño. El servidor **nunca** usa la clave de servicio.
- Las claves de IA se guardan cifradas en Supabase Vault, se leen solo en el servidor y nunca se devuelven (el perfil trae sus últimos 4 caracteres).
- Los registros tapan `Authorization`, cookies y claves.

## Buenas prácticas para colaboradores

- Nunca subas archivos `.env`, tokens ni claves de API al repositorio.
- Las claves de proveedores de IA solo se usan en un servidor: nunca con el prefijo `NEXT_PUBLIC_` ni `EXPO_PUBLIC_`.
- Lo de `.env` del escritorio termina dentro del instalador y lo `EXPO_PUBLIC_*` dentro de la app: ahí solo van valores públicos.
- No agregues `SUPABASE_SERVICE_ROLE_KEY` ni ninguna clave que salte RLS.
- Las acciones del computador tienen lista blanca y validan su entrada otra vez en el proceso principal; el texto del modelo nunca se ejecuta tal cual.
- Valida toda entrada (zod en el servidor), sanitiza todo contenido generado antes de renderizarlo y no devuelvas detalles internos (stack, SQL) en las respuestas.
- Si expones accidentalmente una clave, **revócala de inmediato** en el proveedor; eliminarla del historial de Git no es suficiente.
