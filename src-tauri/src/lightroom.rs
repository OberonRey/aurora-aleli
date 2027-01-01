//! Ida y vuelta con Lightroom Classic.
//!
//! Hay dos caminos. En «Editar en», Lightroom abre el programa con el nombre `PARA` y una copia que ya es suya: se guarda
//! encima. El complemento manda un encargo, un texto con una línea `foto<TAB>original<TAB>salida` por foto: el original no se
//! toca y el resultado va a `salida`. Lo terminado se apunta junto al encargo, en `.hechas`, y el complemento lo recoge.
use std::{collections::HashMap, fs, io::Write, path::{Path, PathBuf}, sync::Mutex, time::{Duration, SystemTime}};

use serde_json::{json, Value};

use crate::{biblioteca::Biblioteca, nombre, partidas::{marca_nueva, Partidas}};

pub const PARA: &str = "Aurora Aleli para Lightroom";
pub const ENCARGO: &str = "aurora-encargo";

#[derive(Debug, PartialEq)]
pub struct Pedido {
    pub entrada: PathBuf,
    /// Dónde va el resultado. Nada si solo hay que abrir la foto.
    pub salida: Option<PathBuf>,
    recado: Option<PathBuf>,
}
struct Encargo {
    pedido: Pedido,
    lista: bool,
    reciente: bool,
    /// Marca que une el resultado con su foto de partida, y si esa foto ya está a salvo.
    marca: String,
    a_salvo: bool,
}
#[derive(Default)]
pub struct Lightroom {
    /// Lo que ha llegado y la ventana aún no ha recogido.
    cola: Mutex<Vec<Value>>,
    encargos: Mutex<HashMap<String, Encargo>>,
}

/// ¿Lo ha abierto Lightroom? Se sabe por el nombre con el que se llama al programa.
pub fn llamado_por_lightroom() -> bool {
    std::env::current_exe().ok().and_then(|p| Some(p.file_stem()?.to_string_lossy().eq_ignore_ascii_case(PARA))).unwrap_or(false)
}
fn leer_encargo(p: &Path) -> Vec<Pedido> {
    let t = fs::read_to_string(p).unwrap_or_default();
    t.trim_start_matches('\u{feff}').lines().filter_map(|l| {
        let mut c = l.trim_end_matches('\r').split('\t');
        let (Some("foto"), Some(e), Some(s), None) = (c.next(), c.next(), c.next(), c.next()) else { return None };
        let (entrada, salida) = (PathBuf::from(e), PathBuf::from(s));
        // Solo crea archivos TIFF nuevos, junto a fotos que existen.
        let vale = entrada.is_file() && salida.is_absolute() && !salida.exists()
            && salida.extension().is_some_and(|x| x.eq_ignore_ascii_case("tif")) && salida.parent().is_some_and(Path::is_dir);
        vale.then(|| Pedido { entrada, salida: Some(salida), recado: Some(p.to_owned()) })
    }).collect()
}
pub fn entender(args: &[String], de_lightroom: bool) -> Vec<Pedido> {
    args.iter().map(PathBuf::from).filter(|p| p.is_file()).flat_map(|p| {
        if p.extension().is_some_and(|e| e.eq_ignore_ascii_case(ENCARGO)) {
            return leer_encargo(&p);
        }
        // Lightroom solo admite de vuelta el mismo formato que mandó.
        let suya = de_lightroom && matches!(crate::meta::extension(&p).as_str(), "tif" | "tiff" | "jpg" | "jpeg");
        vec![Pedido { salida: suya.then(|| p.clone()), entrada: p, recado: None }]
    }).collect()
}
fn hace_poco(p: &Path) -> bool {
    fs::metadata(p).and_then(|m| m.created()).ok()
        .is_some_and(|t| SystemTime::now().duration_since(t).unwrap_or_default() < Duration::from_secs(900))
}

