// Lectura de fotos: decide cómo se interpreta el color de cada archivo.
import { decodificar, deCamara, leerMedia } from './motor/curva.js';
import { buscarPerfil, cuerpoComprobado, perfilDeCamara } from './lentes.js';
import * as nativo from './nativo.js';

export const ES_RAW = /\.(cr2|cr3|crw|nef|nrw|arw|srf|sr2|raf|orf|rw2|dng|pef|srw|3fr|iiq|x3f|erf|mrw|kdc|dcr|mos|rwl)$/i;
export const ES_TIFF = /\.tiff?$/i;

/** ¿El JPG o PNG lleva un perfil de color más amplio que sRGB? */
export async function esAmplio(blob) {
  const b = new Uint8Array(await blob.slice(0, 1 << 19).arrayBuffer());
  const t = new TextDecoder('latin1').decode(b);
  const i = t.indexOf('ICC_PROFILE');
  if (i < 0) return false;
  const p = t.slice(i, i + 4096).replace(/\0/g, '');
  return /Display P3|Adobe RGB|ProPhoto|Rec\.? ?2020|BT\.? ?2020|DCI|ROMM|Wide/i.test(p);
}

/**
 * Exposición de partida de un RAW: la que lo deja tan claro como la vista previa que guardó la cámara.
 * Así la foto se abre como la viste al hacerla, sin perder el margen del RAW.
 */
export async function exposicionBase({ datos, vista }) {
  if (!vista) return 2.5;
  let img;
  try { img = await createImageBitmap(vista, { resizeWidth: 192, resizeHeight: 128, resizeQuality: 'medium' }); } catch { return 2.5; }
  const c = new OffscreenCanvas(192, 128).getContext('2d');
  c.drawImage(img, 0, 0);
  const jpg = c.getImageData(0, 0, 192, 128).data, a = [], b = [];
  for (let i = 0; i < jpg.length; i += 4) {
    a.push(deCamara(0.2126 * decodificar(jpg[i] / 255) + 0.7152 * decodificar(jpg[i + 1] / 255) + 0.0722 * decodificar(jpg[i + 2] / 255)));
  }
  const paso = Math.max(1, Math.floor(datos.length / 4 / 25000)) * 4;
  for (let i = 0; i + 2 < datos.length; i += paso) {
    b.push(0.2627 * leerMedia(datos[i]) + 0.6780 * leerMedia(datos[i + 1]) + 0.0593 * leerMedia(datos[i + 2]));
  }
  a.sort((x, y) => x - y); b.sort((x, y) => x - y);
  let suma = 0, n = 0;
  for (const q of [0.3, 0.4, 0.5, 0.6, 0.7]) {
    const x = a[Math.floor(q * a.length)], y = b[Math.floor(q * b.length)];
    if (x > 1e-4 && y > 1e-5) { suma += Math.log(x / y); n++; }
  }
  return n ? Math.min(16, Math.max(0.5, Math.exp(suma / n))) : 2.5;
}

/**
 * Lee una foto lista para `motor.cargar(img, color)`. Trae también sus datos de toma y el perfil de la
 * lente; `lente` dice si conviene activarlo (los JPG de cámara suelen venir ya corregidos).
 */
export async function leerFoto(motor, fuente, { completo = false } = {}) {
  const titulo = fuente.name ?? '', id = fuente.id;
  const meta = id && nativo.esPrograma ? (await nativo.metadatos([id]))[id] : {};
  let perfil = meta?.focal ? await buscarPerfil(meta).catch(() => null) : null;
  const con = (x) => ({ ...x, meta, perfil, lente: !!perfil && ES_RAW.test(titulo) });
  if (ES_RAW.test(titulo)) {
    const f = await nativo.abrirRaw(fuente, completo);
    // En un cuerpo sin comprobar se prefiere un perfil medido; la tabla de la cámara queda como aproximación.
    const modelo = meta?.modelo ?? f.camara?.replace(/^sony\s+/i, ''), seguro = cuerpoComprobado(modelo);
    if (f.correccion && !seguro && !perfil) perfil = await buscarPerfil({ ...f, marca: 'Sony', modelo }).catch(() => null);
    if (f.correccion && (seguro || !perfil)) { perfil = perfilDeCamara(f.correccion, f.w, f.h, meta?.objetivo ?? f.objetivo); if (!seguro) perfil.nombre += ' (aproximado)'; }
    return con({ img: f, color: { espacio: 'rec2020', curva: 'srgb', lineal: true, base: await exposicionBase(f) }, rapida: completo !== true });
  }
  if (ES_TIFF.test(titulo)) {
    const f = await nativo.abrirTiff(fuente);
    return con({ img: f, color: { espacio: 'rec2020', curva: f.curva } });
  }
  const blob = await nativo.leer(fuente), espacio = await esAmplio(blob) ? 'p3' : 'srgb';
  let img = await createImageBitmap(blob, { imageOrientation: 'from-image', premultiplyAlpha: 'none' }), reducida = false;
  const lado = Math.max(img.width, img.height);
  if (lado > motor.maximo) {
    const k = motor.maximo / lado, grande = img;
    img = await createImageBitmap(grande, { resizeWidth: Math.floor(grande.width * k), resizeHeight: Math.floor(grande.height * k), resizeQuality: 'high' });
    grande.close(); reducida = true;
  }
  return con({ img, color: { espacio }, reducida });
}
