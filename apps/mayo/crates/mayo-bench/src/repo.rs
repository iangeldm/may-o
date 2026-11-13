//! El repo sintético: un árbol de archivos generado con una semilla, igual
//! byte a byte en cualquier máquina (sin red, sin reloj, finales de línea
//! `\n`). Sirve para medir `fs_grep` y `fs_find` sobre algo del tamaño de un
//! proyecto de verdad sin depender del propio monorepo, que cambia con cada
//! commit.
//!
//! Lleva lo que hace sudar a una búsqueda: decenas de miles de archivos,
//! un `.gitignore` con carpetas grandes ignoradas (`vendor/`,
//! `node_modules/`, `*.log`), binarios y carpetas muy hondas. Algunos
//! archivos llevan la [`AGUJA`] dentro y otros se llaman `*_aguja.rs`: se
//! sabe de antemano cuántos verá cada herramienta.

use std::path::{Path, PathBuf};

use anyhow::Context as _;
use sha2::{Digest, Sha256};

/// La semilla por defecto (la del CI y la del panel).
pub const SEMILLA: u64 = 70;
/// Archivos por defecto.
pub const ARCHIVOS: usize = 30_000;

/// El texto que busca `fs_grep_repo`. No sale de las palabras del relleno.
pub const AGUJA: &str = "AGUJA_BENCH_70";
/// El glob que usa `fs_find_repo`.
pub const GLOB_AGUJA: &str = "**/*_aguja.rs";

/// Cada cuántos archivos visibles va uno con la aguja dentro / con nombre de
/// aguja. Con 30 000 archivos salen menos de 100 y de 200: los topes de
/// `fs_grep` y `fs_find`, que dejarían de recorrer el árbol al llegar.
/// Son primos: con un múltiplo de 75 (los visibles de cada 100 archivos)
/// todas caerían siempre en la misma zona.
const CADA_AGUJA: usize = 293;
const CADA_NOMBRE_AGUJA: usize = 247;
/// Cada cuántos archivos ignorados va uno con aguja (dentro y en el nombre).
const CADA_AGUJA_IGNORADA: usize = 41;

const GITIGNORE: &str = "# Generado por mayo-bench\n/vendor/\nnode_modules/\n*.log\n/target/\n";

const PALABRAS: &[&str] = &[
    "let", "fn", "mut", "impl", "struct", "enum", "match", "return", "valor", "lista", "mapa",
    "nodo", "arbol", "cuenta", "suma", "texto", "linea", "archivo", "ruta", "datos", "estado",
    "evento", "mensaje", "turno", "modelo", "contexto", "pantalla", "tecla", "permiso", "regla",
    "busca", "lee", "escribe", "cierra", "abre", "espera", "manda", "recibe", "self", "Some",
    "None", "Ok", "Err", "if", "else", "for", "in", "while", "loop", "break",
];

/// Lo que se generó y lo que cada herramienta debe encontrar.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Repo {
    pub raiz: PathBuf,
    pub archivos: usize,
    /// Líneas con la [`AGUJA`] fuera de lo ignorado y de los binarios.
    pub agujas_visibles: usize,
    /// Archivos `*_aguja.rs` fuera de lo ignorado.
    pub nombres_visibles: usize,
}

/// SplitMix64: pequeño, rápido y el mismo en todas partes.
#[derive(Debug, Clone)]
struct Azar(u64);

impl Azar {
    fn siguiente(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    /// Un número en `[desde, hasta)`.
    fn entre(&mut self, desde: usize, hasta: usize) -> usize {
        desde + (self.siguiente() % (hasta - desde) as u64) as usize
    }
}

/// Dónde va cada archivo.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Zona {
    Fuente,
    Hondo,
    Binario,
    Vendor,
    NodeModules,
    Log,
}

impl Zona {
    fn ignorada(self) -> bool {
        matches!(self, Zona::Vendor | Zona::NodeModules | Zona::Log)
    }

    /// De cada 100 archivos: 70 fuentes, 2 hondos, 3 binarios, 12 vendor,
    /// 10 node_modules, 3 logs.
    fn de(numero: usize) -> Self {
        match numero % 100 {
            0..70 => Zona::Fuente,
            70..72 => Zona::Hondo,
            72..75 => Zona::Binario,
            75..87 => Zona::Vendor,
            87..97 => Zona::NodeModules,
            _ => Zona::Log,
        }
    }
}

