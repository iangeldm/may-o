//! El llavero **de verdad** del sistema: guardar, leer y borrar una clave.
//! No corre en `cargo test`: toca el llavero de quien lo corre y en Linux
//! necesita Secret Service desbloqueado. El CI la corre en `ubuntu-latest`
//! dentro de `dbus-run-session` con `gnome-keyring` (job `mayo-rust`):
//!
//! ```bash
//! MAYO_NO_KEYRING=0 cargo test -p mayo-core --test keyring_real -- --ignored
//! ```

use mayo_core::Secrets;

#[test]
#[ignore = "usa el llavero del sistema: en Linux necesita Secret Service desbloqueado"]
fn el_llavero_del_sistema_guarda_lee_y_borra() {
    let secrets = Secrets::system(&|name| std::env::var(name).ok());
    // Sin esto, con `MAYO_NO_KEYRING=1` la prueba pasaría en memoria sin
    // medir nada.
    assert_eq!(
        secrets.store().name(),
        "llavero del sistema",
        "no es el llavero de verdad: quita MAYO_NO_KEYRING o ponlo en 0"
    );
    let store = secrets.store();
    // Una entrada propia de cada corrida: nunca pisa una de verdad.
    let key = format!("prueba:keyring_real:{}", std::process::id());
    let value = "valor-de-prueba-del-llavero";

    store.set(&key, value).expect("guarda en el llavero");
    let read = store.get(&key);
    // Se borra antes de comprobar: si la lectura falla, no queda basura.
    store.delete(&key).expect("borra del llavero");
    assert_eq!(read.expect("lee del llavero").as_deref(), Some(value));
    assert_eq!(store.get(&key).expect("lee del llavero"), None, "la clave sigue ahí");
}
