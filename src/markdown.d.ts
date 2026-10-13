// Los .md del motor se importan como texto (scripts/build.mjs, vitest.config.mts).
declare module "*.md" {
  const text: string
  export default text
}

/** La versión del package.json, puesta al compilar (scripts/build.mjs). */
declare const __MAYO_VERSION__: string
