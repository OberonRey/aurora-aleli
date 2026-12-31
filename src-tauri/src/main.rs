#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! Aurora Aleli: ventana y funciones nativas. Todo el color se procesa en la interfaz, con la tarjeta gráfica.
use libz_sys as _; // LibRaw la necesita para los DNG comprimidos

mod biblioteca;
mod caras;
mod compartir;
mod foto;
mod meta;
mod raw;
mod tif;

use std::{path::{Path, PathBuf}, sync::{Arc, Mutex}};

use biblioteca::Biblioteca;
use serde_json::{json, Value};
use tauri::{ipc::{InvokeBody, Request, Response}, DragDropEvent, Emitter, Manager, State, WebviewWindow, WebviewWindowBuilder, WindowEvent};

/// Rutas elegidas por el usuario. La interfaz nunca indica rutas: solo puede leer y escribir estas.
#[derive(Default)]
struct Rutas {
    foto: Mutex<Option<PathBuf>>,
    destino: Mutex<Option<PathBuf>>,
    carpeta: Mutex<Option<PathBuf>>,
}
/// RAW abierto, para revelarlo a tamaño completo sin volver a leerlo.
#[derive(Default)]
struct Abierto(Mutex<(u32, Arc<Vec<u8>>)>);

pub const FOTOS: &[&str] = &[
    "cr2", "cr3", "crw", "nef", "nrw", "arw", "srf", "sr2", "raf", "orf", "rw2", "dng", "pef", "srw", "3fr", "iiq", "x3f",
    "erf", "mrw", "kdc", "dcr", "mos", "rwl", "tif", "tiff", "jpg", "jpeg", "png", "webp", "avif",
];

pub fn nombre(p: &Path) -> String {
    p.file_name().map_or_else(|| p.to_string_lossy(), |n| n.to_string_lossy()).into_owned()
}
/// Compara archivos, no textos: `Foto.TIF` y `foto.tif` son el mismo en Windows.
fn mismo_archivo(a: &Path, b: &Path) -> bool {
    matches!((a.canonicalize(), b.canonicalize()), (Ok(a), Ok(b)) if a == b)
}
fn cabecera(r: &Request<'_>, k: &str) -> String {
    let v = r.headers().get(k).and_then(|v| v.to_str().ok()).unwrap_or_default();
    // Los nombres llegan con % porque las cabeceras solo admiten ASCII.
    let (b, mut s, mut i) = (v.as_bytes(), Vec::new(), 0);
    while i < b.len() {
        match (b[i], v.get(i + 1..i + 3).and_then(|x| u8::from_str_radix(x, 16).ok())) {
            (b'%', Some(x)) => { s.push(x); i += 3; }
            (x, _) => { s.push(x); i += 1; }
        }
    }
    String::from_utf8_lossy(&s).into_owned()
}
fn id(r: &Request<'_>) -> u32 {
    cabecera(r, "id").parse().unwrap_or(0)
}
fn cuerpo<'a>(r: &'a Request<'_>) -> Result<&'a [u8], String> {
    match r.body() { InvokeBody::Raw(b) => Ok(b), _ => Err("Petición no válida.".into()) }
}
fn leer_actual(rutas: &Rutas) -> Result<Vec<u8>, String> {
    let p = rutas.foto.lock().unwrap().clone().ok_or("No hay ninguna foto elegida.")?;
    std::fs::read(&p).map_err(|e| format!("No se pudo leer el archivo: {e}"))
}
/// Los datos que envía la interfaz o, si vienen vacíos, los del archivo elegido.
fn datos(r: &Request<'_>, rutas: &Rutas, b: &Biblioteca) -> Result<Vec<u8>, String> {
    if let InvokeBody::Raw(b) = r.body() {
        if !b.is_empty() {
            return Ok(b.clone());
        }
    }
    match b.ruta(&cabecera(r, "foto")) {
        Some(p) => std::fs::read(&p).map_err(|e| format!("No se pudo leer el archivo: {e}")),
        None => leer_actual(rutas),
    }
}
fn elegida(p: &Path, b: &Biblioteca) -> Value {
    json!({ "nombre": nombre(p), "id": b.anotar(p) })
}

