# Notas de terceros

`mayo` lleva dentro del binario estos datos de terceros. El código de
`mayo` es MIT (`LICENSE` en la raíz del monorepo); estos archivos conservan
su propia licencia y su cabecera.

Las dependencias de Rust (crates) tienen sus licencias en el registro de
crates.io y en `Cargo.lock`; esta nota cubre solo los **datos vendorizados**.

## Public Suffix List

- **Qué es:** la lista de sufijos públicos (`com`, `co.uk`, `github.io`…)
  de Mozilla. `mayo` la usa para agrupar destinos de red al contar sus
  presupuestos (`docs/SEGURIDAD.md` §1.6); solo lee su sección ICANN.
- **Licencia:** Mozilla Public License 2.0 (MPL-2.0),
  <https://mozilla.org/MPL/2.0/>.
- **Archivo:** `crates/mayo-permissions/data/public_suffix_list.dat`,
  **íntegro y sin modificar**, incluido en el binario con `include_str!`.
- **Original:** <https://github.com/publicsuffix/list>, archivo
  `public_suffix_list.dat`. Commit, fecha, URL exacta y SHA-256 en
  `crates/mayo-permissions/data/PSL.md`; la versión (`PSL_VERSION`) la
  muestra `mayo doctor`, en la línea «Red», con el enlace al original.
- **Casos de prueba:** `crates/mayo-permissions/data/test_psl.txt`, del mismo
  repositorio y commit, dedicados al dominio público (CC0 1.0). Solo los
  usan las pruebas; no van en el binario.

Para actualizarla: `node scripts/update-psl.mjs --commit <sha>` (rechaza un
commit de menos de 14 días) y el procedimiento de `docs/SEGURIDAD.md` §1.6.
