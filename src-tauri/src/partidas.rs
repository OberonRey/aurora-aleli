//! Fotos de partida. Lo que vuelve a Lightroom ya lleva el revelado puesto; para poder retocarlo sin revelar encima de lo
//! revelado, se guarda la foto tal como llegó. El archivo devuelto lleva una marca (ImageUniqueID) que dice cuál es la suya.
use std::{fs, path::{Path, PathBuf}, time::{SystemTime, UNIX_EPOCH}};

const DE_FUERA: &str = "original.txt";

pub struct Partidas { pub raiz: PathBuf }

/// 32 cifras hexadecimales: es lo que admite el campo y no puede ser una ruta.
fn valida(m: &str) -> bool {
    m.len() == 32 && m.bytes().all(|b| b.is_ascii_hexdigit())
}
pub fn marca_nueva(id: &str) -> String {
    let t = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_nanos());
    let h = |mut h: u64| { for b in format!("{id}|{t}|{}", std::process::id()).bytes() { h = (h ^ u64::from(b)).wrapping_mul(0x0000_0100_0000_01b3); } h };
    format!("{:016x}{:016x}", h(0xcbf2_9ce4_8422_2325), h(0x9e37_79b9_7f4a_7c15))
}
pub fn libre(p: &Path) -> u64 {
    use windows::{core::HSTRING, Win32::Storage::FileSystem::GetDiskFreeSpaceExW};
    let mut n = 0;
    // SAFETY: `n` vive durante la llamada.
    unsafe { GetDiskFreeSpaceExW(&HSTRING::from(p), Some(&mut n), None, None) }.map_or(0, |_| n)
}
fn peso(d: &Path) -> u64 {
    fs::read_dir(d).into_iter().flatten().flatten().filter_map(|f| f.metadata().ok()).map(|m| m.len()).sum()
}

impl Partidas {
    fn carpeta(&self) -> PathBuf {
        self.raiz.join("partidas")
    }
    /// La foto de la que salió un archivo devuelto, si aún se tiene.
    pub fn de(&self, devuelta: &Path) -> Option<(String, PathBuf)> {
        let m = crate::meta::marca(devuelta).filter(|m| valida(m))?;
        let d = self.carpeta().join(&m);
        let p = match fs::read_to_string(d.join(DE_FUERA)) {
            Ok(t) => PathBuf::from(t.trim()),
            Err(_) => fs::read_dir(&d).ok()?.flatten().map(|f| f.path()).find(|p| p.is_file())?,
        };
        p.is_file().then_some((m, p))
    }
    /// El original no se toca: basta con saber dónde está.
    pub fn apuntar(&self, marca: &str, original: &Path) -> Option<PathBuf> {
        let d = self.carpeta().join(valida(marca).then_some(marca)?);
        fs::create_dir_all(&d).and_then(|_| fs::write(d.join(DE_FUERA), original.to_string_lossy().as_bytes())).ok()?;
        Some(original.to_owned())
    }
    /// Aparta la foto antes de que se escriba encima. `tope` son los bytes que pueden ocupar todas; sin sitio, no se guarda.
    pub fn apartar(&self, marca: &str, foto: &Path, tope: u64) -> Option<PathBuf> {
        let d = self.carpeta().join(valida(marca).then_some(marca)?);
        let tam = fs::metadata(foto).ok()?.len();
        fs::create_dir_all(&d).ok()?;
        if tam > tope || libre(&d) < tam + (2 << 30) {
            let _ = fs::remove_dir(&d);
            return None;
        }
        let p = d.join(foto.file_name()?);
        if fs::copy(foto, &p).ok() != Some(tam) {
            let _ = fs::remove_dir_all(&d);
            return None;
        }
        self.aligerar(tope, marca);
        Some(p)
    }
    /// Quita las más antiguas hasta caber en `tope`. Solo borra carpetas que ha creado este módulo.
    fn aligerar(&self, tope: u64, menos: &str) {
        let mut l: Vec<_> = fs::read_dir(self.carpeta()).into_iter().flatten().flatten()
            .filter(|d| d.file_type().is_ok_and(|t| t.is_dir()) && valida(&d.file_name().to_string_lossy()))
            .map(|d| (d.metadata().and_then(|m| m.modified()).unwrap_or(UNIX_EPOCH), peso(&d.path()), d)).collect();
        l.sort_by_key(|x| x.0);
        let mut total: u64 = l.iter().map(|x| x.1).sum();
        for (_, n, d) in l {
            if total <= tope {
                break;
            }
            if d.file_name().to_string_lossy() != menos && !d.path().join(DE_FUERA).exists() && fs::remove_dir_all(d.path()).is_ok() {
                total -= n;
            }
        }
    }
    pub fn ocupado(&self) -> u64 {
        fs::read_dir(self.carpeta()).into_iter().flatten().flatten().map(|d| peso(&d.path())).sum()
    }
    pub fn vaciar(&self) {
        self.aligerar(0, "");
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;
    #[test]
    fn aparta_recupera_y_aligera() {
        let d = std::env::temp_dir().join(format!("aurora-partidas-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        let (p, f) = (Partidas { raiz: d.join("Datos") }, d.join("una-Editar.tif"));
        fs::write(&f, [7u8; 1000]).unwrap();
        let (a, b) = (marca_nueva("a"), marca_nueva("b"));
        assert!(valida(&a) && a != b && !valida("../../fuera/////////////////////"));
        assert!(p.apartar(&a, &f, 10).is_none() && p.apartar("..", &f, 5000).is_none());
        let g = p.apartar(&a, &f, 1500).unwrap();
        // El mismo nombre, tamaño y fecha: la foto conserva su clave, y con ella sus ajustes.
        assert_eq!(crate::biblioteca::id_de(&g), crate::biblioteca::id_de(&f));
        let o = d.join("dos.arw");
        fs::write(&o, b"raw").unwrap();
        assert_eq!(p.apuntar(&marca_nueva("o"), &o), Some(o.clone()));
        assert!(p.apartar(&b, &f, 1500).is_some() && !g.exists());
        p.vaciar();
        assert!(p.ocupado() < 300 && f.exists() && o.exists());
        fs::remove_dir_all(&d).unwrap();
    }
}
