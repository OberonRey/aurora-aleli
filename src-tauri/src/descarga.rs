//! Descarga de los modelos de IA, uno a uno y cuando hacen falta. Cada archivo se comprueba antes de usarlo.
use std::{fs::{self, File, OpenOptions}, io::{Read, Seek, SeekFrom, Write}, path::Path, sync::{atomic::{AtomicBool, Ordering}, Mutex}};

use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::{ia, red};

/// Nombre, bytes y huella SHA-256 de cada archivo. Solo se acepta exactamente ese contenido, venga de donde venga.
const ARCHIVOS: [(&str, u64, &str); 14] = [
    ("DirectML.dll", 18527776, "b73972115320e906a49602f2027a3266622881b0d325ba685e0f165a9482a8d7"),
    ("onnxruntime.dll", 17328152, "e7eedec6a6f26dc39dc948276a75ef6d2bee3fff944d874ceed0bbd3b97bff40"),
    ("distancia.onnx", 49642442, "2df6223f206b5164e21f664ace61dabeb9bb6a49b8b5a3e00510b4807d0f5b04"),
    ("sujeto.onnx", 114538221, "d39b897ceb16ae654c1731f3dba0cf9b368d9cae74b5a57459b455cc8bfec402"),
    ("ruido.onnx", 3798678, "231be201ab413dbc999d7951caa9844846b93a12a40a41e037d6b5888ed4e88c"),
    ("scunet_color_real_psnr.onnx.data", 73138176, "98825ea1210b641c71e5f052f582c70c49fd44b35387ebe2c034268c17df3feb"),
    ("raw.onnx", 117179233, "76077c2312cae19eb87aa7f5c6879d29324f556d4ba06ed36c50c1f021cc9c7c"),
    ("objeto.onnx", 162683048, "82ee8774d6c362de06b35481ff6e6e68bb33ed5973aee8c45c606dfae7300d06"),
    ("objeto-clic.onnx", 20603850, "606d43f1f16e2c61dafb93d7781f7461c9604baf10aaf372ddf77e3bdddb1e8d"),
    ("subtitulos-oido.onnx", 92326160, "a43a83f3c5361cd591cfa7c36f14b43cf7cb22f47a415cc14a8d557be800fa92"),
    ("subtitulos-texto.onnx", 156750845, "ec07c3cbb64172c39791e26ee870a65ac22b458c36722bfe2776b3dbf741e0c9"),
    ("subtitulos-palabras.json", 1036584, "50d6a919f0a0601d56a04eb583c780d18553aa388254ba3158eb6a00f13e2c1a"),
    ("subtitulos-ajustes.json", 3893, "f538b28220c6a6d6f1af1458d4141cacb4ef4963df3de98a19490440c412ddf0"),
    ("forma.onnx", 75778144, "4afcc0893dbb3c0c63e270f8bb24bfa63ccf2dc68ab9c0c3601fdae4f0aafd9b"),
];
/// Lo que ejecuta los modelos: llega con el primero que se descargue.
const MOTOR: [&str; 2] = ["DirectML.dll", "onnxruntime.dll"];
/// Cada tanda de modelos se publica aparte y no se vuelve a tocar: las versiones antiguas siguen encontrando los suyos.
const ORIGEN: &str = "https://github.com/OberonRey/aurora-aleli/releases/download/modelos-1/";
const ORIGEN_2: &str = "https://github.com/OberonRey/aurora-aleli/releases/download/modelos-2/";
const EN_LA_2: [&str; 1] = ["forma.onnx"];

