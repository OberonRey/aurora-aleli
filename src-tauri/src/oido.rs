//! Pasa a texto lo que se dice en un vídeo, con Whisper y sin salir de este PC. Trabaja por ventanas de hasta 30 segundos.
use std::{collections::HashMap, f32::consts::PI, path::Path};

use ort::{memory::Allocator, session::Session, value::{DynTensor, DynValue, Tensor, TensorElementType}};
use rayon::prelude::*;
use serde_json::{json, Value};

pub const HZ: usize = 16000;
const VENTANA: usize = 30 * HZ;
const N: usize = 400;
const PASO: usize = 160;
const CUADROS: usize = VENTANA / PASO;
const BANDAS: usize = 80;
// Claves especiales del modelo.
const EMPIEZA: i64 = 50258;
const IDIOMAS: std::ops::Range<usize> = 50259..50358;
const TRANSCRIBE: i64 = 50359;
const SILENCIO: usize = 50362;
const SIN_TIEMPOS: usize = 50363;
const TIEMPO: usize = 50364;
const FIN: usize = 50257;
const CAPAS: usize = 12;

pub struct Oido {
    oye: Session,
    escribe: Session,
    palabras: HashMap<usize, Vec<u8>>,
    callar: Vec<usize>,
    idiomas: HashMap<usize, String>,
    filtros: Vec<Vec<(usize, f32)>>,
}

/// Frecuencia a la escala de Slaney y al revés: recta hasta 1000 Hz y logarítmica después.
fn a_mel(f: f32) -> f32 {
    if f < 1000.0 { f * 3.0 / 200.0 } else { 15.0 + (f / 1000.0).ln() * 27.0 / 6.4f32.ln() }
}
fn de_mel(m: f32) -> f32 {
    if m < 15.0 { m * 200.0 / 3.0 } else { 1000.0 * ((m - 15.0) * 6.4f32.ln() / 27.0).exp() }
}
/// Peso de cada frecuencia en cada una de las 80 bandas.
fn filtros() -> Vec<Vec<(usize, f32)>> {
    let tope = a_mel(HZ as f32 / 2.0);
    let p: Vec<f32> = (0..BANDAS + 2).map(|i| de_mel(tope * i as f32 / (BANDAS + 1) as f32)).collect();
    (0..BANDAS).map(|b| {
        let (a, c, z) = (p[b], p[b + 1], p[b + 2]);
        (0..=N / 2).filter_map(|k| {
            let f = k as f32 * HZ as f32 / N as f32;
            let v = ((f - a) / (c - a)).min((z - f) / (z - c)).max(0.0) * 2.0 / (z - a);
            (v > 0.0).then_some((k, v))
        }).collect()
    }).collect()
}
/// Espectro en bandas de 30 segundos de sonido, como lo espera el modelo: 80 bandas por 3000 cuadros.
fn espectro(x: &[f32], filtros: &[Vec<(usize, f32)>]) -> Vec<f32> {
    let n = VENTANA as isize;
    let lee = |i: isize| { let i = if i < 0 { -i } else if i >= n { 2 * (n - 1) - i } else { i }; x.get(i as usize).copied().unwrap_or(0.0) };
    let (sen, cos): (Vec<f32>, Vec<f32>) = (0..N).map(|i| (2.0 * PI * i as f32 / N as f32).sin_cos()).unzip();
    let hann: Vec<f32> = cos.iter().map(|c| 0.5 - 0.5 * c).collect();
    let columnas: Vec<Vec<f32>> = (0..CUADROS).into_par_iter().map(|t| {
        let m: Vec<f32> = (0..N).map(|i| lee((t * PASO + i) as isize - (N / 2) as isize) * hann[i]).collect();
        if m.iter().all(|v| *v == 0.0) {
            return vec![-10.0; BANDAS];
        }
        let potencia: Vec<f32> = (0..=N / 2).map(|k| {
            let (mut re, mut im, mut f) = (0.0f32, 0.0f32, 0usize);
            for v in &m {
                re += v * cos[f];
                im += v * sen[f];
                f = (f + k) % N;
            }
            re * re + im * im
        }).collect();
        filtros.iter().map(|b| b.iter().map(|(k, v)| potencia[*k] * v).sum::<f32>().max(1e-10).log10()).collect()
    }).collect();
    let alto = columnas.iter().flatten().copied().fold(f32::MIN, f32::max);
    (0..BANDAS * CUADROS).map(|i| (columnas[i % CUADROS][i / CUADROS].max(alto - 8.0) + 4.0) / 4.0).collect()
}
/// Las palabras del modelo guardan sus bytes disfrazados de letras visibles: esta es la tabla para volver atrás.
fn disfraz() -> HashMap<char, u8> {
    let (mut t, mut extra) = (HashMap::new(), 256u32);
    for b in 0..=255u8 {
        let visible = (33..=126).contains(&b) || (161..=172).contains(&b) || b >= 174;
        let c = if visible { b as u32 } else { extra += 1; extra - 1 };
        t.insert(char::from_u32(c).unwrap(), b);
    }
    t
}
fn suave(l: &[f32]) -> Vec<f32> {
    let m = l.iter().copied().fold(f32::MIN, f32::max);
    let e: Vec<f32> = l.iter().map(|v| (v - m).exp()).collect();
    let s: f32 = e.iter().sum();
    e.iter().map(|v| v / s).collect()
}
fn mayor(l: &[f32]) -> usize {
    l.iter().enumerate().max_by(|a, b| a.1.total_cmp(b.1)).map_or(FIN, |x| x.0)
}
fn mal(e: impl std::fmt::Display) -> String {
    format!("La IA no pudo terminar: {e}")
}

