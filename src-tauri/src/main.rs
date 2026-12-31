#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! Aurora Aleli: ventana y funciones nativas. Todo el color se procesa en la interfaz, con la tarjeta gráfica.
use libz_sys as _; // LibRaw la necesita para los DNG comprimidos

mod compartir;
mod foto;
mod raw;
mod tif;

use std::{path::{Path, PathBuf}, sync::{Arc, Mutex}};
use tauri::{ipc::{InvokeBody, Request, Response}, DragDropEvent, Emitter, Manager, State, WebviewWindow, WindowEvent};

/// Rutas elegidas por el usuario. La interfaz nunca indica rutas: solo puede leer y escribir estas.
#[derive(Default)]
struct Rutas {
    foto: Mutex<Option<PathBuf>>,
    destino: Mutex<Option<PathBuf>>,
}
/// RAW abierto, para revelarlo a tamaño completo sin volver a leerlo.
#[derive(Default)]
struct Abierto(Mutex<(u32, Arc<Vec<u8>>)>);

const FOTOS: &[&str] = &[
    "cr2", "cr3", "crw", "nef", "nrw", "arw", "srf", "sr2", "raf", "orf", "rw2", "dng", "pef", "srw", "3fr", "iiq", "x3f",
    "erf", "mrw", "kdc", "dcr", "mos", "rwl", "tif", "tiff", "jpg", "jpeg", "png", "webp", "avif",
];

fn nombre(p: &Path) -> String {
    p.file_name().unwrap_or_default().to_string_lossy().into_owned()
}
/// Compara archivos, no textos: `Foto.TIF` y `foto.tif` son el mismo en Windows.
fn mismo_archivo(a: &Path, b: &Path) -> bool {
    matches!((a.canonicalize(), b.canonicalize()), (Ok(a), Ok(b)) if a == b)
}
fn id(r: &Request<'_>) -> u32 {
    r.headers().get("id").and_then(|v| v.to_str().ok()).and_then(|v| v.parse().ok()).unwrap_or(0)
}
fn leer_actual(rutas: &Rutas) -> Result<Vec<u8>, String> {
    let p = rutas.foto.lock().unwrap().clone().ok_or("No hay ninguna foto elegida.")?;
    std::fs::read(&p).map_err(|e| format!("No se pudo leer el archivo: {e}"))
}
/// Los datos que envía la interfaz o, si vienen vacíos, los del archivo elegido.
fn datos(r: &Request<'_>, rutas: &Rutas) -> Result<Vec<u8>, String> {
    match r.body() {
        InvokeBody::Raw(b) if !b.is_empty() => Ok(b.clone()),
        _ => leer_actual(rutas),
    }
}

#[tauri::command(async)]
fn elegir_foto(rutas: State<'_, Rutas>) -> Option<String> {
    let p = rfd::FileDialog::new().set_title("Abrir foto").add_filter("Fotos", FOTOS).pick_file()?;
    let n = nombre(&p);
    *rutas.foto.lock().unwrap() = Some(p);
    Some(n)
}

#[tauri::command]
fn foto_inicial(rutas: State<'_, Rutas>) -> Option<String> {
    rutas.foto.lock().unwrap().as_deref().map(nombre)
}

#[tauri::command(async)]
fn leer_foto(rutas: State<'_, Rutas>) -> Result<Response, String> {
    leer_actual(&rutas).map(Response::new)
}

#[tauri::command(async)]
fn abrir_raw(ventana: WebviewWindow, request: Request<'_>, rutas: State<'_, Rutas>, abierto: State<'_, Abierto>) -> Result<(), String> {
    let d = Arc::new(datos(&request, &rutas)?);
    let f = raw::abrir(&d, true)?;
    {
        // Si se abrieron dos fotos seguidas, manda la última que se pidió, no la que tardó más.
        let mut a = abierto.0.lock().unwrap();
        if id(&request) >= a.0 {
            *a = (id(&request), d);
        }
    }
    compartir::enviar(&ventana, id(&request), f)
}

#[tauri::command(async)]
fn completar_raw(ventana: WebviewWindow, request: Request<'_>, abierto: State<'_, Abierto>) -> Result<(), String> {
    let d = abierto.0.lock().unwrap().1.clone();
    compartir::enviar(&ventana, id(&request), raw::abrir(&d, false)?)
}

