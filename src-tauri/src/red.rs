//! Lo único que la app pide a Internet, y solo cuando la persona lo acepta: los modelos de IA y el número de la última versión.
//! Usa WinHTTP, que viene con Windows y respeta su configuración de red. Nunca envía nada de las fotos.
use std::ffi::c_void;
use windows::{core::{HSTRING, PCWSTR}, Win32::Networking::WinHttp::*};

pub struct Url {
    segura: bool,
    servidor: String,
    puerto: u16,
    ruta: String,
}
impl Url {
    pub fn leer(u: &str) -> Option<Self> {
        let (segura, r) = if let Some(r) = u.strip_prefix("https://") { (true, r) } else { (false, u.strip_prefix("http://")?) };
        let (host, ruta) = r.split_once('/')?;
        let (servidor, puerto) = match host.split_once(':') { Some((s, p)) => (s, p.parse().ok()?), None => (host, if segura { 443 } else { 80 }) };
        // Sin cifrar solo se admite este mismo PC, para las pruebas.
        if servidor.is_empty() || (!segura && servidor != "127.0.0.1") { return None }
        Some(Url { segura, servidor: servidor.into(), puerto, ruta: format!("/{ruta}") })
    }
}

struct Asa(*mut c_void);
impl Asa {
    fn nueva(p: *mut c_void) -> Result<Self, String> {
        if p.is_null() { Err(fallo(windows::core::Error::from_thread())) } else { Ok(Asa(p)) }
    }
}
impl Drop for Asa {
    fn drop(&mut self) {
        // SAFETY: el asa es válida y se cierra una sola vez.
        unsafe { let _ = WinHttpCloseHandle(self.0); }
    }
}
fn fallo(e: windows::core::Error) -> String {
    match e.code().0 as u32 & 0xffff {
        12007 | 12029 => "No hay conexión a Internet, o el servidor no responde.".into(),
        12002 => "El servidor ha tardado demasiado en responder.".into(),
        12030 | 12152 => "Se ha cortado la conexión.".into(),
        12175 => "No se pudo crear una conexión segura. Revisa la fecha y la hora del PC.".into(),
        n => format!("Falló la conexión (código {n})."),
    }
}

/// Pide `u` a partir del byte `desde`. `empieza(codigo)` recibe la respuesta antes que los datos; `trozo` los va
/// recibiendo y devuelve false para dejarlo. Devuelve si llegó hasta el final.
pub fn pedir(u: &Url, desde: u64, empieza: &mut dyn FnMut(u32) -> Result<(), String>, trozo: &mut dyn FnMut(&[u8]) -> Result<bool, String>) -> Result<bool, String> {
    let (agente, servidor, ruta, metodo) = (HSTRING::from("Aurora Aleli"), HSTRING::from(&u.servidor), HSTRING::from(&u.ruta), HSTRING::from("GET"));
    // SAFETY: las cadenas y las asas viven durante todas las llamadas; cada asa se cierra después de la que crea.
    unsafe {
        let sesion = Asa::nueva(WinHttpOpen(&agente, WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, PCWSTR::null(), PCWSTR::null(), 0))?;
        WinHttpSetTimeouts(sesion.0, 15_000, 15_000, 30_000, 30_000).map_err(fallo)?;
        let con = Asa::nueva(WinHttpConnect(sesion.0, &servidor, u.puerto, 0))?;
        let p = Asa::nueva(WinHttpOpenRequest(con.0, &metodo, &ruta, PCWSTR::null(), PCWSTR::null(), std::ptr::null(), if u.segura { WINHTTP_FLAG_SECURE } else { WINHTTP_OPEN_REQUEST_FLAGS(0) }))?;
        let rango: Vec<u16> = if desde > 0 { format!("Range: bytes={desde}-\r\n").encode_utf16().collect() } else { Vec::new() };
        WinHttpSendRequest(p.0, (!rango.is_empty()).then_some(&rango[..]), None, 0, 0, 0).map_err(fallo)?;
        WinHttpReceiveResponse(p.0, std::ptr::null_mut()).map_err(fallo)?;
        let (mut codigo, mut n) = (0u32, 4u32);
        WinHttpQueryHeaders(p.0, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, PCWSTR::null(), Some(&mut codigo as *mut u32 as *mut c_void), &mut n, std::ptr::null_mut()).map_err(fallo)?;
        empieza(codigo)?;
        let mut b = vec![0u8; 1 << 18];
        loop {
            let mut n = 0u32;
            WinHttpReadData(p.0, b.as_mut_ptr() as *mut c_void, b.len() as u32, &mut n).map_err(fallo)?;
            if n == 0 { return Ok(true) }
            if !trozo(&b[..n as usize])? { return Ok(false) }
        }
    }
}

