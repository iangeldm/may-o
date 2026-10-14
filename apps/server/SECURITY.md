# Política de seguridad

La seguridad de **May-O Server** y de las personas que usan May-O es una prioridad. Agradecemos a quienes reportan vulnerabilidades de forma responsable.

## Versiones soportadas

El proyecto está en desarrollo temprano. Solo la última versión publicada recibe correcciones de seguridad.

| Versión      | Soportada          |
| ------------ | ------------------ |
| `main`       | :white_check_mark: |
| Última `0.x` | :white_check_mark: |
| Anteriores   | :x:                |

## Reportar una vulnerabilidad

> **No abras un issue, discusión ni pull request público para reportar vulnerabilidades.**

Usa uno de estos canales privados:

1. **Recomendado:** [GitHub Private Vulnerability Reporting](https://github.com/iangelmanuel/may-o-server/security/advisories/new).
2. **Correo electrónico:** [iangelmanuel02@gmail.com](mailto:iangelmanuel02@gmail.com) con el asunto `[SECURITY] May-O Server`.

Incluye, en la medida de lo posible:

- Tipo de vulnerabilidad (p. ej. acceso a datos de otra persona, exposición de claves, SSRF, bypass de la sesión o de los límites, inyección de prompts con impacto).
- Rutas o archivos afectados.
- Pasos detallados para reproducirla y prueba de concepto.
- Impacto potencial y posible mitigación.

## Qué esperar

| Etapa                                  | Plazo estimado |
| -------------------------------------- | -------------- |
| Confirmación de recepción              | 72 horas       |
| Evaluación inicial y severidad         | 7 días         |
| Corrección para severidad crítica/alta | 30 días        |

Te mantendremos informado durante el proceso. Una vez publicada la corrección, podemos darte crédito en el aviso de seguridad y en el [CHANGELOG](./CHANGELOG.md), si así lo deseas.

## Divulgación coordinada

Te pedimos no divulgar públicamente la vulnerabilidad hasta que se haya publicado una corrección o hayan pasado 90 días desde el reporte, lo que ocurra primero.

## Alcance

**Dentro del alcance:**

- Código de este repositorio.
- Leer o cambiar datos de otra persona (saltarse la sesión o RLS).
- Exposición de claves de proveedores de IA, tokens o secretos en respuestas o registros.
- Conexiones a la red interna del servidor (SSRF), por ejemplo con la herramienta de leer páginas.
- Saltarse la validación de entradas o los límites de peticiones.

**Fuera del alcance:**

- Vulnerabilidades en servicios de terceros (Supabase, proveedores de modelos de IA); repórtalas directamente a ellos.
- Respuestas incorrectas, sesgadas o "jailbreaks" de los modelos sin impacto de seguridad sobre el servidor.
- Ataques de denegación de servicio o pruebas automatizadas de alto volumen.
- Ingeniería social o ataques físicos.
- Problemas en dependencias ya reportados públicamente y sin exploit aplicable al proyecto.

## Cómo protege los datos

- Cada petición privada exige `Authorization: Bearer <token de Supabase>`, validado con Supabase.
- Todas las consultas usan el token de la persona: las políticas RLS limitan cada fila a su dueño. El servidor **nunca** usa la clave de servicio.
- Las claves de IA se leen solo en el servidor y nunca se devuelven (el perfil trae sus últimos 4 caracteres).
- Los registros tapan `Authorization`, cookies y claves.

## Buenas prácticas para colaboradores

- Nunca subas archivos `.env`, tokens ni claves de API al repositorio.
- No agregues `SUPABASE_SERVICE_ROLE_KEY` ni ninguna clave que salte RLS.
- Valida toda entrada con zod y no devuelvas detalles internos (stack, SQL) en las respuestas.
- Si expones accidentalmente una clave, **revócala de inmediato** en el proveedor; eliminarla del historial de Git no es suficiente.
