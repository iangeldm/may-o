// Vendoriza la Public Suffix List de un commit fijo (docs/SEGURIDAD.md §1.6,
// «Procedencia de la PSL»). mayo nunca baja la lista: ni en `cargo build` ni
// al correr. Esto se corre a mano al preparar una versión.
//
//   node scripts/update-psl.mjs --commit <sha>
//
// Descarga `public_suffix_list.dat` y `tests/test_psl.txt` de ese commit,
// rechaza un commit de menos de 14 días (regla de dependencias del monorepo
// aplicada a datos), comprueba los marcadores ICANN, escribe los dos archivos
// sin modificar en crates/mayo-permissions/data/, escribe PSL.md y regenera
// PSL_VERSION en net.rs. Después: revisar el diff de la sección ICANN
// (`git diff --word-diff`), `cargo test -p mayo-permissions` y anotar el
// cambio en CHANGELOG.md.
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const DAYS = 14
const REPO = "publicsuffix/list"
const root = new URL("..", import.meta.url)
const data = new URL("crates/mayo-permissions/data/", root)
const netRs = new URL("crates/mayo-permissions/src/net.rs", root)
// Sin datos de la persona en la petición: un nombre de cliente genérico.
const headers = { "User-Agent": "mayo-psl-update", Accept: "application/vnd.github+json" }

const commitAt = process.argv.indexOf("--commit")
const requested = commitAt === -1 ? undefined : process.argv[commitAt + 1]
if (!requested || !/^[0-9a-f]{7,40}$/.test(requested)) {
  console.error("uso: node scripts/update-psl.mjs --commit <sha>")
  process.exit(2)
}

async function get(url, json) {
  const response = await fetch(url, { headers })
  if (!response.ok) throw new Error(`${url} respondió ${response.status}`)
  return json ? response.json() : Buffer.from(await response.arrayBuffer())
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex")

const commit = await get(`https://api.github.com/repos/${REPO}/commits/${requested}`, true)
const sha = commit.sha
const committed = new Date(commit.commit.committer.date)
const ageDays = (Date.now() - committed.getTime()) / 86_400_000
if (ageDays < DAYS) {
  console.error(
    `el commit ${sha.slice(0, 12)} es del ${commit.commit.committer.date} ` +
      `(${ageDays.toFixed(1)} días): hace falta uno de ${DAYS} días o más`
  )
  process.exit(1)
}

const raw = (path) => `https://raw.githubusercontent.com/${REPO}/${sha}/${path}`
const listUrl = raw("public_suffix_list.dat")
const testsUrl = raw("tests/test_psl.txt")
const list = await get(listUrl, false)
const tests = await get(testsUrl, false)

const text = list.toString("utf8")
const begin = text.indexOf("===BEGIN ICANN DOMAINS===")
const end = text.indexOf("===END ICANN DOMAINS===")
if (begin === -1 || end === -1 || end < begin) {
  console.error("la lista no tiene los marcadores ICANN en orden: no se vendoriza")
  process.exit(1)
}
const listLicense = /mozilla\.org\/MPL\/2\.0/.test(text.slice(0, 600)) ? "MPL-2.0" : null
if (!listLicense) {
  console.error("la cabecera de la lista ya no dice MPL-2.0: revisar la licencia a mano")
  process.exit(1)
}
const testsHeader = tests.toString("utf8").split("\n").slice(0, 3).join("\n")
const testsLicense = /publicdomain\/zero/.test(testsHeader) ? "CC0-1.0 (dominio público)" : null
if (!testsLicense) {
  console.error("la cabecera de test_psl.txt cambió de licencia: revisar a mano\n" + testsHeader)
  process.exit(1)
}

const day = committed.toISOString().slice(0, 10)
const version = `${day}@${sha.slice(0, 12)}`
const today = new Date().toISOString().slice(0, 10)

writeFileSync(new URL("public_suffix_list.dat", data), list)
writeFileSync(new URL("test_psl.txt", data), tests)
writeFileSync(
  new URL("PSL.md", data),
  `# Public Suffix List vendorizada

Generado por \`scripts/update-psl.mjs\`; no se edita a mano. Procedimiento y
motivos: \`docs/SEGURIDAD.md\` §1.6, «Procedencia de la PSL».

| Campo | Valor |
| --- | --- |
| Versión (\`PSL_VERSION\`) | \`${version}\` |
| Repositorio | https://github.com/${REPO} |
| Commit | \`${sha}\` |
| Fecha del commit | ${commit.commit.committer.date} |
| Fecha de descarga | ${today} |

| Archivo | Origen | SHA-256 | Bytes | Licencia |
| --- | --- | --- | --- | --- |
| \`public_suffix_list.dat\` | ${listUrl} | \`${sha256(list)}\` | ${list.length} | ${listLicense} (cabecera del archivo) |
| \`test_psl.txt\` | ${testsUrl} | \`${sha256(tests)}\` | ${tests.length} | ${testsLicense} (cabecera del archivo) |

Los dos archivos son copias **íntegras y sin modificar** del original: su
SHA-256 se puede comprobar contra las URL de arriba (y lo comprueba
\`cargo test -p mayo-permissions\`). \`mayo\` lleva la lista entera en el
binario (\`include_str!\`) y solo lee lo que está entre
\`===BEGIN ICANN DOMAINS===\` y \`===END ICANN DOMAINS===\`; la sección privada
se ignora a propósito.
`
)

const source = readFileSync(netRs, "utf8")
const line = /pub const PSL_VERSION: &str = "[^"]*";/
if (!line.test(source)) {
  console.error("no encontré `pub const PSL_VERSION` en net.rs")
  process.exit(1)
}
writeFileSync(netRs, source.replace(line, `pub const PSL_VERSION: &str = "${version}";`))
const sums = `pub const PSL_SHA256: &str = "${sha256(list)}";`
writeFileSync(netRs, readFileSync(netRs, "utf8").replace(/pub const PSL_SHA256: &str = "[^"]*";/, sums))

console.log(`PSL ${version} vendorizada (${list.length} bytes).`)
console.log("Ahora: git diff --word-diff crates/mayo-permissions/data/public_suffix_list.dat")
console.log("       cargo test -p mayo-permissions")
console.log("       y una entrada en CHANGELOG.md con la versión vieja y la nueva.")
