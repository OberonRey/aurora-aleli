//! Modelos de IA que se ejecutan en este PC: distancia, sujeto, ruido y objetos. Nada sale de aquí.
//! Van en la carpeta `modelos`, junto al programa. Si faltan, la interfaz ofrece descargarlos (`descarga.rs`).
use std::{path::PathBuf, sync::{Mutex, OnceLock}};

use crate::raw::Mosaico;
use half::f16;
use ort::{ep, environment::Environment, session::{builder::GraphOptimizationLevel, Session}, value::{DynValue, Tensor}};
use rayon::prelude::*;
use windows::{core::HSTRING, Win32::System::LibraryLoader::{LoadLibraryExW, LOAD_WITH_ALTERED_SEARCH_PATH}};

/// Modelos y archivos que necesita cada uno.
pub const MODELOS: [(&str, &[&str]); 7] = [
    ("distancia", &["distancia.onnx"]),
    ("sujeto", &["sujeto.onnx"]),
    ("ruido", &["ruido.onnx", "scunet_color_real_psnr.onnx.data"]),
    ("raw", &["raw.onnx"]),
    ("objeto", &["objeto.onnx", "objeto-clic.onnx"]),
    ("subtitulos", &["subtitulos-oido.onnx", "subtitulos-texto.onnx", "subtitulos-palabras.json", "subtitulos-ajustes.json"]),
    ("forma", &["forma.onnx"]),
];
/// Lado al que se entrenó el modelo de sujeto.
pub const LADO_SUJETO: usize = 1024;