/// Lo que el modelo recuerda entre palabra y palabra.
type Memoria = Vec<(String, DynValue)>;

impl Oido {
    pub fn abrir(carpeta: &Path, preparar: impl Fn(&str) -> Result<Session, String>) -> Result<Self, String> {
        let lee = |f: &str| -> Result<Value, String> { serde_json::from_slice(&std::fs::read(carpeta.join(f)).map_err(|e| e.to_string())?).map_err(|e| e.to_string()) };
        let (letras, ajustes, t) = (lee("subtitulos-palabras.json")?, lee("subtitulos-ajustes.json")?, disfraz());
        let palabras = letras.as_object().ok_or("Faltan las palabras del modelo.")?.iter()
            .filter_map(|(p, i)| Some((i.as_u64()? as usize, p.chars().filter_map(|c| t.get(&c).copied()).collect()))).collect();
        let callar = ajustes["suppress_tokens"].as_array().map(|l| l.iter().filter_map(|v| v.as_u64().map(|v| v as usize)).collect()).unwrap_or_default();
        let idiomas = ajustes["lang_to_id"].as_object().map(|l| l.iter().filter_map(|(k, v)| Some((v.as_u64()? as usize, k.trim_matches(['<', '|', '>']).to_string()))).collect()).unwrap_or_default();
        Ok(Self { oye: preparar("subtitulos-oido.onnx")?, escribe: preparar("subtitulos-texto.onnx")?, palabras, callar, idiomas, filtros: filtros() })
    }

