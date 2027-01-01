//! Corrección de la lente que la cámara guarda dentro del RAW. De momento, la de Sony.
use serde::Serialize;

/// Valores tal como los escribe la cámara, del centro a la esquina. La interfaz los convierte en un perfil.
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Correccion {
    pub distorsion: Vec<i16>,
    /// Primero el rojo y luego el azul.
    pub aberracion: Vec<i16>,
    pub vineteo: Vec<i16>,
    /// Con «Compensación de sombreado» activada, la cámara ya aclaró las esquinas del RAW en parte.
    pub vineteo_hecho: bool,
}

struct Tiff<'a> {
    b: &'a [u8],
    menor: bool,
}
impl Tiff<'_> {
    fn u16(&self, p: usize) -> Option<u16> {
        let x = self.b.get(p..p.checked_add(2)?)?.try_into().ok()?;
        Some(if self.menor { u16::from_le_bytes(x) } else { u16::from_be_bytes(x) })
    }
    fn u32(&self, p: usize) -> Option<usize> {
        let x = self.b.get(p..p.checked_add(4)?)?.try_into().ok()?;
        Some(if self.menor { u32::from_le_bytes(x) } else { u32::from_be_bytes(x) } as usize)
    }
    /// Lista de enteros con signo que empieza por su propia longitud.
    fn lista(&self, p: usize, n: usize) -> Option<Vec<i16>> {
        if self.u16(p)? as usize != n {
            return None;
        }
        (1..=n).map(|i| Some(self.u16(p + i * 2)? as i16)).collect()
    }
}

/// None si el archivo no trae corrección. Nunca lee fuera de `b`, aunque el archivo esté dañado.
pub fn leer(b: &[u8]) -> Option<Correccion> {
    let t = Tiff { b, menor: match b.get(..2)? { b"II" => true, b"MM" => false, _ => return None } };
    let (mut cola, mut vistos) = (vec![t.u32(4)?], Vec::new());
    let (mut d, mut a, mut v, mut apagado) = (None, None, None, false);
    while let Some(o) = cola.pop() {
        if o == 0 || vistos.contains(&o) || vistos.len() > 32 {
            continue;
        }
        vistos.push(o);
        let Some(n) = t.u16(o) else { continue };
        for i in 0..n as usize {
            let p = o + 2 + i * 12;
            let (Some(tag), Some(tipo), Some(cuantos), Some(valor)) = (t.u16(p), t.u16(p + 2), t.u32(p + 4), t.u32(p + 8)) else { break };
            match tag {
                0x014a | 0x8769 if cuantos == 1 => cola.push(valor),
                0x014a => cola.extend((0..cuantos.min(8)).filter_map(|k| t.u32(valor + k * 4))),
                0x7031 if tipo == 3 && cuantos == 1 => apagado = t.u16(p + 8) == Some(256),
                0x7032 if tipo == 8 && cuantos == 17 => v = t.lista(valor, 16),
                0x7035 if tipo == 8 && cuantos == 33 => a = t.lista(valor, 32),
                0x7037 if tipo == 8 && cuantos == 17 => d = t.lista(valor, 16),
                _ => {}
            }
        }
        cola.extend(t.u32(o + 2 + n as usize * 12));
    }
    let c = Correccion { distorsion: d?, aberracion: a.unwrap_or_else(|| vec![0; 32]), vineteo: v.unwrap_or_else(|| vec![0; 16]), vineteo_hecho: !apagado };
    // Una lente manual o sin contactos deja todo a cero: no hay nada que corregir.
    [&c.distorsion, &c.aberracion, &c.vineteo].iter().any(|l| l.iter().any(|x| *x != 0)).then_some(c)
}

#[cfg(test)]
mod pruebas {
    use super::*;
    fn archivo(distorsion: &[i16]) -> Vec<u8> {
        let mut b = b"II*\0\x08\0\0\0\x01\0".to_vec();
        for x in [0x7037u16, 8] { b.extend(x.to_le_bytes()); }
        for x in [17u32, 26] { b.extend(x.to_le_bytes()); }
        b.extend([0; 4]);
        b.extend(16u16.to_le_bytes());
        for x in distorsion { b.extend(x.to_le_bytes()); }
        b
    }
    #[test]
    fn lee_la_lista_y_rellena_lo_que_falta() {
        let d: Vec<i16> = (0..16).map(|i| -i * 80).collect();
        let c = leer(&archivo(&d)).unwrap();
        assert_eq!(c.distorsion, d);
        assert_eq!((c.aberracion.len(), c.vineteo.len(), c.vineteo_hecho), (32, 16, true));
    }
    #[test]
    fn sin_datos_o_con_el_archivo_roto_no_hay_correccion() {
        assert_eq!(leer(&archivo(&[0; 16])), None);
        let b = archivo(&[5; 16]);
        for n in 0..b.len() { assert_eq!(leer(&b[..n]), None); }
        assert_eq!(leer(b"II*\0\xff\xff\xff\xff"), None);
        assert_eq!(leer(b"no es un tiff"), None);
    }
}