fn texto(azar: &mut Azar, aguja: bool) -> String {
    let lineas = azar.entre(5, 120);
    let con_aguja = if aguja { Some(azar.entre(0, lineas)) } else { None };
    let mut salida = String::new();
    for linea in 0..lineas {
        let sangria = azar.entre(0, 4) * 4;
        salida.extend(std::iter::repeat_n(' ', sangria));
        let palabras = azar.entre(3, 11);
        for indice in 0..palabras {
            if indice > 0 {
                salida.push(' ');
            }
            salida.push_str(PALABRAS[azar.entre(0, PALABRAS.len())]);
        }
        if con_aguja == Some(linea) {
            salida.push(' ');
            salida.push_str(AGUJA);
        }
        salida.push_str(";\n");
    }
    salida
}

fn binario(azar: &mut Azar) -> Vec<u8> {
    let largo = azar.entre(512, 16 * 1024);
    let mut bytes: Vec<u8> = (0..largo).map(|_| (azar.siguiente() & 0xFF) as u8).collect();
    // Un cero al principio: lo que hace a un archivo «binario» para `fs_grep`.
    bytes[0] = 0;
    bytes
}

/// La ruta relativa (con `/`) del archivo `numero` de una zona.
fn ruta(azar: &mut Azar, zona: Zona, numero: usize, nombre_aguja: bool) -> String {
    let cola = if nombre_aguja { "_aguja" } else { "" };
    match zona {
        Zona::Fuente => {
            format!("src/m{:02}/s{:02}/f{numero:05}{cola}.rs", azar.entre(0, 20), azar.entre(0, 20))
        }
        Zona::Hondo => {
            let hondura = azar.entre(8, 17);
            let carpetas: Vec<String> = (0..hondura).map(|nivel| format!("n{nivel}")).collect();
            format!("hondo/{}/f{numero:05}{cola}.rs", carpetas.join("/"))
        }
        Zona::Binario => format!("assets/a{:02}/b{numero:05}.bin", azar.entre(0, 10)),
        Zona::Vendor => format!("vendor/v{:02}/f{numero:05}{cola}.rs", azar.entre(0, 30)),
        Zona::NodeModules => {
            format!("node_modules/p{:03}/lib/f{numero:05}{cola}.js", azar.entre(0, 200))
        }
        Zona::Log => format!("src/m{:02}/f{numero:05}.log", azar.entre(0, 20)),
    }
}

/// Genera el repo en `raiz` (que debe estar vacía o no existir).
pub fn generar(raiz: &Path, semilla: u64, archivos: usize) -> anyhow::Result<Repo> {
    let mut azar = Azar(semilla);
    let mut repo =
        Repo { raiz: raiz.to_path_buf(), archivos: 0, agujas_visibles: 0, nombres_visibles: 0 };
    escribir(raiz, ".gitignore", GITIGNORE.as_bytes())?;
    // Un `.git` mínimo: `.gitignore` solo cuenta dentro de un repo.
    escribir(raiz, ".git/HEAD", b"ref: refs/heads/main\n")?;

    let mut visibles = 0usize;
    let mut ignorados = 0usize;
    for numero in 0..archivos {
        let zona = Zona::de(numero);
        let es_texto = zona != Zona::Binario;
        let (aguja, nombre_aguja) = if zona.ignorada() {
            // Lo ignorado también lleva agujas: si se cuelan, la cuenta falla.
            ignorados += 1;
            let toca = ignorados.is_multiple_of(CADA_AGUJA_IGNORADA);
            (toca, toca && zona != Zona::Log)
        } else {
            visibles += 1;
            (
                es_texto && visibles.is_multiple_of(CADA_AGUJA),
                es_texto && visibles.is_multiple_of(CADA_NOMBRE_AGUJA),
            )
        };
        let relativa = ruta(&mut azar, zona, numero, nombre_aguja);
        let contenido =
            if es_texto { texto(&mut azar, aguja).into_bytes() } else { binario(&mut azar) };
        escribir(raiz, &relativa, &contenido)?;
        repo.archivos += 1;
        if !zona.ignorada() {
            repo.agujas_visibles += usize::from(aguja);
            repo.nombres_visibles += usize::from(nombre_aguja);
        }
    }
    Ok(repo)
}

fn escribir(raiz: &Path, relativa: &str, contenido: &[u8]) -> anyhow::Result<()> {
    let ruta = raiz.join(relativa);
    if let Some(carpeta) = ruta.parent() {
        std::fs::create_dir_all(carpeta)
            .with_context(|| format!("no pude crear {}", carpeta.display()))?;
    }
    std::fs::write(&ruta, contenido).with_context(|| format!("no pude escribir {}", ruta.display()))
}