pub fn carpeta() -> PathBuf {
    if let Some(p) = std::env::var_os("AURORA_MODELOS") {
        return p.into();
    }
    std::env::current_exe().ok().and_then(|p| Some(p.parent()?.join("modelos"))).unwrap_or_default()
}
/// Qué modelos están instalados.
pub fn estado() -> serde_json::Value {
    let d = carpeta();
    let motor = crate::descarga::motor_listo(&d);
    MODELOS.iter().map(|(n, a)| (n.to_string(), (motor && a.iter().all(|f| crate::descarga::listo(&d, f))).into())).collect::<serde_json::Map<_, _>>().into()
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
pub struct Ia([Mutex<Abierta>; 7], Mutex<Option<Escena>>, Mutex<Option<crate::oido::Oido>>);
/// Lo que el modelo de objetos ya sabe de una foto: cada clic se responde a partir de aquí, sin volver a mirarla.
struct Escena {
    mapas: Vec<(String, Vec<usize>, Vec<f32>)>,
    clic: Option<Session>,
}

#[cfg(test)]
static FALLA: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// Megas de la tarjeta gráfica que llega a ocupar cada modelo, medidos, con algo de margen.
const OCUPA: [u64; 7] = [1500, 4000, 3000, 1000, 2000, 0, 1200];
/// Si el modelo `i` cabe en la tarjeta. Sin dato, se intenta.
fn cabe(i: usize) -> bool {
    #[cfg(test)]
    if std::env::var_os("LLENA").is_some() { return false; }
    crate::memoria::libre().is_none_or(|m| m >= OCUPA[i])
}
fn abrir(i: usize, w: usize, h: usize) -> Result<Session, String> {
    // La limpieza con el procesador sería interminable: se intenta siempre con la tarjeta.
    preparar(MODELOS[i].1[0], w, h, matches!(i, 2 | 3) || cabe(i))
}
fn preparar(archivo: &str, w: usize, h: usize, con_gpu: bool) -> Result<Session, String> {
    let (e, ruta) = (entorno()?, carpeta().join(archivo));
    let crear = |gpu: bool| -> Result<Session, String> {
        let mut b = Session::builder(e).map_err(|e| e.to_string())?
            .with_optimization_level(GraphOptimizationLevel::Level3).map_err(|e| e.to_string())?;
        if gpu {
            // DirectML exige memoria sin patrón fijo y ejecución en orden.
            b = b.with_memory_pattern(false).map_err(|e| e.to_string())?.with_parallel_execution(false).map_err(|e| e.to_string())?
                .with_execution_providers([ep::DirectML::default().with_performance_preference(ep::directml::PerformancePreference::HighPerformance).build().error_on_failure()])
                .map_err(|e| e.to_string())?;
            // Estos dos son grandes: de una sola vez ocupan la tarjeta tanto rato que Windows la reinicia si otro programa la usa.
            // Por tandas tardan lo mismo. Los demás necesitan ir de una vez.
            if [MODELOS[1].1[0], MODELOS[4].1[0]].contains(&archivo) {
                b = b.with_config_entry("ep.dml.disable_graph_fusion", "1").map_err(|e| e.to_string())?;
            }
        }
        #[cfg(test)]
        if let Ok(k) = std::env::var("AURORA_DML") { b = b.with_config_entry(k, "1").map_err(|e| e.to_string())?; }
        for (k, v) in [("batch_size", 1), ("batch", 1), ("height", h), ("width", w)] {
            b = b.with_dimension_override(k, v as i64).map_err(|e| e.to_string())?;
        }
        b.commit_from_file(&ruta).map_err(|e| e.to_string())
    };
    if !con_gpu {
        return crear(false).map_err(|e| format!("No se pudo abrir el modelo: {e}"));
    }
    crear(true).or_else(|e| { eprintln!("IA sin tarjeta gráfica: {e}"); crear(false) }).map_err(|e| format!("No se pudo abrir el modelo: {e}"))
}

/// Zonas por lado en que se compara cada trozo limpio con su mosaico.
const Z: usize = 16;
/// Media de cada zona de un plano cuadrado.
fn zonas(p: &[f32], lado: usize) -> Vec<f32> {
    let t = lado / Z;
    (0..Z * Z).into_par_iter().map(|q| (0..t).map(|y| { let o = (q / Z * t + y) * lado + q % Z * t; p[o..o + t].iter().sum::<f32>() }).sum::<f32>() / (t * t) as f32).collect()
}
/// Promedia cada zona con sus vecinas, para que el ruido no deje manchas.
fn suaves(m: &[f32]) -> Vec<f32> {
    (0..Z * Z).map(|q| {
        let (mut s, mut n) = (0.0, 0.0);
        for (dy, dx) in (-1isize..=1).flat_map(|a| (-1isize..=1).map(move |b| (a, b))) {
            let (y, x) = ((q / Z) as isize + dy, (q % Z) as isize + dx);
            if (0..Z as isize).contains(&y) && (0..Z as isize).contains(&x) {
                let w = ((2 - dy.abs()) * (2 - dx.abs())) as f32;
                s += w * m[y as usize * Z + x as usize];
                n += w;
            }
        }
        s / n
    }).collect()
}
/// Zona anterior a un punto y cuánto se acerca a la siguiente.
fn entre(v: usize, lado: usize) -> (usize, f32) {
    let t = ((v as f32 + 0.5) * Z as f32 / lado as f32 - 0.5).clamp(0.0, Z as f32 - 1.001);
    (t as usize, t.fract())
}

impl Ia {
    /// Ejecuta el modelo `i` con una imagen [1, canales, alto, ancho] y devuelve su única salida.
    /// Si la tarjeta gráfica se queda sin responder (le pasa con otros programas usándola), lo intenta de nuevo y, si puede, termina con el procesador.
    fn ejecutar(&self, i: usize, w: usize, h: usize, datos: Vec<f32>) -> Result<Vec<f32>, String> {
        let e = match self.una_vez(i, w, h, &datos) { Ok(y) => return Ok(y), Err(e) => e };
        eprintln!("{e}");
        self.despejar();
        // La limpieza son cientos de trozos: con el procesador tardaría demasiado.
        if matches!(i, 2 | 3) {
            return self.una_vez(i, w, h, &datos).map_err(|e| { eprintln!("{e}"); "La tarjeta gráfica no pudo con la limpieza. Cierra otros programas que la usen y repítela.".into() });
        }
        *self.0[i].lock().unwrap_or_else(|e| e.into_inner()) = Some(((w, h), preparar(MODELOS[i].1[0], w, h, false)?));
        let y = self.una_vez(i, w, h, &datos);
        *self.0[i].lock().unwrap_or_else(|e| e.into_inner()) = None;   // la próxima vez se prueba otra vez con la tarjeta
        y
    }
    /// Si el modelo `i` no cabe en la tarjeta, suelta los demás que no estén trabajando.
    fn hacer_sitio(&self, i: usize) {
        if !cabe(i) && self.0.iter().filter_map(|s| s.try_lock().ok()).filter_map(|mut s| s.take()).count() > 0 {
            std::thread::sleep(std::time::Duration::from_millis(300));
        }
    }
    /// Tras un fallo de la tarjeta gráfica. Windows no la devuelve mientras quede algo abierto en ella.
    fn despejar(&self) {
        for s in &self.0 { if let Ok(mut s) = s.try_lock() { *s = None; } }
        std::thread::sleep(std::time::Duration::from_millis(1500));
    }
    fn una_vez(&self, i: usize, w: usize, h: usize, datos: &[f32]) -> Result<Vec<f32>, String> {
        #[cfg(test)]
        if FALLA.swap(false, std::sync::atomic::Ordering::SeqCst) { return Err("fallo de prueba".into()); }
        let mut s = self.0[i].lock().unwrap_or_else(|e| e.into_inner());
        if s.as_ref().is_none_or(|x| x.0 != (w, h)) {
            *s = None;
            self.hacer_sitio(i);
            *s = Some(((w, h), abrir(i, w, h)?));
        }
        let s = &mut s.as_mut().unwrap().1;
        let media = s.inputs()[0].dtype().tensor_type() == Some(ort::value::TensorElementType::Float16);
        let forma = [1usize, datos.len() / (w * h), h, w];
        let x: DynValue = if media {
            Tensor::from_array((forma, datos.iter().map(|v| f16::from_f32(*v)).collect::<Vec<_>>())).map_err(|e| e.to_string())?.into_dyn()
        } else {
            Tensor::from_array((forma, datos.to_vec())).map_err(|e| e.to_string())?.into_dyn()
        };
        let y = s.run(ort::inputs![x]).map_err(|e| format!("La IA no pudo terminar: {e}"))?;
        let y = if i == 6 { y.get("predicted_normal").ok_or("El modelo de formas no es el esperado.")? } else { &y[0] };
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
    /// Hacia dónde mira cada punto: tres bytes por punto, de -1 a 1 (derecha, abajo y hacia la cámara). Ancho y alto múltiplos de 28.
    pub fn forma(&self, rgba: &[u8], w: usize, h: usize) -> Result<Vec<u8>, String> {
        let n = w * h;
        if w % 28 != 0 || h % 28 != 0 || n == 0 || rgba.len() != n * 4 {
            return Err("Medida no válida.".into());
        }
        // Este modelo recibe los colores de 0 a 255 y los ajusta él.
        let x = (0..3).flat_map(|c| (0..n).map(move |i| rgba[i * 4 + c] as f32)).collect();
        let y = self.ejecutar(6, w, h, x)?;
        if y.len() != n * 3 {
            return Err("La IA no devolvió la forma.".into());
        }
        Ok((0..n).flat_map(|i| {
            let v = [y[i], y[n + i], -y[2 * n + i]];
            let l = v.iter().map(|q| q * q).sum::<f32>().sqrt();
            v.map(|q| if l.is_finite() && l > 1e-4 { ((q / l * 0.5 + 0.5) * 255.0 + 0.5) as u8 } else { 128 })
        }).collect())
    }
    /// Cuánto pertenece cada punto al sujeto, de 0 a 255. La imagen llega ya a 1024 × 1024.
    pub fn sujeto(&self, rgba: &[u8]) -> Result<Vec<u8>, String> {
        let l = LADO_SUJETO;
        let y = self.ejecutar(1, l, l, Self::normal(rgba, l, l)?)?;
        // Según la exportación, la salida son probabilidades o sus logaritmos.
        let prob = y.iter().all(|v| (-0.01..=1.01).contains(v));
        Ok(y.iter().map(|v| ((if prob { *v } else { 1.0 / (1.0 + (-v).exp()) }) * 255.0 + 0.5) as u8).collect())
    }
    /// Mira una foto de 1024 × 1024 y la recuerda para `objeto`.
    pub fn escena(&self, rgba: &[u8]) -> Result<Vec<u8>, String> {
        let l = LADO_SUJETO;
        let datos = Self::normal(rgba, l, l)?;
        if let Err(e) = self.mirar_escena(datos.clone()) {
            eprintln!("{e}");
            self.despejar();
            *self.0[4].lock().unwrap_or_else(|e| e.into_inner()) = Some(((l, l), preparar(MODELOS[4].1[0], l, l, false)?));
            let r = self.mirar_escena(datos);
            *self.0[4].lock().unwrap_or_else(|e| e.into_inner()) = None;
            r?;
        }
        Ok(vec![])
    }
    fn mirar_escena(&self, datos: Vec<f32>) -> Result<(), String> {
        let l = LADO_SUJETO;
        let mut s = self.0[4].lock().unwrap_or_else(|e| e.into_inner());
        if s.is_none() {
            self.hacer_sitio(4);
            *s = Some(((l, l), abrir(4, l, l)?));
        }
        let x = Tensor::from_array(([1usize, 3, l, l], datos)).map_err(|e| e.to_string())?;
        let y = s.as_mut().unwrap().1.run(ort::inputs![x]).map_err(|e| format!("La IA no pudo terminar: {e}"))?;
        let mapas = ["image_embed", "high_res_feats_0", "high_res_feats_1"].iter().map(|n| {
            let (f, d) = y.get(*n).ok_or("El modelo de objetos no es el esperado.")?.try_extract_tensor::<f32>().map_err(|e| e.to_string())?;
            Ok((n.to_string(), f.iter().map(|v| *v as usize).collect(), d.to_vec()))
        }).collect::<Result<_, String>>()?;
        let mut e = self.1.lock().unwrap_or_else(|e| e.into_inner());
        let clic = e.take().and_then(|e| e.clic);
        *e = Some(Escena { mapas, clic });
        Ok(())
    }
    /// El objeto que hay en (x, y), de 0 a 1, como máscara de 1024 × 1024. `talla`: 1 la parte más pequeña, 2 la más grande, 0 la más clara.
    pub fn objeto(&self, x: f32, y: f32, talla: u8) -> Result<Vec<u8>, String> {
        let l = LADO_SUJETO;
        let mut e = self.1.lock().unwrap_or_else(|e| e.into_inner());
        let Escena { mapas, clic } = e.as_mut().ok_or("Falta mirar la foto.")?;
        if clic.is_none() {
            *clic = Some(preparar(MODELOS[4].1[1], l, l, false)?);   // es pequeño: el procesador responde antes que la tarjeta gráfica
        }
        let nuevo = |forma: Vec<usize>, d: Vec<f32>| Tensor::from_array((forma, d)).map(|t| t.into_dyn()).map_err(|e| e.to_string());
        let mut entra: Vec<(String, DynValue)> = vec![
            ("point_coords".into(), nuevo(vec![1, 1, 2], vec![x.clamp(0.0, 1.0) * l as f32, y.clamp(0.0, 1.0) * l as f32])?),
            ("point_labels".into(), nuevo(vec![1, 1], vec![1.0])?),
            ("mask_input".into(), nuevo(vec![1, 1, 256, 256], vec![0.0; 256 * 256])?),
            ("has_mask_input".into(), nuevo(vec![1], vec![0.0])?),
        ];
        for (n, f, d) in mapas.iter() {
            entra.push((n.clone(), nuevo(f.clone(), d.clone())?));
        }
        let r = clic.as_mut().unwrap().run(entra).map_err(|e| format!("La IA no pudo terminar: {e}"))?;
        let dame = |n: &str| r.get(n).ok_or("El modelo de objetos no es el esperado.")?.try_extract_tensor::<f32>().map(|(_, d)| d).map_err(|e| e.to_string());
        let (m, notas) = (dame("masks")?, dame("iou_predictions")?);
        let n = m.len() / notas.len().max(1);
        if n == 0 || n.isqrt().pow(2) != n {
            return Err(format!("La IA no devolvió el objeto ({} de {}).", m.len(), notas.len()));
        }
        let area = |i: usize| m[i * n..(i + 1) * n].iter().filter(|v| **v > 0.0).count();
        let mejor = notas.iter().copied().fold(f32::MIN, f32::max);
        // Entre las propuestas dudosas no se elige por tamaño: solo entre las que el modelo da por buenas.
        let buenas: Vec<usize> = (0..notas.len()).filter(|i| notas[*i] >= mejor - 0.25 && area(*i) > 0).collect();
        let i = match talla {
            1 => buenas.iter().copied().min_by_key(|i| area(*i)),
            2 => buenas.iter().copied().max_by_key(|i| area(*i)),
            _ => buenas.iter().copied().max_by(|a, b| notas[*a].total_cmp(&notas[*b])),
        }.ok_or("Ahí no encontré ningún objeto.")?;
        // La forma llega a un cuarto de tamaño: ampliada antes de decidir qué es dentro y qué es fuera, el borde queda fino.
        let (c, p) = (n.isqrt(), &m[i * n..(i + 1) * n]);
        let punto = |q: usize| { let t = ((q as f32 + 0.5) * c as f32 / l as f32 - 0.5).clamp(0.0, c as f32 - 1.0); let a = (t as usize).min(c.max(2) - 2); (a, t - a as f32) };
        Ok((0..l).into_par_iter().flat_map_iter(|y| {
            let (a, fy) = punto(y);
            (0..l).map(move |x| {
                let (b, fx) = punto(x);
                let fila = |f: usize| p[f * c + b] * (1.0 - fx) + p[f * c + b + 1] * fx;
                let v = fila(a) * (1.0 - fy) + fila(a + 1) * fy;
                (255.0 / (1.0 + (-v).exp()) + 0.5) as u8
            })
        }).collect())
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
    /// Convierte el mosaico de un RAW en color y le quita el ruido a la vez. `avance` recibe de 0 a 1 y devuelve si hay que seguir.
    pub fn raw(&self, m: Mosaico, avance: &mut dyn FnMut(f32) -> bool) -> Result<(), String> {
        // El modelo lee trozos de 512 × 512 grupos RGGB y da el doble de puntos. Se usa solo el centro: los bordes no tienen contexto.
        const T: usize = 512;
        const B: usize = 64;
        const U: usize = T - 2 * B;
        // Cada trozo pasa un poco del siguiente, y en esa franja se funden.
        const F: usize = 48;
        let Mosaico { puntos, ancho: w, alto: h, rojo, balance } = m;
        if w < 64 || h < 64 {
            return Err("La foto es demasiado pequeña.".into());
        }
        let k: Vec<f32> = balance.iter().map(|b| 65535.0 * b.max(1e-6)).collect();
        // El primer grupo empieza en el rojo, o justo antes del borde si el rojo no está en la esquina.
        let (y0, x0) = (-(rojo.0 as isize), -(rojo.1 as isize));
        let reflejo = |v: isize, n: usize| { let n = n as isize; (if v < 0 { -v } else if v >= n { 2 * (n - 1) - v } else { v }).clamp(0, n - 1) as usize };
        let (nx, ny) = ((w + rojo.1).div_ceil(2 * U), (h + rojo.0).div_ceil(2 * U));
        // La entrada no puede cambiar mientras se leen los trozos vecinos.
        let crudo: Vec<u16> = puntos.par_iter().enumerate().map(|(i, p)| p[usize::from((i / w + rojo.0) % 2 == 1) + usize::from((i % w + rojo.1) % 2 == 1)]).collect();
        let trozo = |i: usize, j: usize| -> Vec<f32> {
            let mut x = vec![0f32; 4 * T * T];
            x.par_chunks_mut(T * T).enumerate().for_each(|(c, plano)| {
                let (cy, cx) = (c / 2, c % 2);
                let kc = 1.0 / k[cy + cx];
                for v in 0..T {
                    let f = reflejo(y0 + 2 * ((j * U + v) as isize - B as isize) + cy as isize, h) * w;
                    for u in 0..T {
                        plano[v * T + u] = (crudo[f + reflejo(x0 + 2 * ((i * U + u) as isize - B as isize) + cx as isize, w)] as f32 * kc).min(1.0);
                    }
                }
            });
            x
        };
        for j in 0..ny {
            for i in 0..nx {
                let x = trozo(i, j);
                let n = T * T;
                let entra: Vec<Vec<f32>> = [&[0usize][..], &[1, 2], &[3]].iter().map(|c| {
                    let m: Vec<Vec<f32>> = c.iter().map(|c| zonas(&x[c * n..(c + 1) * n], T)).collect();
                    (0..Z * Z).map(|q| m.iter().map(|v| v[q]).sum::<f32>() / m.len() as f32).collect()
                }).collect();
                let y = self.ejecutar(3, T, T, x)?;
                if y.len() != 12 * n {
                    return Err("La IA no devolvió la imagen.".into());
                }
                // El modelo responde en una escala propia, a veces negativa, que cambia con la luz de cada trozo, y apaga algo el color en las
                // sombras. Cada zona recupera la luz y el color medios del mosaico: así no hay viraje ni juntas entre trozos.
                let sale: Vec<Vec<f32>> = y.par_chunks(4 * n).map(|c| zonas(c, 2 * T)).collect();
                let suma = |v: &[Vec<f32>]| v.iter().flatten().sum::<f32>();
                let g = suma(&entra) / suma(&sale);
                let g = if g.is_finite() { g } else { 0.0 };
                let ajuste: Vec<Vec<f32>> = (0..3).map(|c| {
                    let (a, b) = (suaves(&entra[c]), suaves(&sale[c]));
                    (0..Z * Z).map(|q| g * ((a[q] + 2e-4) / (b[q] * g + 2e-4)).clamp(0.5, 2.0)).collect()
                }).collect();
                let (ty, tx) = (y0 + (2 * j * U) as isize, x0 + (2 * i * U) as isize);
                let filas = ty.max(0) as usize..((ty + (2 * U + F) as isize) as usize).min(h);
                puntos[filas.start * w..filas.end * w].par_chunks_mut(w).zip(filas.clone()).for_each(|(fila, f)| {
                    let fy = (f as isize - ty) as usize + 2 * B;
                    let v = fy * 2 * T;
                    let (a, pa) = entre(fy, 2 * T);
                    let fundir = |n: usize, d: isize| if n == 0 { 1.0 } else { ((d as f32 + 0.5) / F as f32).min(1.0) };
                    let wy = fundir(j, f as isize - ty);
                    for (col, p) in fila.iter_mut().enumerate().take(((tx + (2 * U + F) as isize) as usize).min(w)).skip(tx.max(0) as usize) {
                        let o = v + (col as isize - tx) as usize + 2 * B;
                        let (b, pb) = entre((col as isize - tx) as usize + 2 * B, 2 * T);
                        let peso = wy * fundir(i, col as isize - tx);
                        for c in 0..3 {
                            let t = &ajuste[c];
                            let (r0, r1) = (t[a * Z + b] * (1.0 - pb) + t[a * Z + b + 1] * pb, t[(a + 1) * Z + b] * (1.0 - pb) + t[(a + 1) * Z + b + 1] * pb);
                            let nuevo = (y[c * 4 * T * T + o] * (r0 * (1.0 - pa) + r1 * pa) * k[c]).clamp(0.0, 65535.0);
                            p[c] = (p[c] as f32 * (1.0 - peso) + nuevo * peso + 0.5) as u16;
                        }
                    }
                });
                if !avance((j * nx + i + 1) as f32 / (nx * ny) as f32) {
                    return Err("cancelado".into());
                }
            }
        }
        Ok(())
    }
    /// Libera la memoria de la tarjeta gráfica de un modelo.
    /// Pasa a texto hasta 30 segundos de sonido: muestras de 32 bits a 16 kHz. `idioma` vacío lo adivina.
    pub fn escuchar(&self, d: &[u8], idioma: &str) -> Result<Vec<u8>, String> {
        let x: Vec<f32> = d.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
        let mut o = self.2.lock().unwrap_or_else(|e| e.into_inner());
        if o.is_none() {
            *o = Some(crate::oido::Oido::abrir(&carpeta(), |f| preparar(f, 1, 1, false))?);   // comprimido a 8 bits, el procesador lo lleva mejor
        }
        o.as_mut().unwrap().escuchar(&x, idioma).map(|v| v.to_string().into_bytes())
    }
    pub fn soltar(&self, cual: &str) {
        if cual == "subtitulos" {
            *self.2.lock().unwrap_or_else(|e| e.into_inner()) = None;
        }
        if let Some(i) = MODELOS.iter().position(|m| m.0 == cual) {
            *self.0[i].lock().unwrap_or_else(|e| e.into_inner()) = None;
            // Los mapas de la foto se conservan: el siguiente clic no tiene que volver a mirarla.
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

#[cfg(test)]
mod medidas {
    use super::*;
    /// Cuánto tarda cada modelo: `cargo test --release -- --ignored mide --nocapture`, con AURORA_MODELOS MIDE=indice,ancho,alto,veces y FALLA=1 para ver el plan B.
    #[test]
    #[ignore]
    fn mide() {
        let v: Vec<usize> = std::env::var("MIDE").unwrap_or("1,1024,1024,3".into()).split(',').map(|x| x.parse().unwrap()).collect();
        let m = Ia::default();
        for _ in 0..v[3] {
            let t = std::time::Instant::now();
            if std::env::var_os("FALLA").is_some() { FALLA.store(true, std::sync::atomic::Ordering::SeqCst); }
            let r = m.ejecutar(v[0], v[1], v[2], vec![0.1; (if v[0] == 3 { 4 } else { 3 }) * v[1] * v[2]]);
            println!("{:?} {} ms", r.map(|y| y.len()), t.elapsed().as_millis());
        }
    }
    /// Escribe la forma de una imagen RGBA: FORMA=entrada,salida,ancho,alto.
    #[test]
    #[ignore]
    fn saca_forma() {
        let v = std::env::var("FORMA").unwrap(); let v: Vec<&str> = v.split(',').collect();
        let t = std::time::Instant::now(); let m = Ia::default();
        let r = m.forma(&std::fs::read(v[0]).unwrap(), v[2].parse().unwrap(), v[3].parse().unwrap()).unwrap();
        println!("{} ms", t.elapsed().as_millis());
        std::fs::write(v[1], r).unwrap();
    }
}
