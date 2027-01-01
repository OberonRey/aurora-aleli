//! Lectura de TIFF de 8, 16 y 32 bits, con su perfil de color.
use std::io::Cursor;

use half::f16;
use moxcms::{ColorProfile, Layout, ToneReprCurve, TransformOptions};
use rayon::prelude::*;
use tiff::{decoder::{Decoder, DecodingResult, Limits}, tags::Tag, ColorType};

use crate::foto::Foto;

fn rec2020_lineal() -> ColorProfile {
    let mut p = ColorProfile::new_bt2020();
    p.cicp = None;
    p.red_trc = Some(ToneReprCurve::Lut(vec![]));
    p.green_trc = p.red_trc.clone();
    p.blue_trc = p.red_trc.clone();
    p
}

/// ¿Sus primarios son los de sRGB? Decide dónde se aplica la curva de tono, igual que en un JPG.
fn como_srgb(p: &ColorProfile) -> bool {
    let s = ColorProfile::new_srgb();
    [(p.red_colorant, s.red_colorant), (p.green_colorant, s.green_colorant), (p.blue_colorant, s.blue_colorant)]
        .iter()
        .all(|(a, b)| (a.x - b.x).abs() < 0.005 && (a.y - b.y).abs() < 0.005 && (a.z - b.z).abs() < 0.005)
}

pub fn abrir(datos: &[u8]) -> Result<Foto, String> {
    let e = |x: tiff::TiffError| format!("TIFF no válido o no compatible: {x}");
    let mut limites = Limits::default();
    limites.decoding_buffer_size = 4 << 30;
    limites.intermediate_buffer_size = 1 << 30;
    let mut d = Decoder::new(Cursor::new(datos)).map_err(e)?.with_limits(limites);
    let (w, h) = d.dimensions().map_err(e)?;
    let canales = match d.colortype().map_err(e)? {
        ColorType::Gray(_) => 1,
        ColorType::GrayA(_) => 2,
        ColorType::RGB(_) => 3,
        ColorType::RGBA(_) => 4,
        otro => return Err(format!("Este tipo de TIFF aún no se admite ({otro:?}). Guárdalo como RGB.")),
    };
    let giro: u16 = d.find_tag_unsigned(Tag::Orientation).map_err(e)?.unwrap_or(1);
    let icc = d.get_tag_u8_vec(Tag::IccProfile).ok();
    let blanco_es_cero = d.find_tag_unsigned::<u16>(Tag::PhotometricInterpretation).map_err(e)? == Some(0);

    let v: Vec<f32> = match d.read_image().map_err(e)? {
        DecodingResult::U8(v) => v.par_iter().map(|x| *x as f32 / 255.0).collect(),
        DecodingResult::U16(v) => v.par_iter().map(|x| *x as f32 / 65535.0).collect(),
        DecodingResult::F16(v) => v.par_iter().map(|x| x.to_f32()).collect(),
        DecodingResult::F32(v) => v,
        _ => return Err("Solo se admiten TIFF de 8, 16 o 32 bits en coma flotante.".into()),
    };
    let n = w as usize * h as usize;
    if v.len() != n * canales {
        return Err("Este TIFF guarda los colores por planos separados, y aún no se admite.".into());
    }

    // Un perfil de grises o ilegible no describe estos tres canales: se toma como sRGB.
    let perfil = icc
        .and_then(|b| ColorProfile::new_from_slice(&b).ok())
        .filter(|p| canales >= 3 && p.color_space == moxcms::DataColorSpace::Rgb)
        .unwrap_or_else(ColorProfile::new_srgb);
    let t = perfil
        .create_transform_f32(Layout::Rgb, &rec2020_lineal(), Layout::Rgb, TransformOptions::default())
        .map_err(|x| format!("No se pudo leer el perfil de color: {x:?}"))?;

    let mut sale = vec![f16::ONE; n * 4];
    const B: usize = 8192;
    sale.par_chunks_mut(B * 4).zip(v.par_chunks(B * canales)).try_for_each(|(s, e)| {
        let mut rgb: Vec<f32> = Vec::with_capacity(B * 3);
        for p in e.chunks_exact(canales) {
            let c = if canales >= 3 { [p[0], p[1], p[2]] } else { [p[0]; 3] };
            rgb.extend(c.map(|x| if blanco_es_cero && canales < 3 { 1.0 - x } else { x }));
        }
        let mut lin = vec![0f32; rgb.len()];
        t.transform(&rgb, &mut lin).map_err(|x| format!("Error al convertir el color: {x:?}"))?;
        for (s, l) in s.chunks_exact_mut(4).zip(lin.chunks_exact(3)) {
            for c in 0..3 {
                s[c] = f16::from_f32(l[c]);
            }
        }
        Ok::<(), String>(())
    })?;

    let (w, h, pixeles) = girar(sale, w as usize, h as usize, giro);
    Ok(Foto {
        ancho: w as u32,
        alto: h as u32,
        lineal: false,
        curva: if como_srgb(&perfil) { "srgb" } else { "p3" },
        camara: String::new(),
        objetivo: String::new(),
        correccion: None,
        iso: 0.0,
        obturacion: 0.0,
        apertura: 0.0,
        focal: 0.0,
        vista: Vec::new(),
        pixeles,
    })
}