/// SHA-256 del árbol: rutas relativas con `/`, en orden, con su largo y su
/// contenido. Dos árboles iguales byte a byte dan el mismo hash en
/// cualquier sistema.
pub fn hash_arbol(raiz: &Path) -> anyhow::Result<String> {
    let mut rutas = Vec::new();
    recorrer(raiz, raiz, &mut rutas)?;
    rutas.sort();
    let mut hash = Sha256::new();
    for relativa in &rutas {
        let contenido = std::fs::read(raiz.join(relativa))
            .with_context(|| format!("no pude leer {relativa}"))?;
        hash.update(relativa.as_bytes());
        hash.update([0]);
        hash.update((contenido.len() as u64).to_le_bytes());
        hash.update(&contenido);
    }
    Ok(hash.finalize().iter().map(|byte| format!("{byte:02x}")).collect())
}

fn recorrer(raiz: &Path, carpeta: &Path, rutas: &mut Vec<String>) -> anyhow::Result<()> {
    for entrada in
        std::fs::read_dir(carpeta).with_context(|| format!("no pude leer {}", carpeta.display()))?
    {
        let entrada = entrada?;
        let ruta = entrada.path();
        if entrada.file_type()?.is_dir() {
            recorrer(raiz, &ruta, rutas)?;
        } else {
            let relativa = ruta.strip_prefix(raiz).unwrap_or(&ruta);
            rutas.push(relativa.to_string_lossy().replace('\\', "/"));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn misma_semilla_mismo_hash() {
        let a = tempfile::tempdir().expect("temporal");
        let b = tempfile::tempdir().expect("temporal");
        let repo_a = generar(a.path(), SEMILLA, 3_000).expect("genera");
        let repo_b = generar(b.path(), SEMILLA, 3_000).expect("genera");
        assert_eq!(hash_arbol(a.path()).expect("hash"), hash_arbol(b.path()).expect("hash"));
        assert_eq!(
            (repo_a.agujas_visibles, repo_a.nombres_visibles),
            (repo_b.agujas_visibles, repo_b.nombres_visibles)
        );
    }

    #[test]
    fn otra_semilla_otro_hash() {
        let a = tempfile::tempdir().expect("temporal");
        let b = tempfile::tempdir().expect("temporal");
        generar(a.path(), 1, 500).expect("genera");
        generar(b.path(), 2, 500).expect("genera");
        assert_ne!(hash_arbol(a.path()).expect("hash"), hash_arbol(b.path()).expect("hash"));
    }

    #[test]
    fn las_agujas_no_llegan_a_los_topes_de_las_herramientas() {
        // Sin escribir nada: las cuentas solo dependen del número de archivo.
        let visibles = (0..ARCHIVOS).filter(|n| !Zona::de(*n).ignorada()).count();
        // fs_grep para en 100 coincidencias; fs_find en 200 archivos.
        assert!(visibles / CADA_AGUJA < 100, "{visibles}");
        assert!(visibles / CADA_NOMBRE_AGUJA < 200, "{visibles}");
        assert!(visibles / CADA_AGUJA > 20, "muy pocas agujas para validar algo");
    }

    #[test]
    fn tiene_de_todo() {
        let dir = tempfile::tempdir().expect("temporal");
        let repo = generar(dir.path(), SEMILLA, 2_000).expect("genera");
        assert_eq!(repo.archivos, 2_000);
        assert!(repo.agujas_visibles > 0 && repo.nombres_visibles > 0);
        for carpeta in ["src", "hondo", "assets", "vendor", "node_modules", ".git"] {
            assert!(dir.path().join(carpeta).is_dir(), "falta {carpeta}");
        }
        assert!(dir.path().join(".gitignore").is_file());
    }

    #[test]
    fn las_cuentas_son_las_del_disco() {
        let dir = tempfile::tempdir().expect("temporal");
        let repo = generar(dir.path(), SEMILLA, 3_000).expect("genera");
        let mut rutas = Vec::new();
        recorrer(dir.path(), dir.path(), &mut rutas).expect("recorre");
        let visible = |ruta: &&String| {
            !ruta.starts_with("vendor/")
                && !ruta.starts_with("node_modules/")
                && !ruta.ends_with(".log")
                && !ruta.ends_with(".bin")
        };
        let agujas: usize = rutas
            .iter()
            .filter(visible)
            .map(|ruta| {
                let texto = std::fs::read_to_string(dir.path().join(ruta)).expect("lee");
                texto.lines().filter(|linea| linea.contains(AGUJA)).count()
            })
            .sum();
        let nombres = rutas.iter().filter(visible).filter(|r| r.ends_with("_aguja.rs")).count();
        assert_eq!((agujas, nombres), (repo.agujas_visibles, repo.nombres_visibles));
        // Lo ignorado también tiene agujas: si la herramienta no respeta el
        // `.gitignore`, la cuenta no cuadra.
        let ignoradas = rutas.iter().filter(|r| !visible(r)).any(|r| r.ends_with("_aguja.rs"));
        assert!(ignoradas);
    }
}
