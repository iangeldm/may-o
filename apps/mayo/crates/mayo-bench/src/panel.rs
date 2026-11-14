//! El panel de `docs/PERFORMANCE.md`: la tabla Rust vs TS entre
//! [`START`] y [`END`]. Solo se reescribe lo de dentro de las marcas; el
//! resto del documento es a mano.

use std::fmt::Write as _;

use anyhow::{bail, ensure};

use crate::machine::Machine;
use crate::measurement::{Batch, Measurement, Unit};
use crate::metrics::Metric;

pub const START: &str = "<!-- panel:start -->";
pub const END: &str = "<!-- panel:end -->";

/// Qué dice cada métrica en la tabla (texto para la persona).
fn label(metric: &str) -> &'static str {
    match metric {
        "tui_startup" => "Arranque hasta la TUI lista",
        "key_to_frame" => "Tecla → cuadro",
        "p_hello" => "`-p \"hola\"` hasta el exit",
        "rss_idle" => "Memoria en reposo",
        "rss_200" => "Memoria tras 200 mensajes",
        "installed_size" => "Tamaño instalado",
        "fs_grep_repo" => "`fs_grep` en el repo sintético",
        "fs_find_repo" => "`fs_find` en el repo sintético",
        _ => "",
    }
}

fn value(unit: Unit, value: f64) -> String {
    match unit {
        Unit::Ms => format!("{value:.1} ms"),
        Unit::Bytes => format!("{:.1} MiB", value / f64::from(1u32 << 20)),
        Unit::Instructions => format!("{value:.0}"),
    }
}

fn find<'a>(batch: &'a Batch, metric: &str) -> Option<&'a Measurement> {
    batch.measurements.iter().find(|measurement| measurement.metric == metric)
}

fn reason<'a>(batch: &'a Batch, metric: &str) -> Option<&'a str> {
    batch.skipped.iter().find(|skipped| skipped.metric == metric).map(|s| s.reason.as_str())
}

/// Cuántas veces el valor de TS es el de Rust (más que 1: Rust gana).
fn ratio(rust: &Measurement, ts: &Measurement) -> String {
    if rust.median > 0.0 && ts.median.is_finite() {
        format!("{:.1}×", ts.median / rust.median)
    } else {
        "—".into()
    }
}

/// El bloque entero, marcas incluidas.
pub fn render(machine: &Machine, date: &str, rust: &Batch, ts: &Batch) -> String {
    let mut out = String::new();
    let _ = writeln!(out, "{START}");
    let _ = writeln!(out);
    let _ = writeln!(
        out,
        "_Generado con `pnpm --filter may-o-mayo bench:panel`. No lo edites a mano._"
    );
    let _ = writeln!(out);
    let _ = writeln!(out, "| | |");
    let _ = writeln!(out, "| --- | --- |");
    let _ = writeln!(out, "| Fecha | {date} |");
    let _ = writeln!(out, "| Procesador | {} |", machine.cpu);
    let _ = writeln!(out, "| Memoria | {} |", machine.memory);
    let _ = writeln!(out, "| Sistema | {} |", machine.system);
    let _ = writeln!(out, "| Commit | `{}` |", machine.commit);
    let _ = writeln!(out, "| `mayo` (Rust) | {} |", machine.mayo_version);
    let _ = writeln!(out, "| `@may-o/cli` (TS) | {} |", machine.cli_version);
    let _ = writeln!(out, "| Node | {} |", machine.node_version);
    let _ = writeln!(out, "| Corridas por métrica | {} |", rust.runs.max(ts.runs));
    let _ = writeln!(out);
    let _ = writeln!(
        out,
        "| Métrica | Rust (mediana) | Rust (p95) | TS (mediana) | TS (p95) | TS / Rust |"
    );
    let _ = writeln!(out, "| --- | ---: | ---: | ---: | ---: | ---: |");
    let mut notes = Vec::new();
    for metric in Metric::ALL {
        let name = metric.name();
        let cells = |batch: &Batch| match find(batch, name) {
            Some(m) => (value(m.unit, m.median), value(m.unit, m.p95)),
            None => ("—".to_owned(), "—".to_owned()),
        };
        let (rust_median, rust_p95) = cells(rust);
        let (ts_median, ts_p95) = cells(ts);
        let times = match (find(rust, name), find(ts, name)) {
            (Some(r), Some(t)) => ratio(r, t),
            _ => "—".into(),
        };
        let _ = writeln!(
            out,
            "| {} (`{name}`) | {rust_median} | {rust_p95} | {ts_median} | {ts_p95} | {times} |",
            label(name)
        );
        for (side, batch) in [("Rust", rust), ("TS", ts)] {
            if let Some(why) = reason(batch, name) {
                notes.push(format!("- `{name}` ({side}): {why}"));
            }
        }
    }
    if !notes.is_empty() {
        let _ = writeln!(out);
        let _ = writeln!(out, "Sin cifra («—»):");
        let _ = writeln!(out);
        for note in notes {
            let _ = writeln!(out, "{note}");
        }
    }
    let _ = writeln!(out);
    out.push_str(END);
    out
}

