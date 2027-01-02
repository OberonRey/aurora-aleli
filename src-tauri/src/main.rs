#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! Aurora Aleli: ventana y funciones nativas. Todo el color se procesa en la interfaz, con la tarjeta gráfica.
use libz_sys as _; // LibRaw la necesita para los DNG comprimidos

mod biblioteca;
mod correccion;
mod caras;
mod copias;
mod descarga;
mod compartir;
mod foto;
mod ia;
mod lightroom;
mod memoria;
mod meta;
mod partidas;
mod oido;
mod raw;
mod red;
mod tif;
mod unica;

use std::{path::{Path, PathBuf}, sync::{atomic::{AtomicU32, Ordering}, Arc, Mutex}};

use biblioteca::Biblioteca;
use lightroom::Lightroom;
use serde_json::{json, Value};
use tauri::{ipc::{InvokeBody, Request, Response}, DragDropEvent, Emitter, Manager, State, WebviewWindow, WebviewWindowBuilder, WindowEvent};

/// Rutas elegidas por el usuario. La interfaz nunca indica rutas: solo puede leer y escribir estas.
#[derive(Default)]
struct Rutas {
    foto: Mutex<Option<PathBuf>>,
    destino: Mutex<Option<PathBuf>>,
    carpeta: Mutex<Option<PathBuf>>,
    /// Foto de Lightroom que se está devolviendo: su copia sí se puede sustituir.
    vuelta: Mutex<Option<String>>,
    /// Bytes que pueden ocupar las fotos de partida de Lightroom.
    tope: std::sync::atomic::AtomicU64,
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
    if cabecera(&request, "completo") != "2" {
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

// ---- IA en este PC ----
#[tauri::command]
fn ia_estado() -> Value {
    ia::estado()
}
/// Número de la limpieza en marcha; 0 si se canceló.
#[derive(Default)]
struct Limpieza(AtomicU32);
/// Revela otra vez el RAW quitando el ruido antes de formar el color. Va avisando con `avance-raw`.
#[tauri::command(async)]
fn limpiar_raw(ventana: WebviewWindow, request: Request<'_>, rutas: State<'_, Rutas>, b: State<'_, Biblioteca>, m: State<'_, ia::Ia>, l: State<'_, Limpieza>) -> Result<(), String> {
    let (n, d) = (id(&request), datos(&request, &rutas, &b)?);
    l.0.store(n, Ordering::Relaxed);
    let f = raw::abrir_limpio(&d, &mut |x| m.raw(x, &mut |v| {
        let _ = ventana.emit("avance-raw", json!({ "id": n, "v": v }));
        l.0.load(Ordering::Relaxed) == n
    }))?;
    compartir::enviar(&ventana, n, f)
}
#[tauri::command]
fn cancelar_raw(l: State<'_, Limpieza>) {
    l.0.store(0, Ordering::Relaxed);
}
/// `cual`: distancia, sujeto, forma, ruido, escena u objeto. El cuerpo es la imagen y la respuesta, su mapa.
#[tauri::command(async)]
fn ia_mirar(request: Request<'_>, m: State<'_, ia::Ia>) -> Result<Response, String> {
    let n = |k| cabecera(&request, k).parse::<usize>().unwrap_or(0);
    let (d, w, h) = (cuerpo(&request)?, n("ancho"), n("alto"));
    match cabecera(&request, "cual").as_str() {
        "distancia" => m.distancia(d, w, h),
        "sujeto" => m.sujeto(d),
        "forma" => m.forma(d, w, h),
        "ruido" => m.ruido(d, w, h),
        "escena" => m.escena(d),
        "objeto" => { let n = |k| cabecera(&request, k).parse::<f32>().unwrap_or(0.0); m.objeto(n("x"), n("y"), n("talla") as u8) }
        "subtitulos" => m.escuchar(d, &cabecera(&request, "idioma")),
        _ => Err("Modelo desconocido.".into()),
    }.map(Response::new)
}
#[tauri::command(async)]
fn ia_soltar(cual: String, m: State<'_, ia::Ia>) {
    m.soltar(&cual);
}

#[tauri::command]
fn modelos_lista() -> Value {
    descarga::lista()
}
/// Descarga los modelos que la persona ha aceptado. Va avisando con `descarga`.
#[tauri::command(async)]
fn modelos_bajar(cuales: Vec<String>, app: tauri::AppHandle, d: State<'_, descarga::Descarga>) -> Result<bool, String> {
    let mut t = std::time::Instant::now();
    d.bajar(&cuales, &mut |v, de| if v == de || t.elapsed().as_millis() > 150 {
        t = std::time::Instant::now();
        let _ = app.emit("descarga", json!({ "v": v, "de": de }));
    })
}
#[tauri::command]
fn modelos_cancelar(d: State<'_, descarga::Descarga>) {
    d.cancelar();
}
#[tauri::command(async)]
fn modelos_quitar(cual: String, m: State<'_, ia::Ia>) -> Result<(), String> {
    m.soltar(&cual);
    descarga::quitar(&cual)
}

// ---- Versión nueva ----
#[tauri::command(async)]
fn version_ultima() -> Result<Value, String> {
    red::version()
}
#[tauri::command]
fn version_pagina() -> Result<(), String> {
    red::abrir_pagina()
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
fn guardar_referencia(request: Request<'_>, b: State<'_, Biblioteca>) -> Result<Value, String> {
    b.guardar_referencia(&cabecera(&request, "id"), cuerpo(&request)?)
}
const VIDEOS: &[&str] = &["mp4", "m4v", "mov", "webm", "mkv"];
const SONIDOS: &[&str] = &["mp3", "m4a", "aac", "wav", "ogg", "opus", "flac"];
#[tauri::command(async)]
fn elegir_medios(sonido: bool, b: State<'_, Biblioteca>) -> Result<Vec<Value>, String> {
    let (t, n, e) = if sonido { ("Añadir música o sonido", "Sonido", SONIDOS) } else { ("Añadir vídeos", "Vídeo", VIDEOS) };
    let d = rfd::FileDialog::new().set_title(t).add_filter(n, e);
    let l = if sonido { d.pick_file().map(|p| vec![p]) } else { d.pick_files() };
    b.anotar_medios(&l.unwrap_or_default())
}
/// Guarda lo grabado con el micrófono junto a los datos del usuario y lo anota como un sonido más.
#[tauri::command(async)]
fn guardar_grabacion(request: Request<'_>, b: State<'_, Biblioteca>) -> Result<Vec<Value>, String> {
    b.guardar_grabacion(cuerpo(&request)?)
}
#[tauri::command(async)]
fn leer_datos(nombre: String, b: State<'_, Biblioteca>) -> Result<String, String> {
    b.leer_datos(&nombre)
}
#[tauri::command(async)]
fn guardar_datos(nombre: String, texto: String, b: State<'_, Biblioteca>) -> Result<(), String> {
    b.guardar_datos(&nombre, &texto)
}

#[tauri::command(async)]
fn copias_lista(b: State<'_, Biblioteca>) -> Vec<Value> {
    copias::lista(&b.raiz)
}
#[tauri::command(async)]
fn copia_guardar(b: State<'_, Biblioteca>) -> Result<Option<String>, String> {
    let Some(d) = rfd::FileDialog::new().set_title("Dónde guardar la copia").pick_folder() else { return Ok(None) };
    copias::guardar_en(&b.raiz, &d).map(Some)
}
/// Recupera una copia automática por su nombre o, sin nombre, la carpeta que elija el usuario.
#[tauri::command(async)]
fn copia_recuperar(nombre: String, b: State<'_, Biblioteca>) -> Result<Option<Value>, String> {
    let d = if nombre.is_empty() {
        let Some(d) = rfd::FileDialog::new().set_title("Elige la carpeta de la copia").pick_folder() else { return Ok(None) };
        d
    } else { copias::de_lista(&b.raiz, &nombre).ok_or("Esa copia ya no existe.")? };
    copias::recuperar(&b, &d).map(Some)
}

// ---- Guardar ----
#[tauri::command(async)]
fn elegir_destino(nombre: String, extension: String, rutas: State<'_, Rutas>) -> bool {
    let carpeta = rutas.foto.lock().unwrap().as_deref().and_then(Path::parent).map(Path::to_owned);
    let mut d = rfd::FileDialog::new()
        .set_title(if extension == "mp4" { "Guardar vídeo" } else { "Exportar foto" })
        .set_file_name(&nombre)
        .add_filter(extension.to_uppercase(), &[&extension]);
    if let Some(c) = carpeta {
        d = d.set_directory(c);
    }
    let ruta = d.save_file();
    *rutas.vuelta.lock().unwrap() = None;
    let hay = ruta.is_some();
    *rutas.destino.lock().unwrap() = ruta;
    hay
}
#[tauri::command(async)]
fn guardar(request: Request<'_>, rutas: State<'_, Rutas>, b: State<'_, Biblioteca>, lr: State<'_, Lightroom>) -> Result<String, String> {
    // Se escribe en un archivo aparte y solo al terminar ocupa su sitio: nunca queda uno a medias.
    use std::io::Write;
    let ruta = rutas.destino.lock().unwrap().clone().ok_or("No se eligió dónde guardar.")?;
    let vuelta = rutas.vuelta.lock().unwrap().clone();
    let original = vuelta.is_none() && (rutas.foto.lock().unwrap().as_deref().is_some_and(|p| mismo_archivo(p, &ruta))
        || b.clave(&ruta).is_some_and(|i| b.ruta(&i).is_some_and(|p| mismo_archivo(&p, &ruta))));
    if original {
        return Err("Elige otro nombre: ese es un archivo original.".into());
    }
    let mut tmp = ruta.clone().into_os_string();
    tmp.push(".parcial");
    let tmp = PathBuf::from(tmp);
    let primera = cabecera(&request, "primera") == "1";
    if let (Some(id), "1") = (&vuelta, cabecera(&request, "ultima").as_str()) {
        lr.poner_a_salvo(id, rutas.tope.load(std::sync::atomic::Ordering::Relaxed), &b);
    }
    let r = std::fs::OpenOptions::new().create(primera).write(true).truncate(primera).append(!primera).open(&tmp)
        .and_then(|mut f| f.write_all(cuerpo(&request).unwrap_or_default()))
        .and_then(|_| if cabecera(&request, "ultima") == "1" { sustituir(&tmp, &ruta, vuelta.is_some()) } else { Ok(()) });
    if let Err(e) = r {
        let _ = std::fs::remove_file(&tmp);
        return Err(format!("No se pudo guardar: {e}"));
    }
    if let (Some(id), "1") = (vuelta, cabecera(&request, "ultima").as_str()) {
        lr.terminar(&id, true);
    }
    Ok(nombre(&ruta))
}
/// Lightroom puede tener abierta su copia, y entonces Windows no deja cambiar un archivo por otro, pero sí escribir en él.
fn sustituir(tmp: &Path, ruta: &Path, de_lightroom: bool) -> std::io::Result<()> {
    std::fs::rename(tmp, ruta).or_else(|e| if de_lightroom { std::fs::copy(tmp, ruta)?; std::fs::remove_file(tmp) } else { Err(e) })
}

// ---- Lightroom ----
/// Fotos que han llegado al programa, de Lightroom o de Windows, y aún no se han abierto.
#[tauri::command]
fn recibidas(lr: State<'_, Lightroom>) -> Vec<Value> {
    lr.recoger()
}
#[tauri::command(async)]
fn lightroom_destino(id: String, confirmado: bool, tope: f64, lr: State<'_, Lightroom>, rutas: State<'_, Rutas>) -> Result<String, String> {
    let (ruta, marca) = lr.destino(&id, confirmado)?;
    rutas.tope.store((tope.max(0.0) * 1e9) as u64, std::sync::atomic::Ordering::Relaxed);
    *rutas.destino.lock().unwrap() = Some(ruta);
    *rutas.vuelta.lock().unwrap() = Some(id);
    Ok(marca)
}
#[tauri::command]
fn lightroom_a_salvo(id: String, lr: State<'_, Lightroom>) -> bool {
    lr.a_salvo(&id)
}
/// Gigas que ocupan las fotos de partida. Con `vaciar`, las borra antes.
#[tauri::command(async)]
fn lightroom_partidas(vaciar: bool, b: State<'_, Biblioteca>) -> f64 {
    let p = partidas::Partidas { raiz: b.raiz.clone() };
    if vaciar {
        p.vaciar();
    }
    p.ocupado() as f64 / 1e9
}
#[tauri::command(async)]
fn lightroom_omitir(id: String, lr: State<'_, Lightroom>) {
    lr.terminar(&id, false);
}
#[tauri::command(async)]
fn lightroom_xmp(id: String, lr: State<'_, Lightroom>) -> Response {
    Response::new(lr.xmp(&id))
}
/// Trae al frente la ventana de Lightroom, si está abierta.
#[tauri::command]
fn lightroom_ver() {
    use windows::{core::w, Win32::UI::WindowsAndMessaging::{FindWindowW, IsIconic, SetForegroundWindow, ShowWindow, SW_RESTORE}};
    // SAFETY: la ventana se busca por su clase y solo se usa si existe.
    unsafe {
        if let Ok(v) = FindWindowW(w!("AgWinMainFrame"), None) {
            if IsIconic(v).as_bool() {
                let _ = ShowWindow(v, SW_RESTORE);
            }
            let _ = SetForegroundWindow(v);
        }
    }
}
#[tauri::command(async)]
fn lightroom_estado() -> Result<Value, String> {
    let (c, e) = (lightroom::carpeta(), programa()?);
    Ok(json!({ "hay": c.is_dir(), "conectado": lightroom::conectado(&c, &e) }))
}
#[tauri::command(async)]
fn lightroom_conectar(si: bool) -> Result<(), String> {
    let (c, e) = (lightroom::carpeta(), programa()?);
    if si { lightroom::conectar(&c, &e) } else { lightroom::desconectar(&c, &e) }
}
/// El programa con su nombre de siempre, aunque lo haya abierto Lightroom.
fn programa() -> Result<PathBuf, String> {
    let e = std::env::current_exe().map_err(|e| e.to_string())?;
    Ok(if lightroom::llamado_por_lightroom() { e.with_file_name("Aurora Aleli.exe") } else { e })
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
fn perfil_color(cual: &str) -> Result<Response, String> {
    let mut p = match cual {
        "srgb" => moxcms::ColorProfile::new_srgb(),
        "p3" => moxcms::ColorProfile::new_display_p3(),
        "adobe" => moxcms::ColorProfile::new_adobe_rgb(),
        _ => return Err("Perfil desconocido.".into()),
    };
    p.cicp = None;
    p.encode().map(Response::new).map_err(|e| format!("{e:?}"))
}

/// Un trozo de un vídeo o sonido: el reproductor pide solo lo que necesita.
fn servir_medio(b: &Biblioteca, id: &str, rango: Option<&str>) -> Result<tauri::http::Response<Vec<u8>>, String> {
    use std::io::{Read, Seek, SeekFrom};
    let p = b.medios().remove(id).ok_or("Archivo desconocido.")?;
    let mut f = std::fs::File::open(&p).map_err(|_| "El archivo ya no está en su sitio.")?;
    let total = f.metadata().map_err(|e| e.to_string())?.len();
    let r = tauri::http::Response::builder().header("Access-Control-Allow-Origin", "*").header("Accept-Ranges", "bytes").header("Content-Type", match meta::extension(&p).as_str() {
        "webm" => "video/webm", "mkv" => "video/x-matroska", "mp4" | "m4v" | "mov" => "video/mp4",
        "mp3" => "audio/mpeg", "wav" => "audio/wav", "ogg" | "opus" => "audio/ogg", "flac" => "audio/flac", _ => "audio/mp4",
    });
    let (a, z) = rango.and_then(|r| r.strip_prefix("bytes=")).and_then(|r| r.split_once('-')).map_or((0, None), |(a, z)| (a.parse::<u64>().unwrap_or(0), z.parse::<u64>().ok()));
    if a >= total {
        return r.status(416).header("Content-Range", format!("bytes */{total}")).body(vec![]).map_err(|e| e.to_string());
    }
    if rango.is_none() && total > 800 << 20 {
        return r.status(413).body(vec![]).map_err(|e| e.to_string());
    }
    let tope = if rango.is_some() { a + (4 << 20) - 1 } else { total - 1 };
    let z = z.unwrap_or(u64::MAX).min(total - 1).min(tope);
    let mut d = vec![0; (z - a + 1) as usize];
    f.seek(SeekFrom::Start(a)).and_then(|_| f.read_exact(&mut d)).map_err(|e| e.to_string())?;
    let r = if rango.is_some() { r.status(206).header("Content-Range", format!("bytes {a}-{z}/{total}")) } else { r };
    r.body(d).map_err(|e| e.to_string())
}

/// http://foto.localhost/<vista|original|ref|medio>/<id>?l=<lado>
fn servir(b: &Biblioteca, pide: &tauri::http::Request<Vec<u8>>) -> tauri::http::Response<Vec<u8>> {
    let uri = pide.uri();
    let mut t = uri.path().trim_start_matches('/').split('/');
    let (tipo, id) = (t.next().unwrap_or_default(), t.next().unwrap_or_default());
    let lado = uri.query().and_then(|q| q.split('&').find_map(|p| p.strip_prefix("l="))).and_then(|v| v.parse().ok()).unwrap_or(400);
    let r = tauri::http::Response::builder().header("Access-Control-Allow-Origin", "*");
    if tipo == "medio" {
        let rango = pide.headers().get("range").and_then(|v| v.to_str().ok());
        return servir_medio(b, id, rango).unwrap_or_else(|e| r.status(404).header("Content-Type", "text/plain; charset=utf-8").body(e.into_bytes()).unwrap());
    }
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
    // Limpieza de un RAW sin ventana: aurora-aleli.exe --medir-raw foto.arw salida (RGB de 16 bits en coma flotante; con y sin limpiar)
    if a.len() == 4 && a[1] == "--medir-raw" {
        return medir_raw(Path::new(&a[2]), &a[3]);
    }
    // Medición de la IA: aurora-aleli.exe --medir-ia ancho alto entrada salida (RGBA o RGB de 16 bits)
    if a.len() == 7 && a[1] == "--medir-ia" {
        return medir_ia(&a[2], a[3].parse().unwrap_or(0), a[4].parse().unwrap_or(0), &a[5], &a[6]);
    }
    // Los usan el instalador y el desinstalador.
    if a.len() == 2 && (a[1] == "--conectar-lightroom" || a[1] == "--desconectar-lightroom") {
        let r = programa().and_then(|e| if a[1].starts_with("--c") { lightroom::conectar(&lightroom::carpeta(), &e) } else { lightroom::desconectar(&lightroom::carpeta(), &e) });
        if let Err(e) = &r { eprintln!("{e}"); }
        std::process::exit(r.is_err() as i32);
    }
    let raiz = biblioteca::raiz_datos();
    let de_lightroom = lightroom::llamado_por_lightroom();
    let Some(aviso) = unica::primera(&raiz, &a[1..], de_lightroom) else { return };
    if let Ok(e) = std::env::current_exe() { lightroom::al_dia(&e); }
    let rutas = Rutas::default();
    copias::diaria(&raiz);
    // Las miniaturas dejan libre medio procesador para que la ventana siga fluida.
    let hilos = std::thread::available_parallelism().map_or(2, |n| (n.get() / 2).max(2));
    let pool = rayon::ThreadPoolBuilder::new().num_threads(hilos).build().expect("no se pudieron crear los hilos");
    tauri::Builder::default()
        .manage(Abierto::default())
        .manage(rutas)
        .manage(ia::Ia::default())
        .manage(Limpieza::default())
        .manage(descarga::Descarga::default())
        .manage(Biblioteca::nueva(raiz.clone()))
        .manage(Lightroom::default())
        .register_asynchronous_uri_scheme_protocol("foto", move |ctx, pide, responde| {
            let app = ctx.app_handle().clone();
            pool.spawn(move || responde.respond(servir(&app.state::<Biblioteca>(), &pide)));
        })
        .setup(move |app| {
            let c = app.config().app.windows[0].clone();
            WebviewWindowBuilder::from_config(app.handle(), &c)?.data_directory(raiz.join("navegador")).build()?;
            app.state::<Lightroom>().recibir(lightroom::entender(&a[1..], de_lightroom), &app.state::<Biblioteca>());
            let h = app.handle().clone();
            unica::escuchar(&raiz, aviso, move |args, lr| {
                h.state::<Lightroom>().recibir(lightroom::entender(&args, lr), &h.state::<Biblioteca>());
                let _ = h.emit("recibidas", ());
                if let Some(v) = h.get_webview_window("main") {
                    if v.is_minimized().unwrap_or(false) { let _ = v.unminimize(); }
                    let _ = v.set_focus();
                }
            });
            Ok(())
        })
        .on_window_event(|v, e| {
            if let WindowEvent::Destroyed = e { v.state::<Lightroom>().cerrar(); }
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
                    let x: Vec<Value> = paths.iter().filter(|p| p.is_file()).map(|p| elegida(p, &b)).collect();
                    *v.state::<Rutas>().foto.lock().unwrap() = Some(p.clone());
                    v.emit("soltada", x)
                }
                _ => Ok(()),
            };
        })
        .invoke_handler(tauri::generate_handler![
            recibidas, lightroom_a_salvo, lightroom_partidas, lightroom_destino, lightroom_omitir, lightroom_xmp, lightroom_ver, lightroom_estado, lightroom_conectar,
            elegir_foto, elegir_id, leer_foto, abrir_raw, completar_raw, limpiar_raw, cancelar_raw, abrir_tiff, buscar_caras,
            listar_fotos, anadir_carpeta, quitar_carpeta, metadatos, guardar_vista, guardar_referencia, elegir_medios, guardar_grabacion, leer_datos, guardar_datos,
            copias_lista, copia_guardar, copia_recuperar,
            elegir_destino, guardar, elegir_carpeta_destino, guardar_en_carpeta, copiar_fotos, perfil_color,
            ia_estado, ia_mirar, ia_soltar, modelos_lista, modelos_bajar, modelos_cancelar, modelos_quitar, version_ultima, version_pagina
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

fn crudo(p: &[half::f16]) -> Vec<u8> {
    p.iter().flat_map(|v| v.to_le_bytes()).collect()
}
fn medir_raw(ruta: &Path, sale: &str) {
    let (m, d) = (ia::Ia::default(), std::fs::read(ruta).expect("no se pudo leer"));
    let t = std::time::Instant::now();
    let f = raw::abrir(&d, false).expect("no se pudo abrir");
    println!("normal {:?} {}x{}", t.elapsed(), f.ancho, f.alto);
    std::fs::write(format!("{sale}-normal.f16"), crudo(&f.pixeles)).expect("no se pudo guardar");
    let t = std::time::Instant::now();
    match raw::abrir_limpio(&d, &mut |x| m.raw(x, &mut |_| true)) {
        Ok(f) => { println!("limpio {:?}", t.elapsed()); std::fs::write(format!("{sale}-limpio.f16"), crudo(&f.pixeles)).expect("no se pudo guardar"); }
        Err(e) => println!("error: {e}"),
    }
}

fn medir_ia(cual: &str, w: usize, h: usize, entra: &str, sale: &str) {
    let (m, d) = (ia::Ia::default(), std::fs::read(entra).expect("no se pudo leer"));
    for vez in 0..3u8 {
        let t = std::time::Instant::now();
        let r = match cual { "distancia" => m.distancia(&d, w, h), "sujeto" => m.sujeto(&d), "objeto" => m.escena(&d).and_then(|_| m.objeto(0.5, 0.5, vez)), _ => m.ruido(&d, w, h) };
        println!("{cual} {vez}: {:?} {:?}", t.elapsed(), r.as_ref().map(Vec::len));
        if let (0, Ok(r)) = (vez, r) { std::fs::write(sale, r).expect("no se pudo guardar"); }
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
