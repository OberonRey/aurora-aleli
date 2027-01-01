//! Datos de la toma: cámara, lente, fecha y exposición.
use std::path::Path;

use exif::{In, Tag, Value};
use serde::{Deserialize, Serialize};

#[derive(Clone, Default, Debug, Serialize, Deserialize)]
pub struct Meta {
    pub ancho: u32,
    pub alto: u32,
    pub marca: String,
    pub modelo: String,
    pub objetivo: String,
    pub iso: f32,
    pub obturacion: f32,
    pub apertura: f32,
    pub focal: f32,
    /// AAAA-MM-DDTHH:MM:SS, en la hora de la cámara.
    pub fecha: String,
}

pub fn es_raw(p: &Path) -> bool {
    !matches!(extension(p).as_str(), "jpg" | "jpeg" | "png" | "webp" | "avif" | "tif" | "tiff" | "")
}
pub fn extension(p: &Path) -> String {
    p.extension().unwrap_or_default().to_string_lossy().to_lowercase()
}

/// Segundos desde 1970 -> texto. LibRaw interpreta la hora de la cámara como hora local, así que se deshace igual.
pub fn texto_fecha(s: i64) -> String {
    use windows::Win32::{Foundation::{FILETIME, SYSTEMTIME}, System::Time::{FileTimeToSystemTime, SystemTimeToTzSpecificLocalTime}};
    let t = (s as u64).wrapping_mul(10_000_000).wrapping_add(116_444_736_000_000_000);
    let ft = FILETIME { dwLowDateTime: t as u32, dwHighDateTime: (t >> 32) as u32 };
    let (mut u, mut l) = (SYSTEMTIME::default(), SYSTEMTIME::default());
    // SAFETY: todos los punteros son a variables locales válidas.
    unsafe {
        if FileTimeToSystemTime(&ft, &mut u).is_err() || SystemTimeToTzSpecificLocalTime(None, &u, &mut l).is_err() {
            return String::new();
        }
    }
    format!("{:04}-{:02}-{:02}T{:02}:{:02}:{:02}", l.wYear, l.wMonth, l.wDay, l.wHour, l.wMinute, l.wSecond)
}

/// ¿La guardó esta app? Entonces ya lleva su película puesta.
pub fn es_nuestra(ruta: &Path) -> bool {
    let Ok(f) = std::fs::File::open(ruta) else { return false };
    !es_raw(ruta) && exif::Reader::new().read_from_container(&mut std::io::BufReader::new(f)).ok()
        .and_then(|e| Some(e.get_field(Tag::Software, In::PRIMARY)?.display_value().to_string().contains("Aurora Aleli"))).unwrap_or(false)
}

/// La marca que une un archivo devuelto a Lightroom con su foto de partida.
pub fn marca(ruta: &Path) -> Option<String> {
    let f = std::fs::File::open(ruta).ok().filter(|_| !es_raw(ruta))?;
    let e = exif::Reader::new().read_from_container(&mut std::io::BufReader::new(f)).ok()?;
    match &e.get_field(Tag::ImageUniqueID, In::PRIMARY)?.value {
        Value::Ascii(v) => v.first().map(|b| String::from_utf8_lossy(b).trim_matches(['\0', ' ']).to_owned()),
        _ => None,
    }
}

/// EXIF de JPG, TIFF, PNG o WebP. Devuelve también la orientación.
pub fn leer_exif(ruta: &Path) -> (Meta, u16) {
    let mut m = Meta::default();
    let Ok(f) = std::fs::File::open(ruta) else { return (m, 1) };
    let Ok(e) = exif::Reader::new().read_from_container(&mut std::io::BufReader::new(f)) else { return (m, 1) };
    let texto = |t: Tag| match e.get_field(t, In::PRIMARY).map(|c| &c.value) {
        Some(Value::Ascii(v)) => v.first().map(|b| String::from_utf8_lossy(b).trim_matches(['\0', ' ']).to_owned()).unwrap_or_default(),
        _ => String::new(),
    };
    let num = |t: Tag| match e.get_field(t, In::PRIMARY).map(|c| &c.value) {
        Some(Value::Rational(v)) => v.first().map_or(0.0, |r| if r.denom == 0 { 0.0 } else { r.to_f32() }),
        Some(Value::Double(v)) => v.first().map_or(0.0, |x| *x as f32),
        Some(Value::Float(v)) => v.first().copied().unwrap_or(0.0),
        Some(v) => v.get_uint(0).unwrap_or(0) as f32,
        None => 0.0,
    };
    m.marca = texto(Tag::Make);
    m.modelo = texto(Tag::Model);
    if let Some(r) = m.modelo.strip_prefix(&m.marca) {
        m.modelo = r.trim().to_owned();
    }
    m.objetivo = texto(Tag::LensModel);
    m.iso = num(Tag::PhotographicSensitivity);
    m.obturacion = num(Tag::ExposureTime);
    m.apertura = num(Tag::FNumber);
    m.focal = num(Tag::FocalLength);
    let f = texto(Tag::DateTimeOriginal);
    if f.len() >= 19 && !f.starts_with("0000") && f.is_ascii() {
        m.fecha = format!("{}-{}-{}T{}", &f[0..4], &f[5..7], &f[8..10], &f[11..19]);
    }
    let giro = num(Tag::Orientation) as u16;
    (m, if (1..=8).contains(&giro) { giro } else { 1 })
}

pub fn leer(ruta: &Path) -> Meta {
    if es_raw(ruta) {
        return crate::raw::ojear(ruta, false).map(|x| x.0).unwrap_or_default();
    }
    let (mut m, giro) = leer_exif(ruta);
    let tam = if extension(ruta).starts_with("tif") {
        std::fs::File::open(ruta).ok().and_then(|f| tiff::decoder::Decoder::new(std::io::BufReader::new(f)).ok()?.dimensions().ok())
    } else {
        image::ImageReader::open(ruta).ok().and_then(|r| r.with_guessed_format().ok()?.into_dimensions().ok())
    };
    if let Some((w, h)) = tam {
        (m.ancho, m.alto) = if giro >= 5 { (h, w) } else { (w, h) };
    }
    m
}
