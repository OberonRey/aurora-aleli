//! Modelos de IA que se ejecutan en este PC: distancia, sujeto y ruido. Nada sale de aquí.
//! Van en la carpeta `modelos`, junto al programa. Si faltan, la interfaz usa sus métodos aproximados.
use std::{path::PathBuf, sync::{Mutex, OnceLock}};

use half::f16;
use ort::{ep, environment::Environment, session::{builder::GraphOptimizationLevel, Session}, value::{DynValue, Tensor}};
use windows::{core::HSTRING, Win32::System::LibraryLoader::{LoadLibraryExW, LOAD_WITH_ALTERED_SEARCH_PATH}};

/// Modelos y archivos que necesita cada uno.
const MODELOS: [(&str, &[&str]); 3] = [
    ("distancia", &["distancia.onnx"]),
    ("sujeto", &["sujeto.onnx"]),
    ("ruido", &["ruido.onnx", "scunet_color_real_psnr.onnx.data"]),
];
/// Lado al que se entrenó el modelo de sujeto.
pub const LADO_SUJETO: usize = 1024;

fn carpeta() -> PathBuf {
    if let Some(p) = std::env::var_os("AURORA_MODELOS") {
        return p.into();
    }
    std::env::current_exe().ok().and_then(|p| Some(p.parent()?.join("modelos"))).unwrap_or_default()
}
/// Qué modelos están instalados.
pub fn estado() -> serde_json::Value {
    let d = carpeta();
    let motor = d.join("onnxruntime.dll").is_file() && d.join("DirectML.dll").is_file();
    MODELOS.iter().map(|(n, a)| (n.to_string(), (motor && a.iter().all(|f| d.join(f).is_file())).into())).collect::<serde_json::Map<_, _>>().into()
}

static ENTORNO: OnceLock<Result<Environment, String>> = OnceLock::new();
fn entorno() -> Result<&'static Environment, String> {
    ENTORNO.get_or_init(|| {
        let d = carpeta();
        // Windows 10 trae una DirectML antigua: se carga antes la nuestra, por su ruta completa.
        // SAFETY: la ruta es absoluta y la biblioteca se queda cargada hasta cerrar el programa.
        unsafe { LoadLibraryExW(&HSTRING::from(d.join("DirectML.dll").as_os_str()), None, LOAD_WITH_ALTERED_SEARCH_PATH) }.map_err(|e| e.message())?;
        ort::init_from(d.join("onnxruntime.dll")).map_err(|e| e.to_string())?.with_telemetry(false).build().map_err(|e| e.to_string())
    }).as_ref().map_err(|e| format!("No se pudo iniciar la IA: {e}"))
}

/// Una sesión por modelo, preparada para una medida concreta: así la tarjeta gráfica lo resuelve de una vez.
type Abierta = Option<((usize, usize), Session)>;
#[derive(Default)]
pub struct Ia([Mutex<Abierta>; 3]);

fn abrir(i: usize, w: usize, h: usize) -> Result<Session, String> {
    let (e, ruta) = (entorno()?, carpeta().join(MODELOS[i].1[0]));
    let crear = |gpu: bool| -> Result<Session, String> {
        let mut b = Session::builder(e).map_err(|e| e.to_string())?
            .with_optimization_level(GraphOptimizationLevel::Level3).map_err(|e| e.to_string())?;
        if gpu {
            // DirectML exige memoria sin patrón fijo y ejecución en orden.
            b = b.with_memory_pattern(false).map_err(|e| e.to_string())?.with_parallel_execution(false).map_err(|e| e.to_string())?
                .with_execution_providers([ep::DirectML::default().with_performance_preference(ep::directml::PerformancePreference::HighPerformance).build().error_on_failure()])
                .map_err(|e| e.to_string())?;
        }
        for (k, v) in [("batch_size", 1), ("batch", 1), ("height", h), ("width", w)] {
            b = b.with_dimension_override(k, v as i64).map_err(|e| e.to_string())?;
        }
        b.commit_from_file(&ruta).map_err(|e| e.to_string())
    };
    crear(true).or_else(|e| { eprintln!("IA sin tarjeta gráfica: {e}"); crear(false) }).map_err(|e| format!("No se pudo abrir el modelo: {e}"))
}

