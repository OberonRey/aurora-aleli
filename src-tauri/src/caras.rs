//! Detección de caras con el detector que incluye Windows. No envía nada fuera del PC.
use windows::{
    Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap},
    Media::FaceAnalysis::FaceDetector,
    Storage::Streams::DataWriter,
};

/// Imagen en grises, fila a fila. Devuelve cajas [x, y, ancho, alto] entre 0 y 1.
pub fn buscar(gris: &[u8], w: u32, h: u32) -> Result<Vec<[f32; 4]>, String> {
    if gris.len() != (w * h) as usize || w == 0 {
        return Err("Imagen no válida.".into());
    }
    let r = || -> windows::core::Result<Vec<[f32; 4]>> {
        let d = DataWriter::new()?;
        d.WriteBytes(gris)?;
        let mapa = SoftwareBitmap::CreateCopyFromBuffer(&d.DetachBuffer()?, BitmapPixelFormat::Gray8, w as i32, h as i32)?;
        let caras = FaceDetector::CreateAsync()?.join()?.DetectFacesAsync(&mapa)?.join()?;
        caras.into_iter().map(|c| {
            let b = c.FaceBox()?;
            Ok([b.X as f32 / w as f32, b.Y as f32 / h as f32, b.Width as f32 / w as f32, b.Height as f32 / h as f32])
        }).collect()
    };
    r().map_err(|e| format!("Windows no pudo buscar caras: {}", e.message()))
}