    /// Da al modelo unas claves y devuelve las notas de la siguiente. La memoria se actualiza.
    fn sigue(&mut self, claves: &[i64], visto: &(Vec<usize>, Vec<f32>), memoria: &mut Memoria) -> Result<Vec<f32>, String> {
        let primera = memoria.is_empty();
        let mut entra: Vec<(String, DynValue)> = vec![
            ("input_ids".into(), Tensor::from_array(([1usize, claves.len()], claves.to_vec())).map_err(mal)?.into_dyn()),
            ("encoder_hidden_states".into(), Tensor::from_array((visto.0.clone(), visto.1.clone())).map_err(mal)?.into_dyn()),
            ("use_cache_branch".into(), Tensor::from_array(([1usize], vec![!primera])).map_err(mal)?.into_dyn()),
        ];
        if primera {
            let hueco = Allocator::default();
            for c in 0..CAPAS {
                for q in ["decoder.key", "decoder.value", "encoder.key", "encoder.value"] {
                    entra.push((format!("past_key_values.{c}.{q}"), DynTensor::new(&hueco, TensorElementType::Float32, [1usize, 12, 0, 64]).map_err(mal)?.into_dyn()));
                }
            }
        } else {
            entra.append(memoria);
        }
        // Lo que se oyó solo se calcula la primera vez; después se vuelve a pasar tal cual.
        let oido: Vec<(String, DynValue)> = Vec::new();
        let (fijos, entra) = if primera { (oido, entra) } else {
            let (a, b): (Vec<_>, Vec<_>) = entra.into_iter().partition(|(n, _)| n.contains(".encoder."));
            (a, b)
        };
        let mut todo: Vec<(std::borrow::Cow<'_, str>, ort::session::SessionInputValue<'_>)> = entra.into_iter().map(|(n, v)| (n.into(), v.into())).collect();
        todo.extend(fijos.iter().map(|(n, v)| (n.clone().into(), v.into())));
        let mut sale = self.escribe.run(todo).map_err(mal)?;
        let notas = {
            let (f, d) = sale.get("logits").ok_or("El modelo de subtítulos no es el esperado.")?.try_extract_tensor::<f32>().map_err(mal)?;
            let n = f[f.len() - 1] as usize;
            d[d.len() - n..].to_vec()
        };
        let mut nueva: Memoria = Vec::with_capacity(CAPAS * 4);
        for c in 0..CAPAS {
            for q in if primera { &["decoder.key", "decoder.value", "encoder.key", "encoder.value"][..] } else { &["decoder.key", "decoder.value"] } {
                nueva.push((format!("past_key_values.{c}.{q}"), sale.remove(format!("present.{c}.{q}")).ok_or("El modelo de subtítulos no es el esperado.")?));
            }
        }
        drop(sale);
        nueva.extend(fijos);
        *memoria = nueva;
        Ok(notas)
    }

    /// Escucha hasta 30 segundos a 16 kHz. Devuelve las frases con sus tiempos, el idioma y hasta qué segundo ha llegado.
    pub fn escuchar(&mut self, x: &[f32], idioma: &str) -> Result<Value, String> {
        if x.is_empty() || x.len() > VENTANA {
            return Err("Trozo de sonido no válido.".into());
        }
        let dura = x.len() as f32 / HZ as f32;
        let mel = espectro(x, &self.filtros);
        let visto = {
            let y = self.oye.run(ort::inputs![Tensor::from_array(([1usize, BANDAS, CUADROS], mel)).map_err(mal)?]).map_err(mal)?;
            let (f, d) = y[0].try_extract_tensor::<f32>().map_err(mal)?;
            (f.iter().map(|v| *v as usize).collect::<Vec<_>>(), d.to_vec())
        };
        // Con la primera clave sola, el modelo dice en qué idioma se habla y si hay voz.
        let notas = self.sigue(&[EMPIEZA], &visto, &mut Vec::new())?;
        let silencio = suave(&notas)[SILENCIO];
        let lengua = self.idiomas.iter().find(|(_, n)| *n == idioma).map(|(i, _)| *i).unwrap_or_else(|| IDIOMAS.start + mayor(&notas[IDIOMAS]));
        let (mut memoria, mut claves, mut dichas, mut suma) = (Vec::new(), vec![EMPIEZA, lengua as i64, TRANSCRIBE], Vec::<usize>::new(), 0f32);
        while dichas.len() < 220 {
            let mut l = self.sigue(&claves, &visto, &mut memoria)?;
            for i in self.callar.iter().copied().chain([SIN_TIEMPOS]).chain(FIN + 1..SIN_TIEMPOS) {
                l[i] = f32::MIN;
            }
            self.reglas(&dichas, dura, &mut l);
            let p = suave(&l);
            // Si entre todos los tiempos pesan más que la mejor palabra, toca un tiempo.
            if p[TIEMPO..].iter().sum::<f32>() > p[..TIEMPO].iter().copied().fold(0.0, f32::max) {
                l[..TIEMPO].fill(f32::MIN);
            }
            let k = mayor(&l);
            suma += p[k].max(1e-9).ln();
            if k == FIN {
                break;
            }
            dichas.push(k);
            claves = vec![k as i64];
            if repite(&dichas) {
                break;
            }
        }
        let seguro = suma / (dichas.len() + 1) as f32;
        if silencio > 0.6 && seguro < -1.0 {
            return Ok(json!({ "frases": [], "hasta": dura, "idioma": self.idiomas.get(&lengua) }));
        }
        let (frases, hasta) = self.frases(&dichas, dura);
        Ok(json!({ "frases": frases, "hasta": hasta, "idioma": self.idiomas.get(&lengua) }))
    }

