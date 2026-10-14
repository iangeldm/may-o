# may-o-agent

El motor del agente de [May-O](https://may-o.vercel.app), separado de sus
caras (escritorio, voz y, más adelante, la terminal, Telegram y tu propio
servidor).

Es una librería, no una app: no tiene interfaz. La usan las caras de May-O
(hoy el escritorio; luego la terminal `mayo`, tu servidor y Telegram, cada uno
en su propio proyecto).

| Importa                 | Qué es                                                                                                               |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `@may-o/agent`          | El motor: bucle, herramientas, permisos, memoria, skills, trabajos programados y evals. Sin Next, React ni Electron. |
| `@may-o/agent/protocol` | El contrato con las caras: eventos, esquemas y el linter de skills. Corre también en el navegador.                   |

## Desarrollo

Requiere Node 22.13+ y pnpm 10+.

```bash
pnpm install
pnpm check && pnpm lint && pnpm test
pnpm eval   # repite las grabaciones del modelo, sin red ni costo
```

El escritorio (`../may-o-desktop`) usa estos paquetes desde la carpeta de al
lado: clona los dos repos en la misma carpeta. Ver `AGENTS.md`.

## Licencia

MIT