/// `AAAA-MM-DD` (UTC) de unos segundos desde 1970, sin dependencias
/// (algoritmo de días civiles de Howard Hinnant).
pub fn date_from_unix(seconds: u64) -> String {
    let days = (seconds / 86_400) as i64 + 719_468;
    let era = days.div_euclid(146_097);
    let day_of_era = days.rem_euclid(146_097);
    let year_of_era =
        (day_of_era - day_of_era / 1_460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let month_index = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * month_index + 2) / 5 + 1;
    let month = if month_index < 10 { month_index + 3 } else { month_index - 9 };
    let year = year_of_era + era * 400 + i64::from(month <= 2);
    format!("{year:04}-{month:02}-{day:02}")
}

/// Cambia lo que hay entre las marcas de `document` por `block` (que trae
/// sus marcas). Fuera de ellas no toca ni un byte.
pub fn replace(document: &str, block: &str) -> anyhow::Result<String> {
    let Some(start) = document.find(START) else {
        bail!("el documento no tiene la marca {START}");
    };
    let Some(end_at) = document[start..].find(END) else {
        bail!("el documento no tiene la marca {END} después de {START}");
    };
    let end = start + end_at + END.len();
    ensure!(document[end..].find(START).is_none(), "el documento tiene más de un panel");
    Ok(format!("{}{block}{}", &document[..start], &document[end..]))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::measurement::{Side, Skipped};

    fn machine() -> Machine {
        Machine {
            cpu: "CPU".into(),
            memory: "16.0 GiB".into(),
            system: "Sistema".into(),
            commit: "abc1234".into(),
            mayo_version: "0.1.0".into(),
            cli_version: "0.2.2".into(),
            node_version: "v26".into(),
        }
    }

    fn batch(side: Side, ms: f64) -> Batch {
        Batch {
            side,
            unix_time: 0,
            runs: 2,
            program: "x".into(),
            measurements: vec![Measurement::new("p_hello", side, Unit::Ms, vec![ms, ms])],
            skipped: Vec::new(),
        }
    }

    #[test]
    fn renders_ratio_and_dashes() {
        let mut ts = batch(Side::Ts, 300.0);
        ts.skipped.push(Skipped {
            metric: "rss_200".into(),
            reason: "no se pudo".into(),
            detail: "todo".into(),
        });
        let block = render(&machine(), "2026-11-13", &batch(Side::Rust, 50.0), &ts);
        assert!(block.starts_with(START) && block.ends_with(END));
        assert!(block.contains("| 50.0 ms | 50.0 ms | 300.0 ms | 300.0 ms | 6.0× |"), "{block}");
        assert!(block.contains("- `rss_200` (TS): no se pudo"));
        assert!(block.contains("(`tui_startup`) | — | — | — | — | — |"));
    }

    #[test]
    fn replaces_only_inside_the_markers() {
        let document = format!("# Título\n\nA mano.\n\n{START}\nviejo\n{END}\n\nMás a mano.\n");
        let first =
            render(&machine(), "2026-11-13", &batch(Side::Rust, 1.0), &batch(Side::Ts, 2.0));
        let once = replace(&document, &first).expect("reemplaza");
        assert!(once.starts_with("# Título\n\nA mano.\n\n"));
        assert!(once.ends_with("\n\nMás a mano.\n"));
        // Dos veces seguidas con las mismas cifras: el mismo documento.
        assert_eq!(replace(&once, &first).expect("reemplaza"), once);
        // Con otras cifras y fecha: solo cambian esas líneas.
        let second =
            render(&machine(), "2026-11-14", &batch(Side::Rust, 3.0), &batch(Side::Ts, 4.0));
        let twice = replace(&once, &second).expect("reemplaza");
        let changed: Vec<_> =
            once.lines().zip(twice.lines()).filter(|(a, b)| a != b).map(|(a, _)| a).collect();
        assert_eq!(once.lines().count(), twice.lines().count());
        assert!(changed.iter().all(|line| line.contains("Fecha") || line.contains("p_hello")));
    }

    #[test]
    fn dates_from_unix() {
        assert_eq!(date_from_unix(0), "1970-01-01");
        assert_eq!(date_from_unix(951_782_400), "2000-02-29");
        assert_eq!(date_from_unix(1_794_603_310), "2026-11-13");
    }

    #[test]
    fn without_markers_says_so() {
        assert!(replace("nada", "x").is_err());
        let two = format!("{START}{END}{START}{END}");
        assert!(replace(&two, "x").is_err());
    }
}
