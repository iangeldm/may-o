/*
 * Los .md del agente (prompts, descripciones, skills oficiales) se importan
 * como texto: `import identity from "./identity.md"`. Turbopack lo usa en
 * next dev y next build (next.config.ts); Vitest tiene su propio plugin.
 */
module.exports = function markdownLoader(source) {
  return `export default ${JSON.stringify(source)}`
}
