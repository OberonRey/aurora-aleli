//! Carpetas de fotos, miniaturas y todo lo que la app guarda. Los originales solo se leen.
use std::{
    collections::{HashMap, HashSet},
    fs,
    io::Cursor,
    path::{Path, PathBuf},
    sync::Mutex,
};

use image::{codecs::jpeg::JpegEncoder, metadata::Orientation, DynamicImage, ImageDecoder, ImageEncoder, ImageReader};
use rayon::prelude::*;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::meta::{self, Meta};

pub const DATOS: &[&str] = &["recetas", "tableros", "calendario", "libros", "mockups", "preferencias", "estrellas", "marcas", "versiones", "preajustes", "luts", "referencias", "publicaciones", "collages", "videos"];

/// Lo que permite reconocer una foto aunque le cambien el nombre.
#[derive(Clone, Default, PartialEq, Serialize, Deserialize)]
struct Ficha {
    ruta: PathBuf,
    tam: u64,
    huella: String,
}
/// Resumen del contenido: dos trozos del archivo, lejos de la cabecera. Dos fotos de una ráfaga pesan igual, pero no lo comparten.
fn huella(p: &Path) -> Option<(u64, String)> {
    use std::io::{Read, Seek, SeekFrom};
    let mut f = fs::File::open(p).ok()?;
    let n = f.metadata().ok()?.len();
    let mut h = 0xcbf2_9ce4_8422_2325u64;
    for (desde, cuanto) in [(n / 2, 32_768u64), (n.saturating_sub(16_384), 16_384)] {
        f.seek(SeekFrom::Start(desde)).ok()?;
        let mut b = Vec::new();
        f.by_ref().take(cuanto).read_to_end(&mut b).ok()?;
        for x in b {
            h = (h ^ x as u64).wrapping_mul(0x0000_0100_0000_01b3);
        }
    }
    Some((n, format!("{h:016x}")))
}

pub struct Biblioteca {
    pub raiz: PathBuf,
    pub fotos: Mutex<HashMap<String, PathBuf>>,
    metas: Mutex<HashMap<String, Meta>>,
    fichas: Mutex<HashMap<String, Ficha>>,
    /// Clave que tendría el archivo por su nombre actual -> clave con la que se conoce la foto.
    alias: Mutex<HashMap<String, String>>,
}

/// Junto al programa si se puede escribir ahí; si no, en la carpeta de datos del usuario.
pub fn raiz_datos() -> PathBuf {
    let junto = std::env::current_exe().ok().and_then(|p| p.parent().map(|d| d.join("Datos")));
    if let Some(d) = junto {
        let prueba = d.join(".prueba");
        if fs::create_dir_all(&d).is_ok() && fs::write(&prueba, b"").is_ok() {
            let _ = fs::remove_file(prueba);
            return d;
        }
    }
    PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default()).join("Aurora Aleli")
}

/// Se escribe aparte y se cambia de golpe: un corte de luz no deja el archivo a medias.
pub fn escribir(ruta: &Path, datos: &[u8]) -> Result<(), String> {
    let tmp = ruta.with_extension(format!("tmp{:?}", std::thread::current().id()).replace(['(', ')'], ""));
    fs::write(&tmp, datos).and_then(|_| fs::rename(&tmp, ruta)).map_err(|e| format!("No se pudo guardar: {e}"))
}

pub fn leer_json<T: serde::de::DeserializeOwned + Default>(p: &Path) -> T {
    fs::read(p).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

/// Nombre, tamaño y fecha identifican la foto aunque cambie de carpeta.
pub fn id_de(p: &Path) -> Option<String> {
    let m = fs::metadata(p).ok()?;
    let s = m.modified().ok()?.duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_secs());
    let mut h = 0xcbf2_9ce4_8422_2325u64;
    for b in format!("{}|{}|{s}", p.file_name()?.to_string_lossy().to_lowercase(), m.len()).bytes() {
        h = (h ^ b as u64).wrapping_mul(0x0000_0100_0000_01b3);
    }
    Some(format!("{h:016x}"))
}

fn recorrer(d: &Path, fondo: u8, sale: &mut Vec<PathBuf>) {
    let Ok(l) = fs::read_dir(d) else { return };
    for e in l.flatten() {
        let (p, n) = (e.path(), e.file_name());
        if n.to_string_lossy().starts_with(['.', '$']) {
            continue;
        }
        match e.file_type() {
            Ok(t) if t.is_dir() && fondo > 0 => recorrer(&p, fondo - 1, sale),
            Ok(t) if t.is_file() && crate::FOTOS.contains(&meta::extension(&p).as_str()) => sale.push(p),
            _ => {}
        }
    }
}