fn ficha(n: &str) -> Option<&'static (&'static str, u64, &'static str)> {
    ARCHIVOS.iter().find(|a| a.0 == n)
}
/// Está y con su tamaño exacto: una copia a medias no cuenta.
pub fn listo(d: &Path, n: &str) -> bool {
    ficha(n).is_some_and(|a| d.join(n).metadata().is_ok_and(|m| m.is_file() && m.len() == a.1))
}
pub fn motor_listo(d: &Path) -> bool {
    MOTOR.iter().all(|n| listo(d, n))
}
fn faltan(d: &Path, cual: &str) -> Vec<&'static (&'static str, u64, &'static str)> {
    let Some((_, a)) = ia::MODELOS.iter().find(|m| m.0 == cual) else { return Vec::new() };
    MOTOR.iter().chain(a.iter()).filter(|n| !listo(d, n)).filter_map(|n| ficha(n)).collect()
}
fn peso(cual: &str) -> u64 {
    ia::MODELOS.iter().find(|m| m.0 == cual).map_or(0, |m| m.1.iter().filter_map(|n| ficha(n)).map(|a| a.1).sum())
}
/// Por modelo: { listo, pesa, baja }. `baja` es lo que falta por descargar, con el motor si aún no está.
pub fn lista() -> Value {
    let d = ia::carpeta();
    let m: serde_json::Map<_, _> = ia::MODELOS.iter().map(|(n, _)| {
        let f = faltan(&d, n);
        (n.to_string(), json!({ "listo": f.is_empty(), "pesa": peso(n), "baja": f.iter().map(|a| a.1).sum::<u64>() }))
    }).collect();
    json!({ "motor": motor_listo(&d), "pesaMotor": MOTOR.iter().filter_map(|n| ficha(n)).map(|a| a.1).sum::<u64>(), "modelos": m })
}