#[tauri::command(async)]
fn abrir_tiff(ventana: WebviewWindow, request: Request<'_>, rutas: State<'_, Rutas>) -> Result<(), String> {
    compartir::enviar(&ventana, id(&request), tif::abrir(&datos(&request, &rutas)?)?)
}

#[tauri::command(async)]
fn elegir_destino(nombre: String, extension: String, rutas: State<'_, Rutas>) -> bool {
    let carpeta = rutas.foto.lock().unwrap().as_deref().and_then(Path::parent).map(Path::to_owned);
    let mut d = rfd::FileDialog::new()
        .set_title("Exportar foto")
        .set_file_name(&nombre)
        .add_filter(extension.to_uppercase(), &[&extension]);
    if let Some(c) = carpeta {
        d = d.set_directory(c);
    }
    let ruta = d.save_file();
    let hay = ruta.is_some();
    *rutas.destino.lock().unwrap() = ruta;
    hay
}

#[tauri::command(async)]
fn guardar(request: Request<'_>, rutas: State<'_, Rutas>) -> Result<String, String> {
    let ruta = rutas.destino.lock().unwrap().take().ok_or("No se eligió dónde guardar.")?;
    let InvokeBody::Raw(b) = request.body() else { return Err("Petición no válida.".into()) };
    if rutas.foto.lock().unwrap().as_deref().is_some_and(|p| mismo_archivo(p, &ruta)) {
        return Err("Elige otro nombre: ese es el archivo original.".into());
    }
    std::fs::write(&ruta, b).map_err(|e| format!("No se pudo guardar: {e}"))?;
    Ok(nombre(&ruta))
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    // Medición sin ventana: aurora-aleli.exe --medir foto.cr3
    if a.len() == 3 && a[1] == "--medir" {
        return medir(Path::new(&a[2]));
    }
    let rutas = Rutas::default();
    *rutas.foto.lock().unwrap() = a.get(1).map(PathBuf::from).filter(|p| p.is_file());
    tauri::Builder::default()
        .manage(Abierto::default())
        .manage(rutas)
        .on_window_event(|v, e| {
            let WindowEvent::DragDrop(e) = e else { return };
            let _ = match e {
                DragDropEvent::Enter { .. } => v.emit("arrastre", true),
                DragDropEvent::Leave => v.emit("arrastre", false),
                DragDropEvent::Drop { paths, .. } => {
                    let _ = v.emit("arrastre", false);
                    let Some(p) = paths.iter().find(|p| p.is_file()) else { return };
                    *v.state::<Rutas>().foto.lock().unwrap() = Some(p.clone());
                    v.emit("soltada", nombre(p))
                }
                _ => Ok(()),
            };
        })
        .invoke_handler(tauri::generate_handler![
            elegir_foto, foto_inicial, leer_foto, abrir_raw, completar_raw, abrir_tiff, elegir_destino, guardar
        ])
        .run(tauri::generate_context!())
        .expect("no se pudo abrir la ventana");
}

fn medir(ruta: &Path) {
    let d = std::fs::read(ruta).expect("no se pudo leer");
    let tiff = ruta.extension().is_some_and(|e| e.to_string_lossy().starts_with("tif"));
    for rapido in if tiff { &[false][..] } else { &[true, false] } {
        let t = std::time::Instant::now();
        match if tiff { tif::abrir(&d) } else { raw::abrir(&d, *rapido) } {
            Ok(f) => println!("rapido={rapido} {:?} {}", t.elapsed(), f.cabecera()),
            Err(e) => println!("rapido={rapido} error: {e}"),
        }
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn reconoce_el_original() {
        let d = std::env::temp_dir().join(format!("aurora-aleli-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let foto = d.join("Foto.tif");
        std::fs::write(&foto, b"x").unwrap();
        assert!(mismo_archivo(&foto, &d.join("fOTO.TIF")));
        assert!(mismo_archivo(&foto, &d.join(".").join("Foto.tif")));
        assert!(!mismo_archivo(&foto, &d.join("Foto - Jara.tif")));
        std::fs::remove_dir_all(&d).unwrap();
    }
}