    /// Los tiempos van por parejas, no retroceden y el primero llega pronto.
    fn reglas(&self, dichas: &[usize], dura: f32, l: &mut [f32]) {
        let n = dichas.len();
        let es = |i: usize| dichas[i] >= TIEMPO;
        if n == 0 {
            l[..TIEMPO].fill(f32::MIN);
            l[TIEMPO + 51..].fill(f32::MIN);
            return;
        }
        if es(n - 1) {
            if n == 1 || es(n - 2) { l[TIEMPO..].fill(f32::MIN) } else { l[..FIN].fill(f32::MIN) }
        }
        if let Some(u) = dichas.iter().rev().find(|k| **k >= TIEMPO) {
            // Una frase no puede terminar donde empieza.
            let desde = if es(n - 1) && n > 1 && !es(n - 2) { *u } else { *u + 1 };
            let hasta = desde.min(l.len());
            l[TIEMPO..hasta].fill(f32::MIN);
        }
        let tope = (TIEMPO + (dura / 0.02).ceil() as usize + 1).min(l.len());
        l[tope..].fill(f32::MIN);
    }

    fn texto(&self, k: &[usize]) -> String {
        let b: Vec<u8> = k.iter().filter_map(|i| self.palabras.get(i)).flatten().copied().collect();
        String::from_utf8_lossy(&b).replace('\u{fffd}', "").trim().to_string()
    }
    /// Separa lo dicho en frases. Si la última quedó a medias, se vuelve a escuchar desde donde acabó la anterior.
    fn frases(&self, dichas: &[usize], dura: f32) -> (Vec<Value>, f32) {
        let seg = |k: usize| (k - TIEMPO) as f32 * 0.02;
        let (mut l, mut ini, mut texto, mut hasta) = (Vec::new(), None, Vec::new(), 0.0);
        for k in dichas {
            if *k < TIEMPO {
                texto.push(*k);
            } else if texto.is_empty() {
                ini = Some(seg(*k));
            } else {
                let (a, z, t) = (ini.unwrap_or(hasta), seg(*k).min(dura), self.texto(&texto));
                if !t.is_empty() && z > a {
                    l.push(json!({ "de": a, "a": z, "t": t }));
                }
                hasta = z;
                ini = Some(z);
                texto.clear();
            }
        }
        let t = self.texto(&texto);
        if t.is_empty() || l.is_empty() {
            // Nada a medias, o una sola frase sin final: se da por bueno todo el trozo.
            if !t.is_empty() {
                l.push(json!({ "de": ini.unwrap_or(0.0), "a": dura, "t": t }));
            }
            return (l, if dura < 29.5 || hasta < 1.0 { dura } else { hasta });
        }
        (l, hasta.max(1.0))
    }
}
/// El modelo a veces se atasca repitiendo lo mismo: aquí se corta.
fn repite(d: &[usize]) -> bool {
    (1..=12).any(|n| { let v = if n < 4 { 8 } else { 4 }; d.len() >= n * v && (1..v).all(|i| d[d.len() - n..] == d[d.len() - n * (i + 1)..d.len() - n * i]) })
}