impl Biblioteca {
    pub fn nueva(raiz: PathBuf) -> Self {
        for d in ["miniaturas", "vistas", "referencias"] {
            let _ = fs::create_dir_all(raiz.join(d));
        }
        let b = Self { fotos: Mutex::default(), metas: Mutex::new(leer_json(&raiz.join("miniaturas/datos.json"))), fichas: Mutex::default(), alias: Mutex::default(), raiz };
        b.releer();
        b
    }
    /// Vuelve a leer las claves del disco, por ejemplo tras recuperar una copia.
    pub fn releer(&self) {
        *self.fichas.lock().unwrap() = leer_json(&self.raiz.join("fichas.json"));
        *self.alias.lock().unwrap() = leer_json(&self.raiz.join("alias.json"));
    }
    /// Clave de un archivo, teniendo en cuenta los cambios de nombre ya conocidos.
    pub fn clave(&self, p: &Path) -> Option<String> {
        let id = id_de(p)?;
        Some(self.alias.lock().unwrap().get(&id).cloned().unwrap_or(id))
    }
    /// Entre las fotos que ya no están en su sitio, busca las que tienen el mismo contenido que los archivos `nuevos`.
    fn reconocer(&self, nuevos: &[(String, PathBuf)], presentes: &HashSet<String>) -> HashMap<String, String> {
        let fichas = self.fichas.lock().unwrap();
        let mut por_tam: HashMap<u64, Vec<(&String, &Ficha)>> = HashMap::new();
        for (id, f) in fichas.iter().filter(|(id, _)| !presentes.contains(*id)) {
            por_tam.entry(f.tam).or_default().push((id, f));
        }
        let mut usadas = HashSet::new();
        let mut sale = HashMap::new();
        for (id, p) in nuevos {
            let Some(l) = fs::metadata(p).ok().and_then(|m| por_tam.get(&m.len())) else { continue };
            let Some((_, h)) = huella(p) else { continue };
            if let Some((vieja, _)) = l.iter().find(|(k, f)| f.huella == h && !usadas.contains(*k) && !f.ruta.exists()) {
                usadas.insert((*vieja).clone());
                sale.insert(id.clone(), (*vieja).clone());
            }
        }
        sale
    }
    fn unir(&self, nuevas: HashMap<String, String>) {
        if nuevas.is_empty() {
            return;
        }
        let mut a = self.alias.lock().unwrap();
        a.extend(nuevas);
        let _ = escribir(&self.raiz.join("alias.json"), &serde_json::to_vec(&*a).unwrap());
    }
    fn fichar(&self, id: &str, p: &Path) -> bool {
        let sabida = self.fichas.lock().unwrap().get(id).cloned();
        let n = match sabida {
            Some(f) if f.ruta == p => return false,
            Some(f) => Ficha { ruta: p.to_owned(), ..f },
            None => { let Some((tam, huella)) = huella(p) else { return false }; Ficha { ruta: p.to_owned(), tam, huella } }
        };
        self.fichas.lock().unwrap().insert(id.to_owned(), n);
        true
    }
    fn guardar_fichas(&self) {
        let b = serde_json::to_vec(&*self.fichas.lock().unwrap()).unwrap();
        let _ = escribir(&self.raiz.join("fichas.json"), &b);
    }
    pub fn anotar(&self, p: &Path) -> Option<String> {
        let mut id = self.clave(p)?;
        if !self.fichas.lock().unwrap().contains_key(&id) {
            let r = self.reconocer(&[(id.clone(), p.to_owned())], &HashSet::new());
            let vieja = r.get(&id).cloned();
            self.unir(r);
            id = vieja.unwrap_or(id);
        }
        if self.fichar(&id, p) {
            self.guardar_fichas();
        }
        self.fotos.lock().unwrap().insert(id.clone(), p.to_owned());
        Some(id)
    }
    pub fn ruta(&self, id: &str) -> Option<PathBuf> {
        self.fotos.lock().unwrap().get(id).cloned()
    }
    pub fn carpetas(&self) -> Vec<PathBuf> {
        fs::read(self.raiz.join("carpetas.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
    }
    pub fn poner_carpetas(&self, c: &[PathBuf]) -> Result<(), String> {
        escribir(&self.raiz.join("carpetas.json"), &serde_json::to_vec(c).unwrap())
    }
    pub fn listar(&self) -> Value {
        let mut todas = Vec::new();
        let mut carpetas = Vec::new();
        for (i, c) in self.carpetas().into_iter().enumerate() {
            let mut l = Vec::new();
            recorrer(&c, 6, &mut l);
            carpetas.push(json!({ "nombre": crate::nombre(&c), "ruta": c.to_string_lossy(), "fotos": l.len(), "existe": c.is_dir() }));
            todas.extend(l.into_iter().map(|p| (i, p)));
        }
        let mut con: Vec<_> = todas.into_par_iter().filter_map(|(i, p)| Some((self.clave(&p)?, i, p))).collect();
        // Archivos que no conocíamos: quizá son fotos ya reveladas a las que han cambiado el nombre.
        let presentes: HashSet<String> = con.iter().map(|x| x.0.clone()).collect();
        let nuevos: Vec<_> = { let f = self.fichas.lock().unwrap(); con.iter().filter(|x| !f.contains_key(&x.0)).map(|x| (x.0.clone(), x.2.clone())).collect() };
        let viejas = self.reconocer(&nuevos, &presentes);
        for x in con.iter_mut() {
            if let Some(v) = viejas.get(&x.0) {
                x.0 = v.clone();
            }
        }
        self.unir(viejas);
        // Las que ya tienen ficha solo actualizan su ruta. Las demás se fichan al leer sus datos, sin retrasar la lista.
        let movidas = con.iter().filter(|x| { let hay = self.fichas.lock().unwrap().contains_key(&x.0); hay && self.fichar(&x.0, &x.2) }).count();
        if movidas > 0 {
            self.guardar_fichas();
        }
        let (metas, fichas) = (self.metas.lock().unwrap(), self.fichas.lock().unwrap());
        let mut vistas = HashSet::new();
        let fotos: Vec<Value> = con.iter().filter(|x| vistas.insert(x.0.clone())).map(|(id, i, p)| {
            json!({ "id": id, "nombre": crate::nombre(p), "carpeta": i, "raw": meta::es_raw(p), "meta": metas.get(id).filter(|_| fichas.contains_key(id)),
                    "revelada": self.raiz.join(format!("vistas/{id}.jpg")).is_file() })
        }).collect();
        self.fotos.lock().unwrap().extend(con.into_iter().map(|(id, _, p)| (id, p)));
        json!({ "carpetas": carpetas, "fotos": fotos })
    }
    pub fn meta(&self, id: &str) -> Meta {
        if let Some(m) = self.metas.lock().unwrap().get(id) {
            return m.clone();
        }
        let m = self.ruta(id).map(|p| meta::leer(&p)).unwrap_or_default();
        self.metas.lock().unwrap().insert(id.to_owned(), m.clone());
        m
    }
    pub fn metas(&self, ids: &[String]) -> HashMap<String, Meta> {
        let sale = ids.par_iter().map(|i| (i.clone(), self.meta(i))).collect();
        let nuevas = ids.par_iter().filter(|i| self.ruta(i).is_some_and(|p| self.fichar(i, &p))).count();
        if nuevas > 0 {
            self.guardar_fichas();
        }
        let b = serde_json::to_vec(&*self.metas.lock().unwrap()).unwrap();
        let _ = escribir(&self.raiz.join("miniaturas/datos.json"), &b);
        sale
    }

    /// JPG de `lado` píxeles. `tipo`: `original`, o `vista` para la versión revelada si la hay.
    pub fn miniatura(&self, tipo: &str, id: &str, lado: u32) -> Result<Vec<u8>, String> {
        if id.len() != 16 || !id.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err("Foto desconocida.".into());
        }
        let lado = if lado <= 400 { 400 } else { 1600 };
        if tipo == "ref" {
            return fs::read(self.raiz.join(format!("referencias/{id}-{lado}.jpg"))).map_err(|_| "Referencia no encontrada.".into());
        }
        if tipo == "vista" {
            let v = self.raiz.join(format!("vistas/{id}{}.jpg", if lado == 400 { "-400" } else { "" }));
            if let Ok(b) = fs::read(v) {
                return Ok(b);
            }
        }
        let guardada = self.raiz.join(format!("miniaturas/{id}-{lado}.jpg"));
        if let Ok(b) = fs::read(&guardada) {
            return Ok(b);
        }
        let ruta = self.ruta(id).ok_or("Foto desconocida.")?;
        let (img, icc) = decodificar(&ruta)?;
        let b = comprimir(&img, lado, 84, icc)?;
        escribir(&guardada, &b)?;
        Ok(b)
    }
    pub fn guardar_vista(&self, id: &str, jpg: &[u8]) -> Result<(), String> {
        if self.ruta(id).is_none() {
            return Err("Foto desconocida.".into());
        }
        if jpg.is_empty() {
            for s in ["", "-400"] {
                let _ = fs::remove_file(self.raiz.join(format!("vistas/{id}{s}.jpg")));
            }
            return Ok(());
        }
        let img = image::load_from_memory(jpg).map_err(|e| e.to_string())?;
        escribir(&self.raiz.join(format!("vistas/{id}-400.jpg")), &comprimir(&img, 400, 86, None)?)?;
        escribir(&self.raiz.join(format!("vistas/{id}.jpg")), jpg)
    }
    /// Imágenes que se guardan como referencia. Es una copia: el archivo de donde salió no se toca.
    pub fn guardar_referencia(&self, id: &str, img: &[u8]) -> Result<Value, String> {
        if id.len() != 16 || !id.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err("Referencia no válida.".into());
        }
        let ruta = |l: u32| self.raiz.join(format!("referencias/{id}-{l}.jpg"));
        if img.is_empty() {
            for l in [400, 1600] {
                let _ = fs::remove_file(ruta(l));
            }
            return Ok(Value::Null);
        }
        let i = image::load_from_memory(img).map_err(|_| "No se puede leer esa imagen.".to_string())?;
        for l in [400, 1600] {
            escribir(&ruta(l), &comprimir(&i, l, 88, None)?)?;
        }
        Ok(json!({ "ancho": i.width(), "alto": i.height() }))
    }
    /// Vídeos y sonidos elegidos para un montaje: se recuerda dónde están, no se copian.
    pub fn anotar_medios(&self, rutas: &[PathBuf]) -> Result<Vec<Value>, String> {
        let p = self.raiz.join("medios.json");
        let mut m = self.medios();
        let sale = rutas.iter().filter_map(|r| {
            let id = id_de(r)?;
            m.insert(id.clone(), r.clone());
            Some(json!({ "id": id, "nombre": crate::nombre(r) }))
        }).collect();
        escribir(&p, &serde_json::to_vec(&m).unwrap())?;
        Ok(sale)
    }
    pub fn guardar_grabacion(&self, d: &[u8]) -> Result<Vec<Value>, String> {
        if d.is_empty() {
            return Err("No se ha grabado nada.".into());
        }
        let c = self.raiz.join("grabaciones");
        fs::create_dir_all(&c).map_err(|e| e.to_string())?;
        let p = (1..).map(|n| c.join(format!("Voz {n}.webm"))).find(|p| !p.exists()).unwrap();
        escribir(&p, d)?;
        self.anotar_medios(&[p])
    }
    pub fn medios(&self) -> HashMap<String, PathBuf> {
        fs::read(self.raiz.join("medios.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
    }
    pub fn leer_datos(&self, n: &str) -> Result<String, String> {
        if !DATOS.contains(&n) {
            return Err("Nombre no válido.".into());
        }
        let p = self.raiz.join(format!("{n}.json"));
        match fs::read_to_string(&p) {
            Ok(s) if serde_json::from_str::<Value>(&s).is_ok() => Ok(s),
            Ok(_) => {
                // Archivo dañado: se aparta en vez de sobrescribirlo.
                let _ = fs::rename(&p, p.with_extension("dañado.json"));
                Ok("null".into())
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok("null".into()),
            Err(e) => Err(format!("No se pudo leer {n}: {e}")),
        }
    }
    pub fn guardar_datos(&self, n: &str, texto: &str) -> Result<(), String> {
        if !DATOS.contains(&n) || serde_json::from_str::<serde::de::IgnoredAny>(texto).is_err() {
            return Err("Datos no válidos.".into());
        }
        escribir(&self.raiz.join(format!("{n}.json")), texto.as_bytes())
    }
}

fn decodificar(ruta: &Path) -> Result<(DynamicImage, Option<Vec<u8>>), String> {
    let e = |x: image::ImageError| x.to_string();
    if meta::extension(ruta).starts_with("tif") {
        let f = crate::tif::abrir(&fs::read(ruta).map_err(|e| e.to_string())?)?;
        return Ok((DynamicImage::ImageRgb8(a_srgb(&f)), None));
    }
    let (mut lector, giro) = if meta::es_raw(ruta) {
        let (_, vista, giro) = crate::raw::ojear(ruta, true)?;
        if vista.is_empty() {
            let f = crate::raw::abrir(&fs::read(ruta).map_err(|e| e.to_string())?, true)?;
            return Ok((DynamicImage::ImageRgb8(a_srgb(&f)), None));
        }
        (ImageReader::new(Cursor::new(vista)), giro)
    } else {
        (ImageReader::new(Cursor::new(fs::read(ruta).map_err(|e| e.to_string())?)), meta::leer_exif(ruta).1)
    };
    lector.no_limits();
    let mut d = lector.with_guessed_format().map_err(|e| e.to_string())?.into_decoder().map_err(e)?;
    let icc = d.icc_profile().ok().flatten();
    let mut img = DynamicImage::from_decoder(d).map_err(e)?;
    // Primero se reduce y luego se gira: menos trabajo.
    if img.width().max(img.height()) > 3200 {
        img = img.thumbnail(3200, 3200);
    }
    img.apply_orientation(Orientation::from_exif(giro as u8).unwrap_or(Orientation::NoTransforms));
    Ok((img, icc))
}
/// Rec.2020 lineal -> sRGB de 8 bits, ya reducido. Solo para miniaturas.
fn a_srgb(f: &crate::foto::Foto) -> image::RgbImage {
    let k = (f.ancho.max(f.alto) / 1600).max(1);
    let (w, h, g) = (f.ancho / k, f.alto / k, if f.lineal { 2.5 } else { 1.0 });
    image::RgbImage::from_fn(w, h, |x, y| {
        let mut s = [0f32; 3];
        for j in 0..k {
            for i in 0..k {
                let o = (((y * k + j) * f.ancho + x * k + i) * 4) as usize;
                for c in 0..3 {
                    s[c] += f.pixeles[o + c].to_f32();
                }
            }
        }
        let [r, v, b] = s.map(|c| c * g / (k * k) as f32);
        image::Rgb([1.6605 * r - 0.5876 * v - 0.0728 * b, -0.1246 * r + 1.1329 * v - 0.0083 * b, -0.0182 * r - 0.1006 * v + 1.1187 * b].map(|c| {
            let c = c.clamp(0.0, 1.0);
            ((if c <= 0.003_130_8 { 12.92 * c } else { 1.055 * c.powf(1.0 / 2.4) - 0.055 }) * 255.0 + 0.5) as u8
        }))
    })
}
fn comprimir(img: &DynamicImage, lado: u32, calidad: u8, icc: Option<Vec<u8>>) -> Result<Vec<u8>, String> {
    let m = if img.width().max(img.height()) > lado { img.resize(lado, lado, image::imageops::FilterType::CatmullRom) } else { img.clone() }.to_rgb8();
    let mut s = Vec::new();
    let mut c = JpegEncoder::new_with_quality(&mut s, calidad);
    if let Some(p) = icc {
        let _ = c.set_icc_profile(p);
    }
    c.encode_image(&m).map_err(|e| e.to_string())?;
    Ok(s)
}

/// Ruta libre en `carpeta`: si el nombre ya existe añade (2), (3)…
pub fn libre(carpeta: &Path, nombre: &str) -> PathBuf {
    let limpio: String = nombre.chars().map(|c| if c.is_control() || "<>:\"/\\|?*".contains(c) { '-' } else { c }).collect();
    let p = carpeta.join(limpio.trim_matches(['.', ' ']));
    if !p.exists() {
        return p;
    }
    let (base, ext) = (p.file_stem().unwrap_or_default().to_string_lossy().into_owned(), meta::extension(&p));
    (2..).map(|i| carpeta.join(format!("{base} ({i}).{ext}"))).find(|p| !p.exists()).unwrap()
}

#[cfg(test)]
mod pruebas {
    use super::*;

    fn sitio(n: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("aurora-{n}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }
    #[test]
    fn lista_crea_miniaturas_y_no_toca_el_original() {
        let d = sitio("bib");
        let f = d.join("fotos/viaje/a.png");
        fs::create_dir_all(f.parent().unwrap()).unwrap();
        image::RgbImage::from_pixel(900, 600, image::Rgb([200, 40, 40])).save(&f).unwrap();
        fs::write(d.join("fotos/nota.txt"), "x").unwrap();
        let antes = fs::read(&f).unwrap();
        let b = Biblioteca::nueva(d.join("Datos"));
        b.poner_carpetas(&[d.join("fotos")]).unwrap();
        let l = b.listar();
        assert_eq!(l["fotos"].as_array().unwrap().len(), 1);
        let id = l["fotos"][0]["id"].as_str().unwrap();
        assert_eq!((b.meta(id).ancho, b.meta(id).alto), (900, 600));
        let m = image::load_from_memory(&b.miniatura("vista", id, 320).unwrap()).unwrap();
        assert_eq!((m.width(), m.height()), (400, 267));
        assert!(b.miniatura("vista", "../../../secreto", 320).is_err());
        assert_eq!(fs::read(&f).unwrap(), antes);
        fs::remove_dir_all(&d).unwrap();
    }
    #[test]
    fn reconoce_una_foto_con_otro_nombre() {
        let d = sitio("nom");
        let fotos = d.join("fotos");
        fs::create_dir_all(&fotos).unwrap();
        // Dos fotos de una ráfaga: mismo tamaño, distinto contenido.
        let (a, b2) = (fotos.join("a.jpg"), fotos.join("b.jpg"));
        fs::write(&a, vec![1u8; 90_000]).unwrap();
        fs::write(&b2, vec![2u8; 90_000]).unwrap();
        let b = Biblioteca::nueva(d.join("Datos"));
        b.poner_carpetas(&[fotos.clone()]).unwrap();
        let ids = |b: &Biblioteca| -> HashMap<String, String> { b.listar()["fotos"].as_array().unwrap().iter().map(|x| (x["nombre"].as_str().unwrap().to_owned(), x["id"].as_str().unwrap().to_owned())).collect() };
        let antes = ids(&b);
        b.metas(&antes.values().cloned().collect::<Vec<_>>());
        fs::rename(&a, fotos.join("Boda 1.jpg")).unwrap();
        fs::rename(&b2, fotos.join("Boda 2.jpg")).unwrap();
        let b = Biblioteca::nueva(d.join("Datos"));
        let ya = ids(&b);
        assert_eq!((&ya["Boda 1.jpg"], &ya["Boda 2.jpg"]), (&antes["a.jpg"], &antes["b.jpg"]));
        assert_eq!(b.ruta(&antes["a.jpg"]).unwrap(), fotos.join("Boda 1.jpg"));
        // Una copia con otro nombre, con la original en su sitio, es otra foto.
        fs::copy(fotos.join("Boda 1.jpg"), fotos.join("copia.jpg")).unwrap();
        let ya = ids(&b);
        assert!(ya.len() == 3 && ya["copia.jpg"] != antes["a.jpg"] && ya["Boda 1.jpg"] == antes["a.jpg"]);
        // También al abrirla suelta, y tras un segundo cambio de nombre.
        fs::rename(fotos.join("Boda 2.jpg"), d.join("z.jpg")).unwrap();
        assert_eq!(b.anotar(&d.join("z.jpg")).unwrap(), antes["b.jpg"]);
        fs::remove_dir_all(&d).unwrap();
    }
    #[test]
    fn guarda_datos_y_aparta_los_dañados() {
        let d = sitio("dat");
        let b = Biblioteca::nueva(d.clone());
        assert_eq!(b.leer_datos("recetas").unwrap(), "null");
        b.guardar_datos("recetas", "{\"a\":1}").unwrap();
        assert_eq!(b.leer_datos("recetas").unwrap(), "{\"a\":1}");
        assert!(b.guardar_datos("../x", "{}").is_err() && b.guardar_datos("recetas", "{mal").is_err());
        fs::write(d.join("recetas.json"), "{a medias").unwrap();
        assert_eq!(b.leer_datos("recetas").unwrap(), "null");
        assert!(d.join("recetas.dañado.json").is_file());
        fs::remove_dir_all(&d).unwrap();
    }
    #[test]
    fn nunca_pisa_un_archivo_al_exportar() {
        let d = sitio("lib");
        fs::write(d.join("a.jpg"), "x").unwrap();
        assert_eq!(libre(&d, "a.jpg").file_name().unwrap(), "a (2).jpg");
        assert_eq!(libre(&d, "..\\b:c.jpg").parent().unwrap(), d);
        fs::remove_dir_all(&d).unwrap();
    }
}