impl Lightroom {
    pub fn recibir(&self, l: Vec<Pedido>, b: &Biblioteca) {
        for p in l {
            let Some(id) = b.anotar(&p.entrada) else { continue };
            let sobre = p.salida.as_ref() == Some(&p.entrada);
            let reciente = !sobre || hace_poco(&p.entrada);
            // Un resultado nuestro que vuelve: se sigue desde la foto de la que salió, con sus ajustes.
            let de = Some(Partidas { raiz: b.raiz.clone() }).filter(|_| sobre).and_then(|q| q.de(&p.entrada)).and_then(|(m, r)| Some((m, b.anotar(&r)?, nombre(&r))));
            if let Some((marca, de_id, de_nombre)) = de {
                self.cola.lock().unwrap().push(json!({
                    "acabada": false, "nombre": de_nombre, "id": de_id, "lightroom": true, "sobre": true, "reciente": true,
                    "formato": if crate::meta::extension(&p.entrada).starts_with("jp") { "jpg" } else { "tif" },
                    "guardada": { "id": id, "nombre": nombre(&p.entrada) },
                }));
                let mut l = self.encargos.lock().unwrap();
                l.insert(de_id, Encargo { pedido: Pedido { entrada: p.entrada.clone(), salida: p.salida.clone(), recado: None }, lista: false, reciente: true, marca, a_salvo: true });
                l.insert(id.clone(), Encargo { marca: marca_nueva(&id), pedido: p, lista: false, reciente, a_salvo: false });
                continue;
            }
            self.cola.lock().unwrap().push(json!({
                "acabada": crate::meta::es_nuestra(&p.entrada),
                "nombre": nombre(&p.entrada), "id": id, "lightroom": p.salida.is_some(), "sobre": sobre, "reciente": reciente,
                "formato": if p.salida.as_deref().is_some_and(|s| crate::meta::extension(s).starts_with("jp")) { "jpg" } else { "tif" },
            }));
            if p.salida.is_some() {
                self.encargos.lock().unwrap().insert(id.clone(), Encargo { marca: marca_nueva(&id), pedido: p, lista: false, reciente, a_salvo: false });
            }
        }
    }
    pub fn recoger(&self) -> Vec<Value> {
        std::mem::take(&mut *self.cola.lock().unwrap())
    }
    /// Dónde guardar el resultado y la marca que lo une a su foto de partida. Una foto que ya existía antes de llamar al programa solo se sustituye si se confirma.
    pub fn destino(&self, id: &str, confirmado: bool) -> Result<(PathBuf, String), String> {
        let e = self.encargos.lock().unwrap();
        let e = e.get(id).ok_or("Esta foto no viene de Lightroom.")?;
        if !e.reciente && !confirmado {
            return Err("confirmar".into());
        }
        Ok((e.pedido.salida.clone().unwrap(), e.marca.clone()))
    }
    /// Justo antes de escribir el resultado, pone a salvo la foto tal como llegó. `tope`: bytes para todas; 0 es no guardarlas.
    pub fn poner_a_salvo(&self, id: &str, tope: u64, b: &Biblioteca) {
        let Some((p, marca)) = self.encargos.lock().unwrap().get(id).filter(|e| !e.a_salvo).map(|e| (e.pedido.entrada.clone(), e.marca.clone())) else { return };
        let encima = self.encargos.lock().unwrap().get(id).is_some_and(|e| e.pedido.salida.as_ref() == Some(&p));
        let q = Partidas { raiz: b.raiz.clone() };
        let r = if !encima { q.apuntar(&marca, &p) } else if tope > 0 { q.apartar(&marca, &p, tope) } else { None };
        if r.is_some_and(|r| b.anotar(&r).as_deref() == Some(id)) {
            if let Some(e) = self.encargos.lock().unwrap().get_mut(id) {
                e.a_salvo = true;
            }
        }
    }
    /// ¿Se podrá retocar más adelante desde la foto de partida?
    pub fn a_salvo(&self, id: &str) -> bool {
        self.encargos.lock().unwrap().get(id).is_some_and(|e| e.a_salvo)
    }
    pub fn terminar(&self, id: &str, guardada: bool) {
        let mut l = self.encargos.lock().unwrap();
        let Some(e) = l.get_mut(id) else { return };
        e.lista = true;
        let Some(r) = e.pedido.recado.clone() else { return };
        if guardada {
            apuntar(&r, &format!("hecha\t{}\t{}", e.pedido.entrada.display(), e.pedido.salida.as_ref().unwrap().display()));
        }
        if l.values().all(|e| e.lista || e.pedido.recado.as_ref() != Some(&r)) {
            apuntar(&r, "fin");
        }
    }
    /// Al cerrar el programa, el complemento deja de esperar.
    pub fn cerrar(&self) {
        let mut r: Vec<PathBuf> = self.encargos.lock().unwrap().values().filter(|e| !e.lista).filter_map(|e| e.pedido.recado.clone()).collect();
        r.sort();
        r.dedup();
        r.iter().for_each(|r| apuntar(r, "fin"));
    }
    pub fn xmp(&self, id: &str) -> Vec<u8> {
        let p = self.encargos.lock().unwrap().get(id).filter(|e| e.pedido.recado.is_none()).map(|e| e.pedido.entrada.clone());
        p.map(|p| leer_xmp(&p)).unwrap_or_default()
    }
}
fn apuntar(recado: &Path, linea: &str) {
    let _ = fs::OpenOptions::new().create(true).append(true).open(recado.with_extension("hechas")).and_then(|mut f| f.write_all(format!("{linea}\n").as_bytes()));
}

