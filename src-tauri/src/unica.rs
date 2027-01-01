//! Una sola ventana por biblioteca: dos a la vez escribirían los mismos datos. La segunda le pasa sus fotos a la primera y se va.
use std::{fs, path::Path, time::{Duration, SystemTime}};

use serde_json::{json, Value};
use windows::{core::HSTRING, Win32::{
    Foundation::{GetLastError, ERROR_ALREADY_EXISTS, HANDLE},
    System::Threading::{CreateEventW, CreateMutexW, SetEvent, WaitForSingleObject, INFINITE},
    UI::WindowsAndMessaging::{AllowSetForegroundWindow, ASFW_ANY},
}};

/// Aviso con nombre que comparten las dos copias. Dura lo que el programa.
pub struct Aviso(isize);

/// Devuelve el aviso si es la primera; nada si ya había otra, que recibe `args`.
pub fn primera(raiz: &Path, args: &[String], lightroom: bool) -> Option<Aviso> {
    let n = raiz.canonicalize().unwrap_or_else(|_| raiz.to_owned()).to_string_lossy().to_lowercase()
        .bytes().fold(0xcbf2_9ce4_8422_2325_u64, |h, b| (h ^ b as u64).wrapping_mul(0x100_0000_01b3));
    let entrada = raiz.join("entrada");
    // SAFETY: los nombres viven durante las llamadas; los objetos se quedan abiertos hasta que acaba el proceso, a propósito.
    unsafe {
        // El instalador mira este nombre para no cambiar el programa mientras está abierto.
        let _ = CreateMutexW(None, false, &HSTRING::from("AuroraAleliAbierta"));
        let Ok(e) = CreateEventW(None, false, false, &HSTRING::from(format!("Local\\AuroraAleli-aviso-{n:x}"))) else { return Some(Aviso(0)) };
        let m = CreateMutexW(None, false, &HSTRING::from(format!("Local\\AuroraAleli-{n:x}")));
        if m.is_ok() && GetLastError() == ERROR_ALREADY_EXISTS {
            let t = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).unwrap_or_default().as_nanos();
            let (p, tmp) = (entrada.join(format!("{t}.json")), entrada.join(format!("{t}.tmp")));
            let _ = fs::create_dir_all(&entrada);
            let _ = fs::write(&tmp, json!({ "args": args, "lightroom": lightroom }).to_string()).and_then(|_| fs::rename(tmp, p));
            let _ = AllowSetForegroundWindow(ASFW_ANY);
            let _ = SetEvent(e);
            return None;
        }
        Some(Aviso(e.0 as isize))
    }
}
/// Espera en otro hilo a que lleguen más fotos. Lo que quedó de otro día no se abre.
pub fn escuchar(raiz: &Path, a: Aviso, llega: impl Fn(Vec<String>, bool) + Send + 'static) {
    let entrada = raiz.join("entrada");
    if a.0 == 0 {
        return;
    }
    std::thread::spawn(move || loop {
        // SAFETY: el aviso sigue abierto mientras vive el programa.
        unsafe { WaitForSingleObject(HANDLE(a.0 as _), INFINITE) };
        let mut l: Vec<_> = fs::read_dir(&entrada).into_iter().flatten().flatten().map(|f| f.path()).filter(|p| p.extension().is_some_and(|e| e == "json")).collect();
        l.sort();
        for p in l {
            let viejo = fs::metadata(&p).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).is_some_and(|d| d > Duration::from_secs(60));
            let v: Value = crate::biblioteca::leer_json(&p);
            let _ = fs::remove_file(&p);
            if !viejo {
                llega(serde_json::from_value(v["args"].clone()).unwrap_or_default(), v["lightroom"] == true);
            }
        }
    });
}