impl Ia {
    /// Ejecuta el modelo `i` con una imagen [1, 3, alto, ancho] y devuelve su única salida.
    fn ejecutar(&self, i: usize, w: usize, h: usize, datos: Vec<f32>) -> Result<Vec<f32>, String> {
        let mut s = self.0[i].lock().unwrap_or_else(|e| e.into_inner());
        if s.as_ref().is_none_or(|x| x.0 != (w, h)) {
            *s = None;
            *s = Some(((w, h), abrir(i, w, h)?));
        }
        let s = &mut s.as_mut().unwrap().1;
        let media = s.inputs()[0].dtype().tensor_type() == Some(ort::value::TensorElementType::Float16);
        let forma = [1usize, 3, h, w];
        let x: DynValue = if media {
            Tensor::from_array((forma, datos.iter().map(|v| f16::from_f32(*v)).collect::<Vec<_>>())).map_err(|e| e.to_string())?.into_dyn()
        } else {
            Tensor::from_array((forma, datos)).map_err(|e| e.to_string())?.into_dyn()
        };
        let y = s.run(ort::inputs![x]).map_err(|e| format!("La IA no pudo terminar: {e}"))?;
        let y = &y[0];
        match y.try_extract_tensor::<f32>() {
            Ok((_, d)) => Ok(d.to_vec()),
            Err(_) => y.try_extract_tensor::<f16>().map(|(_, d)| d.iter().map(|v| v.to_f32()).collect()).map_err(|e| e.to_string()),
        }
    }
    /// RGB de 8 bits a la normalización con la que se entrenaron distancia y sujeto.
    fn normal(rgba: &[u8], w: usize, h: usize) -> Result<Vec<f32>, String> {
        if rgba.len() != w * h * 4 || w == 0 {
            return Err("Imagen no válida.".into());
        }
        let mut x = vec![0f32; w * h * 3];
        for (c, (m, d)) in [(0.485, 0.229), (0.456, 0.224), (0.406, 0.225)].into_iter().enumerate() {
            for i in 0..w * h {
                x[c * w * h + i] = (rgba[i * 4 + c] as f32 / 255.0 - m) / d;
            }
        }
        Ok(x)
    }
    /// Cercanía de cada punto: 65535 lo más cercano, 0 lo más lejano. Ancho y alto múltiplos de 14.
    pub fn distancia(&self, rgba: &[u8], w: usize, h: usize) -> Result<Vec<u8>, String> {
        if w % 14 != 0 || h % 14 != 0 {
            return Err("Medida no válida.".into());
        }
        let y = self.ejecutar(0, w, h, Self::normal(rgba, w, h)?)?;
        let mut o: Vec<f32> = y.iter().copied().filter(|v| v.is_finite()).collect();
        if o.is_empty() || y.len() != w * h {
            return Err("La IA no devolvió distancias.".into());
        }
        o.sort_unstable_by(f32::total_cmp);
        // Los extremos se recortan un poco: un punto suelto no debe aplanar el resto.
        let (a, b) = (o[o.len() / 1000], o[o.len() - 1 - o.len() / 1000]);
        let k = 65535.0 / (b - a).max(1e-6);
        Ok(y.iter().flat_map(|v| (((v - a) * k).clamp(0.0, 65535.0) as u16).to_le_bytes()).collect())
    }
    /// Cuánto pertenece cada punto al sujeto, de 0 a 255. La imagen llega ya a 1024 × 1024.
    pub fn sujeto(&self, rgba: &[u8]) -> Result<Vec<u8>, String> {
        let l = LADO_SUJETO;
        let y = self.ejecutar(1, l, l, Self::normal(rgba, l, l)?)?;
        // Según la exportación, la salida son probabilidades o sus logaritmos.
        let prob = y.iter().all(|v| (-0.01..=1.01).contains(v));
        Ok(y.iter().map(|v| ((if prob { *v } else { 1.0 / (1.0 + (-v).exp()) }) * 255.0 + 0.5) as u8).collect())
    }
    /// Quita el ruido de un trozo RGB de 16 bits en coma flotante. Lados múltiplos de 8.
    pub fn ruido(&self, d: &[u8], w: usize, h: usize) -> Result<Vec<u8>, String> {
        let n = w * h;
        if d.len() != n * 6 || w % 8 != 0 || h % 8 != 0 || n == 0 {
            return Err("Trozo no válido.".into());
        }
        let mut x = vec![0f32; n * 3];
        for i in 0..n * 3 {
            x[(i % 3) * n + i / 3] = f16::from_le_bytes([d[i * 2], d[i * 2 + 1]]).to_f32();
        }
        let y = self.ejecutar(2, w, h, x)?;
        if y.len() != n * 3 {
            return Err("La IA no devolvió la imagen.".into());
        }
        Ok((0..n * 3).flat_map(|i| f16::from_f32(y[(i % 3) * n + i / 3]).to_le_bytes()).collect())
    }
    /// Libera la memoria de la tarjeta gráfica de un modelo.
    pub fn soltar(&self, cual: &str) {
        if let Some(i) = MODELOS.iter().position(|m| m.0 == cual) {
            *self.0[i].lock().unwrap_or_else(|e| e.into_inner()) = None;
        }
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn normaliza_y_rechaza_medidas_malas() {
        let x = Ia::normal(&[255, 0, 128, 255], 1, 1).unwrap();
        assert!((x[0] - 2.2489).abs() < 1e-3 && (x[1] + 2.0357).abs() < 1e-3);
        assert!(Ia::normal(&[0; 3], 1, 1).is_err());
        assert!(Ia::default().ruido(&[0; 6], 1, 1).is_err());
        assert!(Ia::default().distancia(&[0; 4], 1, 1).is_err());
    }
}
