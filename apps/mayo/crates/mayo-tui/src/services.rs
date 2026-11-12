//! Lo que la TUI pide fuera del motor y no puede hacer sola: la cuenta de
//! May-O y la lista de modelos. La TUI no conoce proveedores ni la cuenta
//! (regla de capas): el binario implementa [`Services`] y se lo pasa en
//! [`crate::Options`]. Cada llamada corre en su propia tarea; el resultado
//! vuelve a la TUI como un [`crate::app::UiEvent`].

use std::future::Future;
use std::pin::Pin;

pub type BoxFuture<T> = Pin<Box<dyn Future<Output = T> + Send + 'static>>;

/// Un `mayo login` en curso: el código que la persona aprueba en la web y
/// la espera hasta que lo apruebe (devuelve el correo de la cuenta).
pub struct LoginStart {
    pub user_code: String,
    pub url: String,
    pub wait: BoxFuture<Result<String, String>>,
}

impl std::fmt::Debug for LoginStart {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("LoginStart")
            .field("user_code", &self.user_code)
            .field("url", &self.url)
            .finish_non_exhaustive()
    }
}

pub trait Services: Send + Sync + std::fmt::Debug {
    /// El correo de la cuenta con sesión guardada, si hay.
    fn account(&self) -> Option<String>;
    /// Pide el código, abre el navegador y devuelve cómo esperar.
    fn login(&self) -> BoxFuture<Result<LoginStart, String>>;
    fn logout(&self) -> BoxFuture<Result<(), String>>;
    /// Los modelos que se pueden usar ("proveedor:modelo"): los de la cuenta y
    /// los de las claves propias.
    fn models(&self) -> BoxFuture<Result<Vec<String>, String>>;
}
