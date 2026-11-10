// Regla del monorepo: ninguna dependencia publicada hace menos de 2 semanas.
// Cargo no la aplica solo, así que esto revisa cada paquete del Cargo.lock
// contra crates.io (una petición por segundo, como pide su política).
//
//   node scripts/check-age.mjs                 # lista los que son demasiado nuevos
//   node scripts/check-age.mjs --fix           # además los baja a la última versión con edad
//   node scripts/check-age.mjs --only a,b      # solo esos paquetes
//
// Sale con 1 si queda alguno demasiado nuevo.
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"

const DAYS = 14
const fix = process.argv.includes("--fix")
const onlyAt = process.argv.indexOf("--only")
const only = onlyAt === -1 ? null : new Set(process.argv[onlyAt + 1].split(","))
const root = new URL("..", import.meta.url)
const cutoff = Date.now() - DAYS * 86_400_000
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function lockPackages() {
  const lock = readFileSync(new URL("Cargo.lock", root), "utf8")
  return [...lock.matchAll(/\[\[package\]\]\nname = "([^"]+)"\nversion = "([^"]+)"\nsource = "registry/g)]
    .map(([, name, version]) => ({ name, version }))
    .filter(({ name }) => !only || only.has(name))
}

async function crate(name) {
  const response = await fetch(`https://crates.io/api/v1/crates/${name}`, {
    headers: { "User-Agent": "cargo-lock-age-check" }
  })
  await sleep(1000)
  if (!response.ok) throw new Error(`crates.io respondió ${response.status}`)
  return (await response.json()).versions
}

/** "1.2.3" y "1.9.0" son compatibles; "0.2.x" solo con "0.2.y". */
function compatible(a, b) {
  const [aMajor, aMinor] = a.split(".")
  const [bMajor, bMinor] = b.split(".")
  return aMajor === bMajor && (aMajor !== "0" || aMinor === bMinor)
}

const tooNew = []
const packages = lockPackages()
for (const [index, { name, version }] of packages.entries()) {
  try {
    const versions = await crate(name)
    const current = versions.find((item) => item.num === version)
    if (current && new Date(current.created_at).getTime() > cutoff) {
      const date = current.created_at.slice(0, 10)
      const older = versions.find(
        (item) =>
          !item.yanked &&
          !item.num.includes("-") &&
          compatible(item.num, version) &&
          new Date(item.created_at).getTime() <= cutoff
      )
      let fixed = false
      if (fix && older) {
        try {
          execFileSync("cargo", ["update", "-p", `${name}@${version}`, "--precise", older.num], {
            cwd: root,
            stdio: "pipe"
          })
          fixed = true
          console.log(`${name} ${version} (${date}) → ${older.num}`)
        } catch (error) {
          console.log(`${name} ${version}: no pude bajarlo a ${older.num}: ${String(error.stderr).trim().split("\n").at(-1)}`)
        }
      }
      if (!fixed) tooNew.push(`${name} ${version} (${date})${older ? ` · candidata ${older.num}` : " · sin versión compatible con edad"}`)
    }
  } catch (error) {
    console.error(`${name} ${version}: ${error.message}`)
  }
  if ((index + 1) % 50 === 0) console.error(`… ${index + 1}/${packages.length}`)
}

console.log(`${packages.length} paquetes revisados.`)
if (tooNew.length) {
  console.log(`Publicados hace menos de ${DAYS} días:\n  ${tooNew.join("\n  ")}`)
  process.exit(1)
}
console.log(`Ninguno publicado hace menos de ${DAYS} días.`)
