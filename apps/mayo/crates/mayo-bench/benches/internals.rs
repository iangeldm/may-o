//! Los internos de `mayo` con criterion (tiempo): `cargo bench -p mayo-bench`.
//! Lo que mide cada uno está en `src/internals.rs`; el conteo de
//! instrucciones de los mismos, en `mayo-bench instructions` (Linux).

use std::hint::black_box;
use std::time::Duration;

use criterion::{Criterion, criterion_group, criterion_main};
use mayo_bench::internals::{Internal, Prepared};
use mayo_bench::repo;

fn internals(c: &mut Criterion) {
    // El repo sintético se genera una vez para las dos de `fs_*`.
    let dir = tempfile::tempdir().expect("carpeta temporal");
    repo::generate(dir.path(), repo::SEED, repo::FILES).expect("genera el repo sintético");

    let mut group = c.benchmark_group("internals");
    for internal in Internal::ALL {
        // Los que tocan disco tardan: menos muestras, más tiempo por muestra.
        if internal.needs_repo() || *internal == Internal::LongSession {
            group.sample_size(10).measurement_time(Duration::from_secs(20));
        } else {
            group.sample_size(30).measurement_time(Duration::from_secs(5));
        }
        let mut ready = Prepared::new(*internal, Some(dir.path())).expect("prepara");
        group.bench_function(internal.name(), |b| {
            b.iter(|| black_box(ready.run_once().expect("corre")));
        });
    }
    group.finish();
}

criterion_group!(benches, internals);
criterion_main!(benches);
