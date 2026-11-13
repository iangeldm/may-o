//! El modelo simulado: un servidor HTTP/1.1 mínimo en `127.0.0.1` que habla
//! Chat Completions por SSE con respuestas fijas. No usa la red de fuera ni
//! depende de un modelo de verdad, así que mide a `mayo`, no al proveedor.
//!
//! Cada petición a `POST …/chat/completions` se responde con lo que diga el
//! [`Guion`] (recibe el cuerpo JSON de la petición); cualquier otra ruta da
//! 404. Una conexión = una petición (`Connection: close`).

use std::io::{BufRead, BufReader, Read, Write};
use std::net::{Shutdown, SocketAddr, TcpListener, TcpStream};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::thread::JoinHandle;
use std::time::Duration;

use anyhow::Context as _;
use serde_json::{Value, json};

/// Decide la respuesta SSE (el cuerpo entero) a partir de la petición.
pub type Guion = Arc<dyn Fn(&Value) -> String + Send + Sync>;

/// Un servidor en marcha. Se apaga al soltarlo.
pub struct Modelo {
    direccion: SocketAddr,
    apagar: Arc<AtomicBool>,
    peticiones: Arc<AtomicUsize>,
    hilo: Option<JoinHandle<()>>,
}

impl std::fmt::Debug for Modelo {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Modelo").field("direccion", &self.direccion).finish_non_exhaustive()
    }
}

impl Modelo {
    /// Escucha en `127.0.0.1:puerto` (0 = el que dé el sistema).
    pub fn iniciar(puerto: u16, guion: Guion) -> anyhow::Result<Self> {
        let listener = TcpListener::bind(("127.0.0.1", puerto))
            .with_context(|| format!("no pude escuchar en 127.0.0.1:{puerto}"))?;
        let direccion = listener.local_addr()?;
        let apagar = Arc::new(AtomicBool::new(false));
        let peticiones = Arc::new(AtomicUsize::new(0));
        let hilo = {
            let apagar = apagar.clone();
            let peticiones = peticiones.clone();
            std::thread::spawn(move || {
                for conexion in listener.incoming() {
                    if apagar.load(Ordering::SeqCst) {
                        break;
                    }
                    let Ok(conexion) = conexion else { continue };
                    let guion = guion.clone();
                    let peticiones = peticiones.clone();
                    std::thread::spawn(move || {
                        // Un fallo de una conexión no tumba al servidor: el
                        // proceso medido lo verá como error y la corrida falla.
                        let _ = atender(conexion, &guion, &peticiones);
                    });
                }
            })
        };
        Ok(Self { direccion, apagar, peticiones, hilo: Some(hilo) })
    }

    /// La URL base para `[providers.*] base_url` (termina en `/v1`).
    pub fn base_url(&self) -> String {
        format!("http://{}/v1", self.direccion)
    }

    pub fn direccion(&self) -> SocketAddr {
        self.direccion
    }

    /// Cuántas peticiones de chat respondió.
    pub fn peticiones(&self) -> usize {
        self.peticiones.load(Ordering::SeqCst)
    }
}

impl Drop for Modelo {
    fn drop(&mut self) {
        self.apagar.store(true, Ordering::SeqCst);
        // Despierta al `accept` para que vea la bandera.
        let _ = TcpStream::connect_timeout(&self.direccion, Duration::from_secs(1));
        if let Some(hilo) = self.hilo.take() {
            let _ = hilo.join();
        }
    }
}

fn atender(conexion: TcpStream, guion: &Guion, peticiones: &AtomicUsize) -> anyhow::Result<()> {
    conexion.set_read_timeout(Some(Duration::from_secs(30)))?;
    let mut lector = BufReader::new(conexion.try_clone()?);
    let mut primera = String::new();
    lector.read_line(&mut primera)?;
    let mut partes = primera.split_whitespace();
    let metodo = partes.next().unwrap_or_default().to_owned();
    let ruta = partes.next().unwrap_or_default().to_owned();

    let mut largo = 0usize;
    loop {
        let mut linea = String::new();
        if lector.read_line(&mut linea)? == 0 {
            break;
        }
        let linea = linea.trim_end();
        if linea.is_empty() {
            break;
        }
        if let Some((nombre, valor)) = linea.split_once(':')
            && nombre.trim().eq_ignore_ascii_case("content-length")
        {
            largo = valor.trim().parse().unwrap_or(0);
        }
    }
    let mut cuerpo = vec![0u8; largo];
    lector.read_exact(&mut cuerpo)?;

    let mut salida = conexion;
    if metodo == "POST" && ruta.ends_with("/chat/completions") {
        peticiones.fetch_add(1, Ordering::SeqCst);
        let peticion: Value = serde_json::from_slice(&cuerpo).unwrap_or(Value::Null);
        let sse = guion(&peticion);
        write!(
            salida,
            "HTTP/1.1 200 OK\r\ncontent-type: text/event-stream\r\ncontent-length: {}\r\n\
             connection: close\r\n\r\n{sse}",
            sse.len()
        )?;
    } else {
        let texto = r#"{"error":{"message":"no existe"}}"#;
        write!(
            salida,
            "HTTP/1.1 404 Not Found\r\ncontent-type: application/json\r\ncontent-length: {}\r\n\
             connection: close\r\n\r\n{texto}",
            texto.len()
        )?;
    }
    salida.flush()?;
    // Cierre ordenado: avisar del fin y vaciar lo que quede por leer. Si se
    // cierra con bytes sin leer, Windows manda un RST y el cliente puede
    // perder la respuesta.
    salida.shutdown(Shutdown::Write)?;
    salida.set_read_timeout(Some(Duration::from_secs(1)))?;
    let mut resto = [0u8; 1024];
    while matches!(lector.read(&mut resto), Ok(leidos) if leidos > 0) {}
    Ok(())
}

