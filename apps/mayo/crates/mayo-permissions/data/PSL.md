# Public Suffix List vendorizada

Generado por `scripts/update-psl.mjs`; no se edita a mano. Procedimiento y
motivos: `docs/SEGURIDAD.md` §1.6, «Procedencia de la PSL».

| Campo | Valor |
| --- | --- |
| Versión (`PSL_VERSION`) | `2026-10-22@8437e5262f13` |
| Repositorio | https://github.com/publicsuffix/list |
| Commit | `8437e5262f13305f94087abe699b4fe2be1d1de8` |
| Fecha del commit | 2026-10-22T08:36:29Z |
| Fecha de descarga | 2026-11-12 |

| Archivo | Origen | SHA-256 | Bytes | Licencia |
| --- | --- | --- | --- | --- |
| `public_suffix_list.dat` | https://raw.githubusercontent.com/publicsuffix/list/8437e5262f13305f94087abe699b4fe2be1d1de8/public_suffix_list.dat | `d3e6243b51695327984abb3e2a5aa7077096867f75121e031e6a5a3840ca8bcd` | 337923 | MPL-2.0 (cabecera del archivo) |
| `test_psl.txt` | https://raw.githubusercontent.com/publicsuffix/list/8437e5262f13305f94087abe699b4fe2be1d1de8/tests/test_psl.txt | `8f50ad958916d6a8f79fba2363501475571acce752757f9126fe9d2f17dd920d` | 4308 | CC0-1.0 (dominio público) (cabecera del archivo) |

Los dos archivos son copias **íntegras y sin modificar** del original: su
SHA-256 se puede comprobar contra las URL de arriba (y lo comprueba
`cargo test -p mayo-permissions`). `mayo` lleva la lista entera en el
binario (`include_str!`) y solo lee lo que está entre
`===BEGIN ICANN DOMAINS===` y `===END ICANN DOMAINS===`; la sección privada
se ignora a propósito.