#[derive(Default)]
pub struct Descarga {
    en_marcha: Mutex<()>,
    dejar: AtomicBool,
}
impl Descarga {
    pub fn cancelar(&self) {
        self.dejar.store(true, Ordering::Relaxed);
    }
    /// Descarga lo que falte de `cuales`. `avance(hecho, total)` en bytes. Devuelve false si se canceló:
    /// lo ya recibido se conserva y la próxima vez sigue desde ahí.
    pub fn bajar(&self, cuales: &[String], avance: &mut dyn FnMut(u64, u64)) -> Result<bool, String> {
        let origen = std::env::var("AURORA_ORIGEN").unwrap_or_else(|_| ORIGEN.into());
        self.bajar_de(&ia::carpeta(), &origen, cuales, avance)
    }
    fn bajar_de(&self, d: &Path, origen: &str, cuales: &[String], avance: &mut dyn FnMut(u64, u64)) -> Result<bool, String> {
        let Ok(_uno) = self.en_marcha.try_lock() else { return Err("Ya hay una descarga en marcha.".into()) };
        self.dejar.store(false, Ordering::Relaxed);
        let mut l: Vec<_> = Vec::new();
        for a in cuales.iter().flat_map(|c| faltan(d, c)) { if !l.contains(&a) { l.push(a) } }
        self.traer(d, origen, &l, avance)
    }
    fn traer(&self, d: &Path, origen: &str, l: &[&(&str, u64, &str)], avance: &mut dyn FnMut(u64, u64)) -> Result<bool, String> {
        let total: u64 = l.iter().map(|a| a.1).sum();
        fs::create_dir_all(d).map_err(|e| no_escribe(&e))?;
        let parte = |n: &str| d.join(format!("{n}.parte"));
        let hay: u64 = l.iter().map(|a| parte(a.0).metadata().map_or(0, |m| m.len().min(a.1))).sum();
        let libre = crate::partidas::libre(d);
        if libre > 0 && libre < total - hay + (200 << 20) {
            return Err(format!("No hay sitio suficiente en el disco: hacen falta {} MB.", (total - hay + (200 << 20)) >> 20));
        }
        let mut hecho = 0;
        for a in l {
            let p = parte(a.0);
            // Si se corta la conexión, lo intenta otras dos veces desde donde iba.
            let (mut intentos, sin_arreglo) = (0, std::cell::Cell::new(false));
            loop {
                match self.uno(if origen == ORIGEN && EN_LA_2.contains(&a.0) { ORIGEN_2 } else { origen }, a, &p, &sin_arreglo, &mut |n| avance(hecho + n, total)) {
                    Ok(true) => break,
                    Ok(false) => return Ok(false),
                    Err(e) if sin_arreglo.get() || intentos == 2 || self.dejar.load(Ordering::Relaxed) => return Err(e),
                    Err(_) => { intentos += 1; std::thread::sleep(std::time::Duration::from_millis(1500)); }
                }
            }
            fs::rename(&p, d.join(a.0)).map_err(|e| no_escribe(&e))?;
            hecho += a.1;
        }
        Ok(true)
    }
    /// Un archivo, hasta `p`. Solo devuelve true si su contenido es exactamente el esperado. Marca `sin_arreglo` si repetir no serviría.
    fn uno(&self, origen: &str, (nombre, bytes, huella): &(&str, u64, &str), p: &Path, sin_arreglo: &std::cell::Cell<bool>, avance: &mut dyn FnMut(u64)) -> Result<bool, String> {
        let firme = |t: String| { sin_arreglo.set(true); t };
        let (mut suma, mut n) = (Sha256::new(), 0u64);
        if p.metadata().is_ok_and(|m| m.len() > *bytes) { let _ = fs::remove_file(p); }
        if let Ok(mut f) = File::open(p) {
            let mut b = vec![0u8; 1 << 20];
            loop { let k = f.read(&mut b).map_err(|e| e.to_string())?; if k == 0 { break } suma.update(&b[..k]); n += k as u64; }
        }
        avance(n);
        if n < *bytes {
            let u = red::Url::leer(&format!("{origen}{nombre}")).ok_or("Dirección no válida.")?;
            let f = std::cell::RefCell::new(OpenOptions::new().create(true).truncate(false).write(true).open(p).and_then(|mut f| f.seek(SeekFrom::End(0)).map(|_| f)).map_err(|e| firme(no_escribe(&e)))?);
            let (estado, desde) = (std::cell::RefCell::new((suma, n)), n);
            let fin = red::pedir(&u, desde, &mut |c| match c {
                206 if desde > 0 => Ok(()),
                // No sabe seguir desde la mitad: se empieza de nuevo.
                200 => { let mut f = f.borrow_mut(); f.set_len(0).and_then(|_| f.rewind()).map_err(|e| firme(no_escribe(&e)))?; *estado.borrow_mut() = (Sha256::new(), 0); Ok(()) }
                404 => Err(firme("Ese modelo ya no está disponible. Actualiza Aurora Aleli.".into())),
                c => Err(format!("El servidor respondió con el código {c}. Inténtalo más tarde.")),
            }, &mut |b| {
                if self.dejar.load(Ordering::Relaxed) { return Ok(false) }
                let mut e = estado.borrow_mut();
                e.1 += b.len() as u64;
                if e.1 > *bytes { return Err(firme("El archivo recibido no es el esperado.".into())) }
                e.0.update(b);
                f.borrow_mut().write_all(b).map_err(|e| firme(no_escribe(&e)))?;
                avance(e.1);
                Ok(true)
            });
            f.into_inner().sync_all().map_err(|e| e.to_string())?;
            (suma, n) = estado.into_inner();
            if n > *bytes { let _ = fs::remove_file(p); }
            if !fin? { return Ok(false) }
            if n < *bytes { return Err("Se ha cortado la conexión.".into()) }
        }
        if suma.finalize().iter().map(|b| format!("{b:02x}")).collect::<String>() != *huella {
            let _ = fs::remove_file(p);
            return Err(firme("El archivo recibido no es el esperado y se ha descartado. Inténtalo de nuevo.".into()));
        }
        Ok(true)
    }
}
fn no_escribe(e: &std::io::Error) -> String {
    format!("No se pudo guardar en la carpeta «modelos» del programa. {e}")
}
/// Borra los archivos de un modelo para dejar sitio. El motor se queda: puede estar en uso.
pub fn quitar(cual: &str) -> Result<(), String> {
    let (d, Some((_, a))) = (ia::carpeta(), ia::MODELOS.iter().find(|m| m.0 == cual)) else { return Err("Modelo desconocido.".into()) };
    for n in *a {
        for p in [d.join(n), d.join(format!("{n}.parte"))] {
            match fs::remove_file(&p) { Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(format!("No se pudo borrar. {e}")), _ => {} }
        }
    }
    Ok(())
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use std::{io::{BufRead, BufReader}, net::TcpListener};

    /// Servidor mínimo: cada petición recibe lo que diga `responde(desde)`: código, cuerpo y bytes que anuncia.
    fn servidor(veces: usize, responde: impl Fn(usize, usize) -> (u32, Vec<u8>, usize) + Send + 'static) -> String {
        let s = TcpListener::bind("127.0.0.1:0").unwrap();
        let u = format!("http://{}/", s.local_addr().unwrap());
        std::thread::spawn(move || for i in 0..veces {
            let (mut c, _) = s.accept().unwrap();
            let mut desde = 0;
            for l in BufReader::new(c.try_clone().unwrap()).lines() {
                let l = l.unwrap();
                if let Some(r) = l.strip_prefix("Range: bytes=") { desde = r.trim_end_matches('-').parse().unwrap(); }
                if l.is_empty() { break }
            }
            let (cod, d, dice) = responde(i, desde);
            let _ = write!(c, "HTTP/1.1 {cod} X\r\nContent-Length: {dice}\r\nConnection: close\r\n\r\n");
            let _ = c.write_all(&d);
        });
        u
    }
    fn carpeta(n: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("aurora-descarga-{n}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        d
    }
    fn datos() -> (Vec<u8>, String) {
        let d: Vec<u8> = (0..700_000u32).map(|i| (i * 7 % 251) as u8).collect();
        let h = Sha256::digest(&d).iter().map(|b| format!("{b:02x}")).collect();
        (d, h)
    }

    #[test]
    fn baja_comprueba_y_sigue_tras_un_corte() {
        let (d, h) = datos();
        let (x, dir) = (d.clone(), carpeta("corte"));
        // La primera vez se corta a la mitad; la segunda sigue desde donde iba.
        let u = servidor(2, move |i, desde| if i == 0 { (200, x[..300_000].to_vec(), x.len()) } else { assert!(desde > 0); (206, x[desde..].to_vec(), x.len() - desde) });
        let (mut ultimo, a) = (0, ("a.bin", d.len() as u64, h.as_str()));
        assert_eq!(Descarga::default().traer(&dir, &u, &[&a], &mut |n, t| { assert!(n <= t); ultimo = n; }), Ok(true));
        assert_eq!((fs::read(dir.join("a.bin")).unwrap() == d, ultimo, dir.join("a.bin.parte").exists()), (true, d.len() as u64, false));
        fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn un_archivo_cambiado_no_se_acepta() {
        let (d, h) = datos();
        let (mut x, dir) = (d.clone(), carpeta("malo"));
        x[1000] ^= 1;
        let u = servidor(1, move |_, _| (200, x.clone(), x.len()));
        let a = ("a.bin", d.len() as u64, h.as_str());
        assert!(Descarga::default().traer(&dir, &u, &[&a], &mut |_, _| {}).unwrap_err().contains("no es el esperado"));
        assert!(!dir.join("a.bin").exists() && !dir.join("a.bin.parte").exists());
        fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn cancelar_conserva_lo_recibido() {
        let (d, h) = datos();
        let (x, dir, q) = (d.clone(), carpeta("para"), Descarga::default());
        let u = servidor(2, move |_, desde| (if desde > 0 { 206 } else { 200 }, x[desde..].to_vec(), x.len() - desde));
        let a = ("a.bin", d.len() as u64, h.as_str());
        assert_eq!(q.traer(&dir, &u, &[&a], &mut |n, _| if n > 100_000 { q.cancelar() }), Ok(false));
        let va = dir.join("a.bin.parte").metadata().unwrap().len();
        assert!(va > 0 && va < d.len() as u64);
        q.dejar.store(false, Ordering::Relaxed);
        assert_eq!(q.traer(&dir, &u, &[&a], &mut |_, _| {}), Ok(true));
        fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn todos_los_modelos_tienen_ficha() {
        for n in ia::MODELOS.iter().flat_map(|m| m.1).chain(&MOTOR) { assert!(ficha(n).is_some_and(|a| a.2.len() == 64), "{n}"); }
        assert_eq!(faltan(Path::new("no-existe"), "subtitulos").len(), 6);
    }
    #[test]
    fn los_modelos_nuevos_vienen_de_su_tanda() {
        assert!(EN_LA_2.iter().all(|n| ficha(n).is_some()) && ORIGEN_2.ends_with("/modelos-2/"));
        assert!(ARCHIVOS.iter().filter(|a| !EN_LA_2.contains(&a.0)).count() == 13);
    }
}
