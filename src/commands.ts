/*
 * El clasificador de comandos, sin Node: lo usan también las páginas (las
 * etiquetas de Work: «Ejecutando `npm test`…», por qué pide permiso).
 * Se importa desde la subruta @may-o/agent/commands.
 */
export { classifyCommand, type CommandRisk } from "./permissions/command-policy"
export { commandPrefix } from "./permissions/command-split"