/// Los datos que Lightroom dejó en la copia: palabras clave, título, estrellas… Se devuelven tal cual.
fn leer_xmp(p: &Path) -> Vec<u8> {
    let Ok(d) = fs::read(p) else { return Vec::new() };
    if d.starts_with(&[0xff, 0xd8]) {
        const MARCA: &[u8] = b"http://ns.adobe.com/xap/1.0/\0";
        let mut o = 2;
        while o + 4 <= d.len() && d[o] == 0xff && d[o + 1] != 0xda {
            let fin = o + 2 + u16::from_be_bytes([d[o + 2], d[o + 3]]) as usize;
            if let Some(x) = d.get(o + 4..fin).filter(|_| d[o + 1] == 0xe1).and_then(|s| s.strip_prefix(MARCA)) {
                return x.to_vec();
            }
            o = fin;
        }
        return Vec::new();
    }
    tiff::decoder::Decoder::new(std::io::Cursor::new(d)).ok().and_then(|mut t| t.get_tag_u8_vec(tiff::tags::Tag::Unknown(700)).ok()).unwrap_or_default()
}

// ---- Conexión: la entrada de «Editar en» y el complemento ----
const PLANTILLA: &str = include_str!("../../lightroom/Aurora Aleli.lrtemplate");
const COMPLEMENTO: &[(&str, &str)] = &[
    ("Info.lua", include_str!("../../lightroom/Info.lua")),
    ("Comun.lua", include_str!("../../lightroom/Comun.lua")),
    ("Revelar.lua", include_str!("../../lightroom/Revelar.lua")),
    ("Traer.lua", include_str!("../../lightroom/Traer.lua")),
];
/// Carpeta donde Lightroom Classic guarda sus ajustes en este PC.
pub fn carpeta() -> PathBuf {
    PathBuf::from(std::env::var_os("APPDATA").unwrap_or_default()).join("Adobe").join("Lightroom")
}
fn lua(p: &Path) -> String {
    format!("\"{}\"", p.to_string_lossy().replace('\\', "\\\\").replace('"', "\\\""))
}
fn plantilla(base: &Path) -> PathBuf {
    base.join("External Editor Presets").join("Aurora Aleli.lrtemplate")
}
fn complemento(base: &Path) -> PathBuf {
    base.join("Modules").join("AuroraAleli.lrplugin")
}
/// El mismo programa con otro nombre, sin ocupar más disco: así sabe que lo abre Lightroom.
fn enlazar(exe: &Path) -> std::io::Result<PathBuf> {
    let p = exe.with_file_name(format!("{PARA}.exe"));
    let igual = |a: &Path, b: &Path| matches!((fs::metadata(a), fs::metadata(b)), (Ok(a), Ok(b)) if a.len() == b.len() && a.modified().ok() == b.modified().ok());
    if !igual(exe, &p) {
        if p.exists() {
            fs::remove_file(&p)?;
        }
        fs::hard_link(exe, &p).or_else(|_| fs::copy(exe, &p).map(|_| ()))?;
    }
    Ok(p)
}
/// Tras actualizar el programa, el segundo nombre seguiría siendo la versión vieja.
pub fn al_dia(exe: &Path) {
    if !llamado_por_lightroom() && exe.with_file_name(format!("{PARA}.exe")).exists() {
        let _ = enlazar(exe);
    }
}
pub fn conectado(base: &Path, exe: &Path) -> bool {
    let suyo = lua(&exe.with_file_name(format!("{PARA}.exe")));
    fs::read_to_string(plantilla(base)).is_ok_and(|t| t.contains(&suyo)) && complemento(base).join("Info.lua").is_file()
}
pub fn conectar(base: &Path, exe: &Path) -> Result<(), String> {
    if !base.is_dir() {
        return Err("No encuentro Lightroom Classic en este PC. Instálalo y ábrelo una vez antes de conectarlo.".into());
    }
    let e = |e: std::io::Error| format!("No se pudo conectar con Lightroom: {e}");
    let suyo = enlazar(exe).map_err(e)?;
    let (p, c) = (plantilla(base), complemento(base));
    fs::create_dir_all(p.parent().unwrap()).map_err(e)?;
    fs::create_dir_all(&c).map_err(e)?;
    for (n, t) in COMPLEMENTO {
        fs::write(c.join(n), t.replace("@VERSION@", env!("CARGO_PKG_VERSION"))).map_err(e)?;
    }
    fs::write(c.join("Ruta.lua"), format!("return {}\n", lua(&suyo))).map_err(e)?;
    fs::write(p, PLANTILLA.replace("@PROGRAMA@", &lua(&suyo))).map_err(e)
}
/// Quita solo lo que puso este programa, no lo de otra copia de Aurora Aleli.
pub fn desconectar(base: &Path, exe: &Path) -> Result<(), String> {
    let suyo = exe.with_file_name(format!("{PARA}.exe"));
    let e = |e: std::io::Error| format!("No se pudo desconectar: {e}");
    let (p, c) = (plantilla(base), complemento(base));
    if fs::read_to_string(&p).is_ok_and(|t| t.contains(&lua(&suyo))) {
        fs::remove_file(&p).map_err(e)?;
    }
    if fs::read_to_string(c.join("Ruta.lua")).is_ok_and(|t| t.contains(&lua(&suyo))) {
        for n in COMPLEMENTO.iter().map(|x| x.0).chain(["Ruta.lua"]) {
            let _ = fs::remove_file(c.join(n));
        }
        let _ = fs::remove_dir(&c);
    }
    if !llamado_por_lightroom() {
        let _ = fs::remove_file(suyo);
    }
    Ok(())
}

