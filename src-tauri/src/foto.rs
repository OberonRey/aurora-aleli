//! Foto ya leída y su empaquetado para la interfaz.
use half::f16;
use rayon::prelude::*;
use serde_json::json;

pub struct Foto {
    pub ancho: u32,
    pub alto: u32,
    /// Luz de escena (RAW) o imagen ya acabada (TIFF).
    pub lineal: bool,
    /// Primarios en los que se aplica la curva de tono.
    pub curva: &'static str,
    pub camara: String,
    pub objetivo: String,
    pub iso: f32,
    pub obturacion: f32,
    pub apertura: f32,
    pub focal: f32,
    /// Corrección de la lente que guardó la cámara.
    pub correccion: Option<crate::correccion::Correccion>,
    /// JPG incrustado, para igualar la exposición.
    pub vista: Vec<u8>,
    /// RGBA en Rec.2020 lineal.
    pub pixeles: Vec<f16>,
}

/// RGB de 16 bits enteros -> RGBA de 16 bits en coma flotante.
pub fn a_medios(rgb: &[u16]) -> Vec<f16> {
    let tabla: Vec<f16> = (0..=u16::MAX).map(|v| f16::from_f32(v as f32 / 65535.0)).collect();
    let mut sale = vec![f16::ONE; rgb.len() / 3 * 4];
    sale.par_chunks_mut(4 * 8192).zip(rgb.par_chunks(3 * 8192)).for_each(|(s, e)| {
        for (s, e) in s.chunks_exact_mut(4).zip(e.chunks_exact(3)) {
            for c in 0..3 {
                s[c] = tabla[e[c] as usize];
            }
        }
    });
    sale
}

impl Foto {
    pub fn cabecera(&self) -> serde_json::Value {
        json!({
            "w": self.ancho, "h": self.alto, "lineal": self.lineal, "curva": self.curva,
            "camara": self.camara, "objetivo": self.objetivo, "iso": self.iso,
            "obturacion": self.obturacion, "apertura": self.apertura, "focal": self.focal,
            "correccion": self.correccion, "vista": self.vista.len(), "pixeles": self.pixeles.len(),
        })
    }
}
