# Avisos de terceros

May-O es MIT (`LICENSE`). Algunas piezas vienen de otros proyectos de código
abierto o se inspiran en ellos; cada archivo afectado lo dice en su primera
línea. Este archivo reúne esos avisos, como piden sus licencias.

Otros avisos viven junto a lo que cubren:

- `apps/mayo/THIRD_PARTY_NOTICES.md`: la Public Suffix List (MPL-2.0).
- Sección «Licencias» del `README.md` de `apps/desktop`, `apps/web` y
  `apps/mobile`: logos de proveedores, fuentes, whisper.cpp y modelos de voz.

## opencode

- Proyecto: <https://github.com/sst/opencode>
- Licencia: MIT
- Qué se usa: el modelo de reglas de permisos, los reintentos, la edición
  tolerante (reemplazos) y la plantilla de compactación (adaptados); el
  bucle por pasos, el cliente LSP, la reparación de llamadas, los
  subagentes, las instantáneas, el truncado de resultados y el prefijo de
  «Sí, siempre» (ideas).
- Dónde: `packages/agent/src/permissions/rules.ts`,
  `packages/agent/src/permissions/command-split.ts`,
  `packages/agent/src/session/{retry,compaction,loop,repair,subagent}.ts`,
  `packages/agent/src/tools/fs/replacers.ts`,
  `packages/agent/src/tools/truncate.ts`,
  `packages/agent/src/lsp/client.ts`,
  `packages/agent/src/snapshot/git-snapshot.ts`,
  `packages/agent/src/prompt/build.ts`; en Rust,
  `apps/mayo/crates/mayo-permissions/src/{rules,split}.rs` (portados de los
  anteriores).

```text
MIT License

Copyright (c) 2025 opencode

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## hermes-agent

- Proyecto: <https://github.com/NousResearch/hermes-agent>
- Licencia: MIT
- Qué se usa: los patrones de amenazas (adaptados); la lista de lo que nunca
  se hace, la redacción de secretos, la revisión inteligente de
  aprobaciones, las guardas del bucle, la memoria y su revisión, los
  trabajos programados, el traspaso al compactar, el entorno de los
  procesos hijos y el puente de búsqueda de herramientas (ideas).
- Dónde: `packages/agent/src/prompt/scan.ts`,
  `packages/agent/src/permissions/{hardline,redact,smart-review}.ts`,
  `packages/agent/src/session/{guards,loop,compaction}.ts`,
  `packages/agent/src/memory/{memory-store,review}.ts`,
  `packages/agent/src/jobs/{jobs,runner}.ts`,
  `packages/agent/src/tools/{registry,truncate}.ts`,
  `packages/agent/src/tools/shell/shell.ts`,
  `packages/agent/src/snapshot/git-snapshot.ts`,
  `apps/server/src/libs/skills/hub/scan.ts`; en Rust,
  `apps/mayo/crates/mayo-permissions/src/hardline.rs` (portado del
  anterior).

```text
MIT License

Copyright (c) 2025 Nous Research

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Codex (formato de parches)

- Proyecto: <https://github.com/openai/codex>
- Licencia: Apache-2.0 (© OpenAI)
- Qué se usa: el formato de `apply_patch` (`codex-rs/apply-patch`), para los
  modelos entrenados con él. El código que lo lee y lo aplica es propio.
- Dónde: `packages/agent/src/tools/fs/patch.ts`.
- Licencia completa: <https://www.apache.org/licenses/LICENSE-2.0>
