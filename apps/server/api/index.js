/*
 * Entrada de Vercel: la app ya compilada por `pnpm build` (tsup resuelve los
 * alias `@/` y junta todo en dist/index.js). Vercel no compila src/ directo:
 * dejaría los `@/…` y los imports sin extensión y la función no arrancaría.
 */
export { default } from "../dist/index.js"