const REPO: &str = "OberonRey/aurora-aleli";
/// Número de una versión, para compararlas: «v0.14.0» es (0, 14, 0).
fn numero(v: &str) -> Option<[u32; 3]> {
    let mut p = v.trim_start_matches('v').split('.').map(|x| x.parse().ok());
    let r = [p.next()??, p.next()??, p.next()??];
    p.next().is_none().then_some(r)
}
/// Última versión publicada: { actual, ultima, nueva, notas }.
pub fn version() -> Result<serde_json::Value, String> {
    let u = std::env::var("AURORA_VERSION").unwrap_or_else(|_| format!("https://api.github.com/repos/{REPO}/releases/latest"));
    let mut d = Vec::new();
    pedir(&Url::leer(&u).ok_or("Dirección no válida.")?, 0,
        &mut |c| if c == 200 { Ok(()) } else { Err(if c == 403 || c == 429 { "GitHub pide esperar un rato. Inténtalo más tarde.".into() } else { format!("GitHub respondió con el código {c}. Inténtalo más tarde.") }) },
        &mut |b| { d.extend_from_slice(b); if d.len() > 4 << 20 { Err("La respuesta de GitHub no es la esperada.".into()) } else { Ok(true) } })?;
    comparar(&d, env!("CARGO_PKG_VERSION"))
}
fn comparar(d: &[u8], actual: &str) -> Result<serde_json::Value, String> {
    let v: serde_json::Value = serde_json::from_slice(d).map_err(|_| "La respuesta de GitHub no es la esperada.")?;
    let ultima = v["tag_name"].as_str().unwrap_or_default();
    let n = numero(ultima).ok_or("La respuesta de GitHub no es la esperada.")?;
    Ok(serde_json::json!({ "actual": actual, "ultima": ultima.trim_start_matches('v'), "nueva": Some(n) > numero(actual), "notas": v["body"].as_str().unwrap_or_default().chars().take(4000).collect::<String>() }))
}
/// Abre la página de descargas en el navegador. La dirección es siempre esta.
pub fn abrir_pagina() -> Result<(), String> {
    std::process::Command::new("explorer.exe").arg(format!("https://github.com/{REPO}/releases/latest")).spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod pruebas {
    use super::*;
    #[test]
    fn direcciones() {
        let u = Url::leer("https://github.com/a/b.onnx").unwrap();
        assert_eq!((u.segura, u.servidor.as_str(), u.puerto, u.ruta.as_str()), (true, "github.com", 443, "/a/b.onnx"));
        assert_eq!(Url::leer("http://127.0.0.1:81/x").unwrap().puerto, 81);
        for m in ["http://github.com/x", "ftp://a/b", "https:///x", "https://a"] { assert!(Url::leer(m).is_none(), "{m}"); }
    }
    #[test]
    fn versiones() {
        let f = |t: &str, a| comparar(format!("{{\"tag_name\":\"{t}\",\"body\":\"ñ\"}}").as_bytes(), a).map(|v| v["nueva"].as_bool().unwrap());
        assert_eq!(f("v0.14.0", "0.13.0"), Ok(true));
        assert_eq!(f("v0.9.0", "0.13.0"), Ok(false));
        assert_eq!(f("v0.13.0", "0.13.0"), Ok(false));
        assert!(f("modelos-1", "0.13.0").is_err() && comparar(b"<html>", "0.13.0").is_err());
    }
}
