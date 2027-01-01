//! Copias de seguridad de lo que la app guarda: revelados, estrellas, proyectos y referencias. Las fotos no se copian.
use std::{fs, path::{Path, PathBuf}};

use serde_json::{json, Value};

use crate::biblioteca::{escribir, leer_json, Biblioteca, DATOS};

const OTROS: &[&str] = &["carpetas", "medios", "fichas", "alias"];
const CUANTAS: usize = 10;

pub fn ahora() -> String {
    let s = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_secs());
    crate::meta::texto_fecha(s as i64)
}
fn nombres() -> impl Iterator<Item = String> {
    DATOS.iter().chain(OTROS).map(|n| format!("{n}.json"))
}
/// Copia los datos a `d`, que se crea entera o no se crea.
fn copiar(raiz: &Path, d: &Path, con_referencias: bool) -> Result<(), String> {
    let e = |e: std::io::Error| format!("No se pudo hacer la copia: {e}");
    let mut tmp = d.as_os_str().to_owned();
    tmp.push(".parcial");
    let tmp = PathBuf::from(tmp);
    if tmp.exists() {
        fs::remove_dir_all(&tmp).map_err(e)?;
    }
    fs::create_dir_all(&tmp).map_err(e)?;
    for n in nombres() {
        if raiz.join(&n).is_file() {
            fs::copy(raiz.join(&n), tmp.join(&n)).map_err(e)?;
        }
    }
    if con_referencias {
        fs::create_dir_all(tmp.join("referencias")).map_err(e)?;
        for f in fs::read_dir(raiz.join("referencias")).into_iter().flatten().flatten() {
            fs::copy(f.path(), tmp.join("referencias").join(f.file_name())).map_err(e)?;
        }
    }
    fs::write(tmp.join("copia.json"), json!({ "app": "Aurora Aleli", "version": env!("CARGO_PKG_VERSION"), "fecha": ahora() }).to_string()).map_err(e)?;
    fs::rename(&tmp, d).map_err(e)
}
fn guardadas(raiz: &Path) -> Vec<String> {
    let mut l: Vec<String> = fs::read_dir(raiz.join("copias")).into_iter().flatten().flatten()
        .filter(|x| x.path().join("copia.json").is_file()).map(|x| x.file_name().to_string_lossy().into_owned()).collect();
    l.sort_by(|a, b| b.cmp(a));
    l
}
/// Una copia por día, al arrancar: conserva cómo estaba todo antes de empezar. Se guardan las últimas diez.
pub fn diaria(raiz: &Path) {
    let hoy = raiz.join("copias").join(&ahora()[..10]);
    if hoy.exists() || !raiz.join("recetas.json").is_file() {
        return;
    }
    if fs::create_dir_all(raiz.join("copias")).is_ok() && copiar(raiz, &hoy, false).is_ok() {
        for n in guardadas(raiz).iter().skip(CUANTAS) {
            let _ = fs::remove_dir_all(raiz.join("copias").join(n));
        }
    }
}
fn resumen(d: &Path) -> Value {
    let cuantas = |n: &str| leer_json::<Value>(&d.join(format!("{n}.json"))).as_object().map_or(0, |o| o.len());
    json!({ "fecha": leer_json::<Value>(&d.join("copia.json"))["fecha"], "revelados": cuantas("recetas"), "estrellas": cuantas("estrellas") })
}
pub fn lista(raiz: &Path) -> Vec<Value> {
    guardadas(raiz).into_iter().map(|n| { let mut v = resumen(&raiz.join("copias").join(&n)); v["nombre"] = json!(n); v }).collect()
}
/// Copia completa en la carpeta que elija el usuario. Devuelve el nombre de la carpeta creada.
pub fn guardar_en(raiz: &Path, donde: &Path) -> Result<String, String> {
    let n = format!("Aurora Aleli - copia {}", ahora()[..19].replace('T', " ").replace(':', "-"));
    copiar(raiz, &donde.join(&n), true)?;
    Ok(n)
}
/// Carpeta de una copia automática, si el nombre es de una que existe.
pub fn de_lista(raiz: &Path, nombre: &str) -> Option<PathBuf> {
    guardadas(raiz).contains(&nombre.to_owned()).then(|| raiz.join("copias").join(nombre))
}
/// Sustituye los datos por los de la copia. Antes guarda los actuales, por si se quiere volver.
pub fn recuperar(b: &Biblioteca, origen: &Path) -> Result<Value, String> {
    if leer_json::<Value>(&origen.join("copia.json"))["app"] != "Aurora Aleli" {
        return Err("Esa carpeta no es una copia de Aurora Aleli.".into());
    }
    let mut datos = Vec::new();
    for n in nombres() {
        let p = origen.join(&n);
        if p.is_file() {
            let t = fs::read(&p).map_err(|e| format!("No se pudo leer la copia: {e}"))?;
            serde_json::from_slice::<Value>(&t).map_err(|_| format!("La copia está dañada: {n}."))?;
            datos.push((n, t));
        }
    }
    let raiz = &b.raiz;
    fs::create_dir_all(raiz.join("copias")).map_err(|e| e.to_string())?;
    let antes = crate::biblioteca::libre(&raiz.join("copias"), &format!("{} antes de recuperar", &ahora()[..10]));
    copiar(raiz, &antes, false)?;
    let viejas: Value = leer_json(&raiz.join("recetas.json"));
    let mias = b.carpetas();
    for n in nombres() {
        // Lo que no estaba en la copia se quita: queda en la copia de antes.
        match datos.iter().find(|d| d.0 == n) {
            Some((_, t)) => escribir(&raiz.join(&n), t)?,
            None if raiz.join(&n).is_file() => fs::remove_file(raiz.join(&n)).map_err(|e| e.to_string())?,
            None => {}
        }
    }
    let mut c = b.carpetas();
    c.extend(mias.into_iter().filter(|p| !c.contains(p)).collect::<Vec<_>>());
    b.poner_carpetas(&c)?;
    for f in fs::read_dir(origen.join("referencias")).into_iter().flatten().flatten() {
        let _ = fs::copy(f.path(), raiz.join("referencias").join(f.file_name()));
    }
    // Las vistas de fotos cuyo revelado cambia ya no valen.
    let nuevas: Value = leer_json(&raiz.join("recetas.json"));
    let claves: std::collections::HashSet<&String> = [&viejas, &nuevas].into_iter().filter_map(|v| v.as_object()).flat_map(|o| o.keys()).collect();
    for id in claves.into_iter().filter(|k| viejas[k.as_str()] != nuevas[k.as_str()]) {
        for s in ["", "-400"] {
            let _ = fs::remove_file(raiz.join(format!("vistas/{id}{s}.jpg")));
        }
    }
    b.releer();
    Ok(resumen(raiz))
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn copia_y_recupera() {
        let d = std::env::temp_dir().join(format!("aurora-copias-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        let b = Biblioteca::nueva(d.join("Datos"));
        b.guardar_datos("recetas", r#"{"a":{"luz":1},"b":{"luz":2}}"#).unwrap();
        fs::write(b.raiz.join("vistas/a.jpg"), "x").unwrap();
        fs::write(b.raiz.join("vistas/b.jpg"), "x").unwrap();
        fs::write(b.raiz.join("referencias/r-400.jpg"), "x").unwrap();
        diaria(&b.raiz);
        diaria(&b.raiz);
        assert_eq!(lista(&b.raiz).len(), 1);
        assert_eq!(lista(&b.raiz)[0]["revelados"], 2);
        let n = guardar_en(&b.raiz, &d).unwrap();
        b.guardar_datos("recetas", r#"{"a":{"luz":1},"b":{"luz":9}}"#).unwrap();
        b.guardar_datos("estrellas", r#"{"a":5}"#).unwrap();
        fs::remove_file(b.raiz.join("referencias/r-400.jpg")).unwrap();
        assert!(recuperar(&b, &d).is_err());
        recuperar(&b, &d.join(&n)).unwrap();
        assert_eq!(b.leer_datos("recetas").unwrap(), r#"{"a":{"luz":1},"b":{"luz":2}}"#);
        assert_eq!(b.leer_datos("estrellas").unwrap(), "null");
        assert!(b.raiz.join("referencias/r-400.jpg").is_file());
        assert!(b.raiz.join("vistas/a.jpg").is_file() && !b.raiz.join("vistas/b.jpg").exists());
        // Y se puede volver a como estaba justo antes.
        let antes = lista(&b.raiz).into_iter().find(|x| x["nombre"].as_str().unwrap().contains("antes")).unwrap();
        recuperar(&b, &de_lista(&b.raiz, antes["nombre"].as_str().unwrap()).unwrap()).unwrap();
        assert_eq!(b.leer_datos("estrellas").unwrap(), r#"{"a":5}"#);
        assert!(de_lista(&b.raiz, "../Datos").is_none());
        fs::remove_dir_all(&d).unwrap();
    }
}
