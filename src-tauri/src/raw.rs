//! Lectura de RAW con LibRaw.
use std::ffi::{c_char, c_int, c_void, CStr};

use crate::foto::{a_medios, Foto};

#[repr(C)]
struct RvFoto {
    ancho: u32,
    alto: u32,
    vista: *const u8,
    vista_bytes: usize,
    iso: f32,
    obturacion: f32,
    apertura: f32,
    focal: f32,
    marca: [c_char; 64],
    modelo: [c_char; 64],
    objetivo: [c_char; 128],
    fecha: i64,
    giro: i32,
}

extern "C" {
    fn rv_abrir(datos: *const u8, n: usize, rapido: c_int, f: *mut RvFoto, error: *mut c_int) -> *mut c_void;
    fn rv_ojear(ruta: *const u16, con_vista: c_int, f: *mut RvFoto, error: *mut c_int) -> *mut c_void;
    fn rv_copiar(h: *mut c_void, destino: *mut u16, paso: usize) -> c_int;
    fn rv_error(e: c_int) -> *const c_char;
    fn rv_cerrar(h: *mut c_void);
}

struct Abierto(*mut c_void);
impl Drop for Abierto {
    fn drop(&mut self) {
        // SAFETY: el puntero viene de rv_abrir y se cierra una sola vez.
        unsafe { rv_cerrar(self.0) }
    }
}

fn mensaje(e: c_int) -> String {
    match e {
        -2 => return "Este formato de RAW no es compatible.".into(),
        -5 | -10 | -100009 | -100011 => return "El archivo está dañado o no es un RAW.".into(),
        -100007 => return "No hay memoria suficiente.".into(),
        _ => {}
    }
    // SAFETY: LibRaw devuelve siempre una cadena estática.
    unsafe { CStr::from_ptr(rv_error(e)) }.to_string_lossy().into_owned()
}

fn texto(c: &[c_char]) -> String {
    let b: Vec<u8> = c.iter().take_while(|x| **x != 0).map(|x| *x as u8).collect();
    String::from_utf8_lossy(&b).trim().to_owned()
}

/// Datos de la toma y vista previa de la cámara, sin revelar. El giro viene como orientación EXIF.
pub fn ojear(ruta: &std::path::Path, con_vista: bool) -> Result<(crate::meta::Meta, Vec<u8>, u16), String> {
    use std::os::windows::ffi::OsStrExt;
    let r: Vec<u16> = ruta.as_os_str().encode_wide().chain([0]).collect();
    // SAFETY: igual que en `abrir`; la ruta termina en cero y vive durante la llamada.
    unsafe {
        let mut f: RvFoto = std::mem::zeroed();
        let mut e = 0;
        let h = rv_ojear(r.as_ptr(), con_vista as c_int, &mut f, &mut e);
        if h.is_null() {
            return Err(mensaje(e));
        }
        let _h = Abierto(h);
        let vista = if f.vista.is_null() { Vec::new() } else { std::slice::from_raw_parts(f.vista, f.vista_bytes).to_vec() };
        let giro = match f.giro { 3 => 3, 5 => 8, 6 => 6, _ => 1 };
        let (ancho, alto) = if giro >= 5 { (f.alto, f.ancho) } else { (f.ancho, f.alto) };
        Ok((crate::meta::Meta {
            ancho, alto, marca: texto(&f.marca), modelo: texto(&f.modelo), objetivo: texto(&f.objetivo),
            iso: f.iso, obturacion: f.obturacion, apertura: f.apertura, focal: f.focal,
            fecha: if f.fecha > 0 { crate::meta::texto_fecha(f.fecha) } else { String::new() },
        }, vista, giro))
    }
}

pub fn abrir(datos: &[u8], rapido: bool) -> Result<Foto, String> {
    // SAFETY: `f` se inicializa a cero y LibRaw solo escribe en él; `datos` vive durante toda la llamada.
    unsafe {
        let mut f: RvFoto = std::mem::zeroed();
        let mut e = 0;
        let h = rv_abrir(datos.as_ptr(), datos.len(), rapido as c_int, &mut f, &mut e);
        if h.is_null() {
            return Err(mensaje(e));
        }
        let h = Abierto(h);
        let (w, a) = (f.ancho as usize, f.alto as usize);
        let mut rgb = vec![0u16; w * a * 3];
        let e = rv_copiar(h.0, rgb.as_mut_ptr(), w * 6);
        if e != 0 {
            return Err(mensaje(e));
        }
        let vista = if f.vista.is_null() { Vec::new() } else { std::slice::from_raw_parts(f.vista, f.vista_bytes).to_vec() };
        Ok(Foto {
            ancho: f.ancho,
            alto: f.alto,
            lineal: true,
            curva: "srgb",
            camara: format!("{} {}", texto(&f.marca), texto(&f.modelo)).trim().to_owned(),
            objetivo: texto(&f.objetivo),
            iso: f.iso,
            obturacion: f.obturacion,
            apertura: f.apertura,
            focal: f.focal,
            vista,
            pixeles: a_medios(&rgb),
        })
    }
}