#[cfg(test)]
mod pruebas {
    use super::*;

    fn dir(n: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("aurora-lr-{n}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }
    #[test]
    fn encargo_de_ida_y_vuelta() {
        let d = dir("encargo");
        let (a, b) = (d.join("Año 1.arw"), d.join("dos.arw"));
        fs::write(&a, b"uno").unwrap();
        fs::write(&b, b"dos").unwrap();
        let e = d.join("x.aurora-encargo");
        let s = d.join("Año 1-Aurora.tif");
        // La segunda quiere pisar un archivo que existe y la tercera no es un TIFF: no se aceptan.
        fs::write(&e, format!("foto\t{}\t{}\r\nfoto\t{}\t{}\nfoto\t{}\t{}\n", a.display(), s.display(), b.display(), a.display(), b.display(), d.join("z.exe").display())).unwrap();
        let l = entender(&[e.to_string_lossy().into_owned()], false);
        assert_eq!(l.len(), 1);
        assert_eq!(l[0].salida.as_ref(), Some(&s));
        let (lr, bib) = (Lightroom::default(), Biblioteca::nueva(d.join("Datos")));
        lr.recibir(l, &bib);
        let v = lr.recoger();
        assert!(v[0]["lightroom"] == true && v[0]["sobre"] == false && lr.recoger().is_empty());
        let id = v[0]["id"].as_str().unwrap();
        assert_eq!(lr.destino(id, false).unwrap().0, s);
        lr.poner_a_salvo(id, 0, &bib);
        assert!(lr.a_salvo(id));
        lr.terminar(id, true);
        assert_eq!(fs::read_to_string(d.join("x.hechas")).unwrap(), format!("hecha\t{}\t{}\nfin\n", a.display(), s.display()));
        fs::remove_dir_all(&d).unwrap();
    }
    #[test]
    fn editar_en_guarda_encima_y_abrir_no() {
        let d = dir("editar");
        let (t, r) = (d.join("foto-Editar.tif"), d.join("foto.arw"));
        fs::write(&t, b"x").unwrap();
        fs::write(&r, b"x").unwrap();
        let a: Vec<String> = [&t, &r].iter().map(|p| p.to_string_lossy().into_owned()).collect();
        assert!(entender(&a, false).iter().all(|p| p.salida.is_none()));
        let l = entender(&a, true);
        assert!(l[0].salida.as_ref() == Some(&t) && l[1].salida.is_none());
        fs::remove_dir_all(&d).unwrap();
    }
    #[test]
    fn conecta_y_desconecta_sin_tocar_lo_ajeno() {
        let d = dir("conectar");
        let (lr, app) = (d.join("Lightroom"), d.join("programa"));
        assert!(conectar(&lr, &app.join("a.exe")).is_err());
        fs::create_dir_all(lr.join("External Editor Presets")).unwrap();
        fs::create_dir_all(&app).unwrap();
        fs::write(lr.join("External Editor Presets/Otro.lrtemplate"), b"otro").unwrap();
        let exe = app.join("Aurora Aleli.exe");
        fs::write(&exe, b"programa").unwrap();
        conectar(&lr, &exe).unwrap();
        assert!(conectado(&lr, &exe));
        assert!(!fs::read_to_string(plantilla(&lr)).unwrap().contains('@'));
        // Lightroom ignora en silencio cualquier otro tipo o nombre de campo.
        let t = fs::read_to_string(plantilla(&lr)).unwrap();
        assert!(t.contains("type = \"ExternalEditor\",") && t.contains(&format!("externalEditorFullPath = {},", lua(&exe.with_file_name(format!("{PARA}.exe"))))));
        desconectar(&lr, &d.join("otra/Aurora Aleli.exe")).unwrap();
        assert!(conectado(&lr, &exe));
        desconectar(&lr, &exe).unwrap();
        assert!(!conectado(&lr, &exe) && !complemento(&lr).exists() && lr.join("External Editor Presets/Otro.lrtemplate").exists() && exe.exists());
        fs::remove_dir_all(&d).unwrap();
    }
}
