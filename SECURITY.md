# Política de seguridad

La seguridad de **May-O Desktop** y de sus usuarios es una prioridad. Agradecemos a quienes reportan vulnerabilidades de forma responsable.

## Versiones soportadas

El proyecto está en desarrollo temprano. Solo la última versión publicada recibe correcciones de seguridad.

| Versión      | Soportada          |
| ------------ | ------------------ |
| `master`     | :white_check_mark: |
| Última `0.x` | :white_check_mark: |
| Anteriores   | :x:                |

## Reportar una vulnerabilidad

> **No abras un issue, discusión ni pull request público para reportar vulnerabilidades.**

Usa uno de estos canales privados:

1. **Recomendado:** [GitHub Private Vulnerability Reporting](https://github.com/iangelmanuel/may-o-desktop/security/advisories/new).
2. **Correo electrónico:** [iangelmanuel02@gmail.com](mailto:iangelmanuel02@gmail.com) con el asunto `[SECURITY] May-O Desktop`.

Incluye, en la medida de lo posible:

- Tipo de vulnerabilidad (p. ej. XSS, exposición de claves, inyección de prompts que logre ejecutar acciones en el equipo, escapes del sandbox de Electron, SSRF, bypass de permisos del agente).
- Archivos, rutas o endpoints afectados.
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
- Exposición de claves de API o secretos a través del cliente.
- Vulnerabilidades en las rutas de API y en el manejo de entradas del usuario.
- Contenido generado por la IA que se renderice de forma insegura (p. ej. HTML o Markdown sin sanitizar).
- Acceso de la página o del navegador de Mayo a Node, a Electron o a IPC que no sea `window.mayoDesktop`.
- Formas de que el agente (Work, «Mayo» por voz) borre, sobrescriba, ejecute o lea secretos sin pedir permiso, saltándose la tabla de `approval.ts`.
- Que una página web o un archivo leído por el agente consiga que ejecute acciones en el equipo (inyección de prompts con impacto real).
- Secretos dentro del instalador.

**Fuera del alcance:**

- Vulnerabilidades en los servicios de terceros (proveedores de modelos de IA); repórtalas directamente a ellos.
- Respuestas incorrectas, sesgadas o "jailbreaks" de los modelos sin impacto de seguridad sobre la aplicación.
- Ataques de denegación de servicio o pruebas automatizadas de alto volumen.
- Ingeniería social o ataques físicos.
- Problemas en dependencias ya reportados públicamente y sin exploit aplicable al proyecto.

## Buenas prácticas para colaboradores

- Nunca subas archivos `.env` ni claves de API al repositorio.
- Todo lo de `.env` termina dentro del instalador: ahí solo van valores públicos.
- Las claves de proveedores de IA solo deben usarse en el servidor local, nunca en la página.
- Las acciones del computador tienen lista blanca y validan su entrada otra vez en el proceso principal; el texto del modelo nunca se ejecuta tal cual.
- Valida y sanitiza toda entrada del usuario y todo contenido generado antes de renderizarlo.
- Si expones accidentalmente una clave, **revócala de inmediato** en el proveedor; eliminarla del historial de Git no es suficiente.