// ---- respuestas SSE ---------------------------------------------------------

/// Una respuesta de texto en trozos, terminada en `stop`.
pub fn texto(trozos: &[&str]) -> String {
    let mut cuerpo = String::new();
    for trozo in trozos {
        let delta = json!({ "choices": [{ "delta": { "content": trozo } }] });
        cuerpo.push_str(&format!("data: {delta}\n\n"));
    }
    let fin = json!({ "choices": [{ "delta": {}, "finish_reason": "stop" }] });
    cuerpo.push_str(&format!("data: {fin}\n\n"));
    cierre(cuerpo)
}

/// Una respuesta que pide una herramienta (`id`, `nombre`, argumentos JSON).
/// Los argumentos llegan en dos trozos, como en la API real.
pub fn llamada(id: &str, nombre: &str, argumentos: &Value) -> String {
    let texto = argumentos.to_string();
    let mitad = (0..=texto.len() / 2).rev().find(|en| texto.is_char_boundary(*en)).unwrap_or(0);
    let inicio = json!({ "choices": [{ "delta": { "tool_calls": [{
        "index": 0, "id": id, "type": "function",
        "function": { "name": nombre, "arguments": &texto[..mitad] },
    }] } }] });
    let resto = json!({ "choices": [{ "delta": { "tool_calls": [{
        "index": 0, "function": { "arguments": &texto[mitad..] },
    }] } }] });
    let fin = json!({ "choices": [{ "delta": {}, "finish_reason": "tool_calls" }] });
    cierre(format!("data: {inicio}\n\ndata: {resto}\n\ndata: {fin}\n\n"))
}

/// El contenido de los mensajes de un rol en una petición, en orden.
pub fn contenidos(peticion: &Value, rol: &str) -> Vec<String> {
    peticion["messages"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|mensaje| mensaje["role"] == rol)
        .map(|mensaje| match &mensaje["content"] {
            Value::String(texto) => texto.clone(),
            Value::Array(partes) => partes
                .iter()
                .filter_map(|parte| parte["text"].as_str())
                .collect::<Vec<_>>()
                .join("\n"),
            _ => String::new(),
        })
        .collect()
}

/// El rol del último mensaje de la petición.
pub fn ultimo_rol(peticion: &Value) -> &str {
    peticion["messages"]
        .as_array()
        .and_then(|mensajes| mensajes.last())
        .and_then(|mensaje| mensaje["role"].as_str())
        .unwrap_or_default()
}

/// El uso de tokens y `[DONE]`, como manda la API.
fn cierre(mut cuerpo: String) -> String {
    let uso = json!({ "choices": [], "usage": { "prompt_tokens": 900, "completion_tokens": 20 } });
    cuerpo.push_str(&format!("data: {uso}\n\ndata: [DONE]\n\n"));
    cuerpo
}

/// Un guion que siempre contesta lo mismo.
pub fn siempre(respuesta: &str) -> Guion {
    let sse = texto(&[respuesta]);
    Arc::new(move |_| sse.clone())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pedir(modelo: &Modelo, ruta: &str, cuerpo: &str) -> String {
        let mut conexion = TcpStream::connect(modelo.direccion()).expect("conecta");
        write!(
            conexion,
            "POST {ruta} HTTP/1.1\r\nHost: x\r\nContent-Length: {}\r\n\r\n{cuerpo}",
            cuerpo.len()
        )
        .expect("escribe");
        let mut respuesta = String::new();
        conexion.read_to_string(&mut respuesta).expect("lee");
        respuesta
    }

    #[test]
    fn responde_el_guion_por_sse() {
        let modelo = Modelo::iniciar(0, siempre("hola")).expect("arranca");
        let respuesta = pedir(&modelo, "/v1/chat/completions", r#"{"messages":[]}"#);
        assert!(respuesta.starts_with("HTTP/1.1 200"), "{respuesta}");
        assert!(respuesta.contains("text/event-stream"));
        assert!(respuesta.contains(r#""content":"hola""#));
        assert!(respuesta.trim_end().ends_with("data: [DONE]"));
        assert_eq!(modelo.peticiones(), 1);
    }

    #[test]
    fn otra_ruta_da_404_y_no_cuenta() {
        let modelo = Modelo::iniciar(0, siempre("hola")).expect("arranca");
        assert!(pedir(&modelo, "/v1/models", "").starts_with("HTTP/1.1 404"));
        assert_eq!(modelo.peticiones(), 0);
    }

    #[test]
    fn el_guion_ve_la_peticion() {
        let guion: Guion =
            Arc::new(|peticion| texto(&[peticion["model"].as_str().unwrap_or("sin modelo")]));
        let modelo = Modelo::iniciar(0, guion).expect("arranca");
        let respuesta = pedir(&modelo, "/v1/chat/completions", r#"{"model":"eco"}"#);
        assert!(respuesta.contains(r#""content":"eco""#), "{respuesta}");
    }

    #[test]
    fn solo_escucha_en_loopback() {
        let modelo = Modelo::iniciar(0, siempre("hola")).expect("arranca");
        assert!(modelo.direccion().ip().is_loopback());
        assert!(modelo.base_url().starts_with("http://127.0.0.1:"));
    }
}