/// Aplica la orientación TIFF/EXIF (1 a 8).
pub fn girar(p: Vec<f16>, w: usize, h: usize, giro: u16) -> (usize, usize, Vec<f16>) {
    if !(2..=8).contains(&giro) {
        return (w, h, p);
    }
    let (nw, nh) = if giro >= 5 { (h, w) } else { (w, h) };
    let mut s = vec![f16::ZERO; p.len()];
    s.par_chunks_mut(nw * 4).enumerate().for_each(|(y, fila)| {
        for (x, d) in fila.chunks_exact_mut(4).enumerate() {
            let (ox, oy) = match giro {
                2 => (w - 1 - x, y),
                3 => (w - 1 - x, h - 1 - y),
                4 => (x, h - 1 - y),
                5 => (y, x),
                6 => (y, h - 1 - x),
                7 => (w - 1 - y, h - 1 - x),
                _ => (w - 1 - y, x),
            };
            let o = (oy * w + ox) * 4;
            d.copy_from_slice(&p[o..o + 4]);
        }
    });
    (nw, nh, s)
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use tiff::encoder::{colortype, TiffEncoder};

    fn tif(px: &[u16], icc: Option<&[u8]>, giro: u16) -> Vec<u8> {
        let mut c = Cursor::new(Vec::new());
        let mut t = TiffEncoder::new(&mut c).unwrap();
        let mut i = t.new_image::<colortype::RGB16>(2, 1).unwrap();
        i.encoder().write_tag(Tag::Orientation, giro).unwrap();
        if let Some(b) = icc {
            i.encoder().write_tag(Tag::IccProfile, b).unwrap();
        }
        i.write_data(px).unwrap();
        c.into_inner()
    }
    fn cerca(a: f16, b: f32) {
        assert!((a.to_f32() - b).abs() < 0.0015, "{a} frente a {b}");
    }

    #[test]
    fn srgb_a_rec2020_lineal() {
        // rojo puro y gris al 50 % en sRGB
        let f = abrir(&tif(&[65535, 0, 0, 32768, 32768, 32768], None, 1)).unwrap();
        assert_eq!((f.ancho, f.alto, f.curva), (2, 1, "srgb"));
        for (c, v) in [0.6274, 0.0691, 0.0164].iter().enumerate() { cerca(f.pixeles[c], *v); }
        for c in 4..7 { cerca(f.pixeles[c], 0.2140); }
    }

    #[test]
    fn respeta_el_perfil_incrustado() {
        let p3 = ColorProfile::new_display_p3().encode().unwrap();
        let f = abrir(&tif(&[65535, 0, 0, 65535, 65535, 65535], Some(&p3), 1)).unwrap();
        assert_eq!(f.curva, "p3");
        for (c, v) in [0.7538, 0.0457].iter().enumerate() { cerca(f.pixeles[c], *v); }
        for c in 4..7 { cerca(f.pixeles[c], 1.0); }
    }

    #[test]
    fn distingue_sombras_de_16_bits() {
        // Dos niveles que en 8 bits serían el mismo negro.
        let f = abrir(&tif(&[100, 100, 100, 200, 200, 200], None, 1)).unwrap();
        assert!(f.pixeles[0] > f16::ZERO && f.pixeles[4] > f.pixeles[0]);
    }

    #[test]
    fn gira_segun_la_orientacion() {
        let f = abrir(&tif(&[65535, 65535, 65535, 0, 0, 0], None, 6)).unwrap();
        assert_eq!((f.ancho, f.alto), (1, 2));
        cerca(f.pixeles[0], 1.0);
        cerca(f.pixeles[4], 0.0);
    }

    #[test]
    fn un_archivo_roto_da_error() {
        assert!(abrir(b"esto no es un tiff").is_err());
        assert!(crate::raw::abrir(b"esto no es un raw", false).is_err());
    }
}