#[tauri::command(async)]
fn elegir_foto(rutas: State<'_, Rutas>, b: State<'_, Biblioteca>) -> Option<Value> {
    let p = rfd::FileDialog::new().set_title("Abrir foto").add_filter("Fotos", FOTOS).pick_file()?;
    let v = elegida(&p, &b);
    *rutas.foto.lock().unwrap() = Some(p);
    Some(v)
}
#[tauri::command]
fn foto_inicial(rutas: State<'_, Rutas>, b: State<'_, Biblioteca>) -> Option<Value> {
    rutas.foto.lock().unwrap().as_deref().map(|p| elegida(p, &b))
}
/// Prepara una foto de la biblioteca como si se hubiera elegido en el diálogo.
#[tauri::command]
fn elegir_id(id: String, rutas: State<'_, Rutas>, b: State<'_, Biblioteca>) -> Result<Value, String> {
    let p = b.ruta(&id).filter(|p| p.is_file()).ok_or("La foto ya no está en su carpeta.")?;
    let v = json!({ "nombre": nombre(&p), "id": id });
    *rutas.foto.lock().unwrap() = Some(p);
    Ok(v)
}
#[tauri::command(async)]
fn leer_foto(request: Request<'_>, rutas: State<'_, Rutas>, b: State<'_, Biblioteca>) -> Result<Response, String> {
    datos(&request, &rutas, &b).map(Response::new)
}
#[tauri::command(async)]
fn abrir_raw(ventana: WebviewWindow, request: Request<'_>, rutas: State<'_, Rutas>, b: State<'_, Biblioteca>, abierto: State<'_, Abierto>) -> Result<(), String> {
    let d = Arc::new(datos(&request, &rutas, &b)?);
    if cabecera(&request, "completo") == "1" {
        return compartir::enviar(&ventana, id(&request), raw::abrir(&d, false)?);
    }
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
fn abrir_tiff(ventana: WebviewWindow, request: Request<'_>, rutas: State<'_, Rutas>, b: State<'_, Biblioteca>) -> Result<(), String> {
    compartir::enviar(&ventana, id(&request), tif::abrir(&datos(&request, &rutas, &b)?)?)
}
#[tauri::command(async)]
fn buscar_caras(request: Request<'_>) -> Result<Vec<[f32; 4]>, String> {
    let n = |k| cabecera(&request, k).parse().unwrap_or(0);
    caras::buscar(cuerpo(&request)?, n("ancho"), n("alto"))
}

// ---- Biblioteca ----
#[tauri::command(async)]
fn listar_fotos(b: State<'_, Biblioteca>) -> Value {
    b.listar()
}
#[tauri::command(async)]
fn anadir_carpeta(b: State<'_, Biblioteca>) -> Result<bool, String> {
    let Some(p) = rfd::FileDialog::new().set_title("Añadir carpeta de fotos").pick_folder() else { return Ok(false) };
    let mut c = b.carpetas();
    if !c.iter().any(|q| mismo_archivo(q, &p)) {
        c.push(p);
        b.poner_carpetas(&c)?;
    }
    Ok(true)
}
/// Solo la quita de la lista: no borra nada del disco.
#[tauri::command(async)]
fn quitar_carpeta(indice: usize, b: State<'_, Biblioteca>) -> Result<(), String> {
    let mut c = b.carpetas();
    if indice < c.len() {
        c.remove(indice);
    }
    b.poner_carpetas(&c)
}
#[tauri::command(async)]
fn metadatos(ids: Vec<String>, b: State<'_, Biblioteca>) -> Value {
    json!(b.metas(&ids))
}
#[tauri::command(async)]
fn guardar_vista(request: Request<'_>, b: State<'_, Biblioteca>) -> Result<(), String> {
    b.guardar_vista(&cabecera(&request, "foto"), cuerpo(&request)?)
}
#[tauri::command(async)]
fn leer_datos(nombre: String, b: State<'_, Biblioteca>) -> Result<String, String> {
    b.leer_datos(&nombre)
}
#[tauri::command(async)]
fn guardar_datos(nombre: String, texto: String, b: State<'_, Biblioteca>) -> Result<(), String> {
    b.guardar_datos(&nombre, &texto)
}

// ---- Guardar ----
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
fn guardar(request: Request<'_>, rutas: State<'_, Rutas>, b: State<'_, Biblioteca>) -> Result<String, String> {
    // Se escribe en un archivo aparte y solo al terminar ocupa su sitio: nunca queda uno a medias.
    use std::io::Write;
    let ruta = rutas.destino.lock().unwrap().clone().ok_or("No se eligió dónde guardar.")?;
    let original = rutas.foto.lock().unwrap().as_deref().is_some_and(|p| mismo_archivo(p, &ruta))
        || biblioteca::id_de(&ruta).is_some_and(|i| b.ruta(&i).is_some_and(|p| mismo_archivo(&p, &ruta)));
    if original {
        return Err("Elige otro nombre: ese es un archivo original.".into());
    }
    let mut tmp = ruta.clone().into_os_string();
    tmp.push(".parcial");
    let primera = cabecera(&request, "primera") == "1";
    let r = std::fs::OpenOptions::new().create(primera).write(true).truncate(primera).append(!primera).open(&tmp)
        .and_then(|mut f| f.write_all(cuerpo(&request).unwrap_or_default()))
        .and_then(|_| if cabecera(&request, "ultima") == "1" { std::fs::rename(&tmp, &ruta) } else { Ok(()) });
    if let Err(e) = r {
        let _ = std::fs::remove_file(&tmp);
        return Err(format!("No se pudo guardar: {e}"));
    }
    Ok(nombre(&ruta))
}
#[tauri::command(async)]
fn elegir_carpeta_destino(rutas: State<'_, Rutas>) -> Option<String> {
    let p = rfd::FileDialog::new().set_title("Carpeta de destino").pick_folder()?;
    let n = nombre(&p);
    *rutas.carpeta.lock().unwrap() = Some(p);
    Some(n)
}
/// Guarda en la carpeta elegida sin pisar nunca un archivo que ya exista.
#[tauri::command(async)]
fn guardar_en_carpeta(request: Request<'_>, rutas: State<'_, Rutas>) -> Result<String, String> {
    let c = rutas.carpeta.lock().unwrap().clone().ok_or("No se eligió carpeta.")?;
    let p = biblioteca::libre(&c, &cabecera(&request, "nombre"));
    std::fs::write(&p, cuerpo(&request)?).map_err(|e| format!("No se pudo guardar: {e}"))?;
    Ok(nombre(&p))
}
/// Copia originales a la carpeta elegida, si se pide en una subcarpeta por foto. No mueve ni borra.
#[tauri::command(async)]
fn copiar_fotos(fotos: Vec<(String, String)>, rutas: State<'_, Rutas>, b: State<'_, Biblioteca>) -> Result<usize, String> {
    let c = rutas.carpeta.lock().unwrap().clone().ok_or("No se eligió carpeta.")?;
    let mut n = 0;
    for (id, sub) in fotos {
        let Some(p) = b.ruta(&id) else { continue };
        let d = if sub.is_empty() { c.clone() } else {
            let limpio: String = sub.chars().map(|x| if x.is_control() || "<>:\"/\\|?*.".contains(x) { '-' } else { x }).collect();
            c.join(limpio.trim())
        };
        std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
        std::fs::copy(&p, biblioteca::libre(&d, &nombre(&p))).map_err(|e| format!("No se pudo copiar {}: {e}", nombre(&p)))?;
        n += 1;
    }
    Ok(n)
}
#[tauri::command]
fn perfil_srgb() -> Result<Response, String> {
    let mut p = moxcms::ColorProfile::new_srgb();
    p.cicp = None;
    p.encode().map(Response::new).map_err(|e| format!("{e:?}"))
}

/// http://foto.localhost/<vista|original>/<id>?l=<lado>
fn servir(b: &Biblioteca, uri: &tauri::http::Uri) -> tauri::http::Response<Vec<u8>> {
    let mut t = uri.path().trim_start_matches('/').split('/');
    let (tipo, id) = (t.next().unwrap_or_default(), t.next().unwrap_or_default());
    let lado = uri.query().and_then(|q| q.split('&').find_map(|p| p.strip_prefix("l="))).and_then(|v| v.parse().ok()).unwrap_or(400);
    let r = tauri::http::Response::builder().header("Access-Control-Allow-Origin", "*");
    match b.miniatura(tipo, id, lado) {
        Ok(j) => r.header("Content-Type", "image/jpeg").header("Cache-Control", "max-age=86400").body(j),
        Err(e) => r.status(404).header("Content-Type", "text/plain; charset=utf-8").body(e.into_bytes()),
    }.unwrap()
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    // Medición sin ventana: aurora-aleli.exe --medir foto.cr3
    if a.len() == 3 && a[1] == "--medir" {
        return medir(Path::new(&a[2]));
    }
    let rutas = Rutas::default();
    *rutas.foto.lock().unwrap() = a.get(1).map(PathBuf::from).filter(|p| p.is_file());
    let raiz = biblioteca::raiz_datos();
    // Las miniaturas dejan libre medio procesador para que la ventana siga fluida.
    let hilos = std::thread::available_parallelism().map_or(2, |n| (n.get() / 2).max(2));
    let pool = rayon::ThreadPoolBuilder::new().num_threads(hilos).build().expect("no se pudieron crear los hilos");
    tauri::Builder::default()
        .manage(Abierto::default())
        .manage(rutas)
        .manage(Biblioteca::nueva(raiz.clone()))
        .register_asynchronous_uri_scheme_protocol("foto", move |ctx, pide, responde| {
            let app = ctx.app_handle().clone();
            pool.spawn(move || responde.respond(servir(&app.state::<Biblioteca>(), pide.uri())));
        })
        .setup(move |app| {
            let c = app.config().app.windows[0].clone();
            WebviewWindowBuilder::from_config(app.handle(), &c)?.data_directory(raiz.join("navegador")).build()?;
            Ok(())
        })
        .on_window_event(|v, e| {
            let WindowEvent::DragDrop(e) = e else { return };
            let _ = match e {
                DragDropEvent::Enter { .. } => v.emit("arrastre", true),
                DragDropEvent::Leave => v.emit("arrastre", false),
                DragDropEvent::Drop { paths, .. } => {
                    let _ = v.emit("arrastre", false);
                    let b = v.state::<Biblioteca>();
                    if let Some(d) = paths.iter().find(|p| p.is_dir()) {
                        let mut c = b.carpetas();
                        if !c.iter().any(|q| mismo_archivo(q, d)) {
                            c.push(d.clone());
                            let _ = b.poner_carpetas(&c);
                        }
                        let _ = v.emit("carpeta", nombre(d));
                        return;
                    }
                    let Some(p) = paths.iter().find(|p| p.is_file()) else { return };
                    let x = elegida(p, &b);
                    *v.state::<Rutas>().foto.lock().unwrap() = Some(p.clone());
                    v.emit("soltada", x)
                }
                _ => Ok(()),
            };
        })
        .invoke_handler(tauri::generate_handler![
            elegir_foto, foto_inicial, elegir_id, leer_foto, abrir_raw, completar_raw, abrir_tiff, buscar_caras,
            listar_fotos, anadir_carpeta, quitar_carpeta, metadatos, guardar_vista, leer_datos, guardar_datos,
            elegir_destino, guardar, elegir_carpeta_destino, guardar_en_carpeta, copiar_fotos, perfil_srgb
        ])
        .run(tauri::generate_context!())
        .expect("no se pudo abrir la ventana");
}

fn medir(ruta: &Path) {
    println!("{:?}", meta::leer(ruta));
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
