// Zonas de retrato y sujeto. Se guardan como cajas y trazos, no como imágenes: ocupan poco y se pueden deshacer.
import { vidrioConSujeto } from './motor/prisma.js';
import { AJUSTES, conDistancia } from './motor/motor.js';
import { pila } from './motor/capas.js';
import * as ia from './ia.js';
import { TIPOS_ZONA } from './motor/locales.js';
import { caja, cajaDe, cuadrosDe, enFondo, guiar, juntarCerca, mediana } from './mapas.js';

const LADO = 1024, FINO = 2048, ZONAS = ['piel', 'ojos', 'cejas', 'labios'];
const paso = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Luz y color de cada píxel, para separar piel, ojos y labios. */
function plano({ data, width: w, height: h }) {
  const n = w * h, y = new Float32Array(n), a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = data[i * 4] / 255, g = data[i * 4 + 1] / 255, z = data[i * 4 + 2] / 255, s = r + g + z + 0.06;
    y[i] = 0.299 * r + 0.587 * g + 0.114 * z; a[i] = (r - g) / s; b[i] = (g - z) / s;
  }
  return { w, h, y, a, b };
}
/** Máscaras de una cara (caja en píxeles, cara derecha). Devuelve cuatro Float32Array del tamaño de la imagen. */
export function segmentarCara(p, [cx, cy, cw, ch]) {
  const { w, h, y: Y, a: A, b: B } = p, sale = Object.fromEntries(ZONAS.map((z) => [z, new Float32Array(w * h)]));
  const cada = (x0, y0, x1, y1, f) => { for (let y = Math.max(0, Math.floor(cy + y0 * ch)); y < Math.min(h, cy + y1 * ch); y++) for (let x = Math.max(0, Math.floor(cx + x0 * cw)); x < Math.min(w, cx + x1 * cw); x++) f(y * w + x, (x - cx) / cw, (y - cy) / ch); };
  const my = [], ma = [], mb = [];
  cada(0.24, 0.48, 0.76, 0.68, (i) => { my.push(Y[i]); ma.push(A[i]); mb.push(B[i]); });
  const s = { y: mediana(my), a: mediana(ma), b: mediana(mb) };
  const da = Math.max(0.018, mediana(ma.map((v) => Math.abs(v - s.a))) * 3), db = Math.max(0.018, mediana(mb.map((v) => Math.abs(v - s.b))) * 3);
  const esPiel = (i) => { const u = (A[i] - s.a) / (da * 1.9), v = (B[i] - s.b) / (db * 2.4), l = Math.log2((Y[i] + 0.02) / (s.y + 0.02)); return Math.exp(-(u * u + v * v) * 0.5) * paso(-1.9, -1.0, l) * (1 - paso(0.75, 1.3, l)); };
  cada(-0.35, -0.42, 1.35, 1.55, (i, x, y) => {
    const e = Math.hypot((x - 0.5) / 0.66, (y - 0.46) / (y < 0.46 ? 0.56 : 0.80)), cuello = Math.hypot((x - 0.5) / 0.44, (y - 1.12) / 0.34);
    sale.piel[i] = paso(0.30, 0.72, esPiel(i)) * Math.max(1 - paso(0.80, 1.08, e), 1 - paso(0.75, 1.0, cuello));
  });
  // Ojos: en cada mitad, la zona más oscura y con más contraste a la altura esperada.
  for (const lado of [0.30, 0.70]) {
    let sx = 0, sy = 0, sw = 0;
    cada(lado - 0.14, 0.27, lado + 0.14, 0.50, (i, x, y) => {
      const o = Math.max(0, s.y * 0.62 - Y[i]) ** 1.5 * Math.exp(-(((y - 0.39) / 0.06) ** 2) - (((x - lado) / 0.10) ** 2)); sx += o * x; sy += o * y; sw += o;
    });
    const ex = sw ? sx / sw : lado, ey = Math.min(0.46, Math.max(0.32, sw ? sy / sw : 0.39));
    cada(lado - 0.2, 0.22, lado + 0.2, 0.58, (i, x, y) => {
      const e = Math.hypot((x - ex) / 0.105, (y - ey) / 0.052);
      sale.ojos[i] = Math.max(sale.ojos[i], (1 - paso(0.62, 1.05, e)) * (0.35 + 0.65 * (1 - esPiel(i))));
      const dentro = 1 - paso(0.75, 1.05, Math.hypot((x - ex) / 0.17, (y - (ey - 0.115)) / 0.060));
      sale.cejas[i] = Math.max(sale.cejas[i], dentro * paso(0.10, 0.45, -Math.log2((Y[i] + 0.02) / (s.y + 0.02))));
    });
  }
  // Labios: más rojos que la piel de esa misma cara. Se mira el color promediado para no copiar el ruido.
  const rA = Math.max(1, Math.round(cw * 0.018)), R = caja(A, w, h, rA);
  const rojo = []; let lx = 0, ly = 0, lw = 0;
  cada(0.28, 0.68, 0.72, 0.94, (i, x, y) => { const r = Math.max(0, R[i] - s.a) * Math.exp(-(((y - 0.80) / 0.075) ** 2) - (((x - 0.5) / 0.17) ** 2)); rojo.push(r); lx += r * x; ly += r * y; lw += r; });
  const q = [...rojo].sort((a, b) => b - a), techo = Math.max(0.02, q[Math.floor(q.length * 0.05)] ?? 0);
  const mx = lw ? lx / lw : 0.5, mY = lw ? ly / lw : 0.80;
  // Alto de la boca: con la sonrisa abierta hay dientes entre los dos labios, así que se salta ese hueco.
  const F = 48, suma = new Float32Array(F), veces = new Float32Array(F), fila = (y) => Math.floor(((y - 0.64) / 0.38) * F);
  cada(mx - 0.11, 0.64, mx + 0.11, 1.02, (i, x, y) => { const k = fila(y); if (k >= 0 && k < F) { suma[k] += Math.max(0, R[i] - s.a); veces[k]++; } });
  const roja = (k) => veces[k] > 0 && suma[k] / veces[k] > 0.34 * techo, centro = Math.min(F - 1, Math.max(0, fila(mY))), SALTO = Math.round(0.085 / 0.38 * F);
  const borde = (d) => { let fin = centro; for (let k = centro, hueco = 0; k >= 0 && k < F && hueco <= SALTO; k += d) if (roja(k)) { fin = k; hueco = 0; } else hueco++; return fin; };
  const y0 = 0.64 + borde(-1) / F * 0.38, y1 = 0.64 + (borde(1) + 1) / F * 0.38, medio = (y0 + y1) / 2, alto = Math.min(0.15, Math.max(0.075, (y1 - y0) / 2 + 0.03));
  cada(0.2, 0.62, 0.8, 1.04, (i, x, y) => { sale.labios[i] = (1 - paso(0.72, 1.08, Math.hypot((x - mx) / 0.235, (y - medio) / alto))) * paso(0.15, 0.52, (R[i] - s.a) / techo); });
  return sale;
}

/** Sujeto aproximado: parte de las caras (o del centro) y aprende los colores de figura y fondo. */
export function segmentarSujeto(img, caras) {
  const p = plano(img), { w, h, y: Y, a: A, b: B } = p, n = w * h, previa = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0.06;
    if (!caras.length) v = 0.08 + 0.80 * (1 - paso(0.45, 1.0, Math.hypot((x / w - 0.5) / 0.42, (y / h - 0.56) / 0.52)));
    for (const [cx, cy, cw, ch] of caras) {
      const u = (x / w - cx) / cw, t = (y / h - cy) / ch;
      const cabeza = 1 - paso(0.80, 1.15, Math.hypot((u - 0.5) / 0.72, (t - 0.38) / 0.90));
      const medio = 0.45 + Math.min(1.25, Math.max(0, t - 0.95) * 1.5), cuerpo = t > 0.9 ? 1 - paso(0.72, 1.12, Math.abs(u - 0.5) / medio) : 0;
      v = Math.max(v, 0.985 * cabeza, 0.965 * cuerpo);
    }
    previa[y * w + x] = v;
  }
  const N = 14, cubo = new Uint16Array(n);
  for (let i = 0; i < n; i++) cubo[i] = Math.min(N - 1, Math.floor(Y[i] * N)) * N * N + Math.min(N - 1, Math.max(0, Math.floor((A[i] + 0.35) * 1.6 * N))) * N + Math.min(N - 1, Math.max(0, Math.floor((B[i] + 0.35) * 1.6 * N)));
  let q = previa;
  for (let k = 0; k < 6; k++) {
    const f = new Float32Array(N ** 3).fill(1e-4), b = new Float32Array(N ** 3).fill(1e-4); let sf = 0, sb = 0;
    for (let i = 0; i < n; i++) { f[cubo[i]] += q[i]; b[cubo[i]] += 1 - q[i]; sf += q[i]; sb += 1 - q[i]; }
    const r = new Float32Array(n);
    for (let i = 0; i < n; i++) { const l = Math.min(5, Math.max(1 / 5, (f[cubo[i]] / sf) / (b[cubo[i]] / sb))), o = l * previa[i]; r[i] = o / (o + 1 - previa[i]); }
    q = guiar(r, Y, w, h, 5, 0.0015);
  }
  return q.map((v) => paso(0.30, 0.68, v));
}

/** Lo que necesitan de la IA las capas que se ven. */
const pideIa = (a) => { const l = pila(a); return { distancia: l.some((c) => conDistancia(c.a)), reluz: l.some((c) => c.a.reluz), sujeto: l.some((c) => c.zona !== 'todo' || vidrioConSujeto(c.a)) }; };
const lienzo = (w, h) => new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
function deAlfa(m, w, h) { const l = lienzo(w, h), d = new ImageData(w, h); for (let i = 0; i < w * h; i++) d.data[i * 4 + 3] = m[i] * 255 + 0.5; l.getContext('2d').putImageData(d, 0, 0); return l; }
/** Pinta sobre un lienzo en coordenadas del archivo algo dibujado con la foto girada `g` cuartos. */
function desgirar(c, W, H, img, g) {
  c.save(); c.translate(W / 2, H / 2); c.rotate((-g * Math.PI) / 2);
  const [w, h] = g % 2 ? [H, W] : [W, H]; c.drawImage(img, -w / 2, -h / 2, w, h); c.restore();
}

/** Cada clic sobre un objeto se guarda como su punto: la forma se vuelve a calcular al abrir la foto. */
const claveClic = (t) => t.o.join();

/** Mapas que hacen falta para ver estos ajustes. `nuevo(t)` dice si el clic `t` está sin resolver. */
function mapasDe(a, nuevo = () => true) {
  const p = pideIa(a), auto = (a.trazos ?? []).some((t) => t.z === 'sujeto' && t.auto), vivas = (a.zonas ?? []).filter((z) => !z.oculta).map((z) => z.tipo), cielo = vivas.includes('cielo');
  const fig = auto || vivas.includes('sujeto') || vivas.includes('fondo') || p.distancia || p.reluz || p.sujeto;
  return [(a.trazos ?? []).some((t) => t.o && nuevo(t)) && 'objeto', (p.distancia || p.reluz || cielo) && 'distancia', p.reluz && 'forma', fig && 'sujeto', cielo && 'cielo'].filter(Boolean);
}
/** Modelos de IA que usan estos ajustes. El cielo se busca sin modelo propio. */
export const necesita = (a) => mapasDe(a).filter((k) => k !== 'cielo');

export class Mascaras {
  constructor(motor) { this.motor = motor; this.olvidar(); }
  olvidar() { this.clave = {}; this.bases = {}; this.lienzos = {}; this.ia = {}; this.objetos = new Map(); this.mapa = this.figura = this.fina = this.cielo = null; this.pintadas = new Map(); for (const i of [0, 1]) if (this.motor.zonas?.pintado[i]) this.motor.ponerPintado(i); if (this.motor.mascaras?.distancia) this.motor.ponerDistancia(); if (this.motor.mascaras?.forma) this.motor.ponerForma(); }
  /** La foto sin película ni recorte, girada `g` cuartos de vuelta. */
  base(g = 0, lado = LADO) {
    const k = `${g}-${lado}`;
    return (this.bases[k] ??= this.motor.miniatura({ ...AJUSTES, pelicula: 'neutra', giro: g }, lado));
  }
  /** Qué mapas de IA hacen falta para ver estos ajustes. */
  async faltan(a) { const hay = await ia.estado(); return mapasDe(a, (t) => !this.objetos.has(claveClic(t))).filter((k) => (k === 'cielo' || hay[k]) && !(k in this.ia)); }
  /** Modelos que mejorarían lo que se ve y no están instalados. */
  async ausentes(a) { const hay = await ia.estado(); return necesita(a).filter((k) => !hay[k]); }
  /** Si el clic `t` no dio con ningún objeto. */
  fallido(t) { return this.objetos.get(claveClic(t)) === null; }
  /** Calcula los mapas que falten. Devuelve si ha cambiado algo. */
  preparar(...x) { const r = (this.cola ?? Promise.resolve()).then(() => this.#preparar(...x)); this.cola = r.catch(() => {}); return r; }
  async #preparar(a, avisar, alPaso) {
    const foto = this.motor.foto, f = await this.faltan(a); if (!f.length || !foto) return false;
    const b = this.base(0), img = new OffscreenCanvas(b.width, b.height); img.getContext('2d').putImageData(b, 0, 0); avisar?.(true);
    try {
      if (f.includes('objeto')) for (const t of a.trazos) {
        const k = t.o && claveClic(t); if (!k || this.objetos.has(k)) continue;
        const r = await ia.objeto(img, b, ...t.o).catch((e) => { console.error(e); return null; }); if (this.motor.foto !== foto && this.motor.foto?.w * foto.h !== this.motor.foto?.h * foto.w) return false;
        this.objetos.set(k, r && deAlfa((await enFondo({ w: b.width, h: b.height, rgba: b.data, objeto: r })).m, b.width, b.height)); alPaso?.();
      }
      for (const k of f) { if (k === 'objeto' || k === 'cielo') continue; if (!(await ia.estado())[k]) continue; let r = await ia[k](img).catch((e) => { console.error(e); return null; }), visto = null; if (r && k === 'sujeto' && this.motor.foto === foto) [r, visto] = await this.#deCerca(r, b); if (this.motor.foto !== foto && this.motor.foto?.w * foto.h !== this.motor.foto?.h * foto.w) return false; this.ia[k] = r; if (r && k === 'forma') { this.motor.ponerForma(r.w, r.h, r.d); alPaso?.(); } else if (r) { await this.#mapas(b); this.clave.sujeto = ''; alPaso?.(); if (k === 'sujeto') { await this.#contorno(r, visto); this.clave.sujeto = ''; alPaso?.(); } } }
      if (f.includes('cielo')) {
        const r = await enFondo({ w: b.width, h: b.height, rgba: b.data, cielo: true, arriba: a.giro % 4, distancia: this.ia.distancia }); if (this.motor.foto !== foto && this.motor.foto?.w * foto.h !== this.motor.foto?.h * foto.w) return false;
        this.ia.cielo = 1; this.cielo = r.m && deAlfa(r.m, b.width, b.height);
      }
    } finally { avisar?.(false); }
    this.clave.distancia = this.clave.sujeto = ''; return true;
  }
  /** Si el sujeto sale pequeño, lo mira otra vez ampliado: así se ven los huecos entre brazos y piernas. Devuelve también ese cuadro. */
  async #deCerca(r, b) {
    const c = cajaDe(r); if (!c) return [r, null];
    const g = this.motor.miniatura({ ...AJUSTES, pelicula: 'neutra' }, LADO * 2), t = new OffscreenCanvas(Math.round(c[2] * g.width), Math.round(c[3] * g.height));
    t.getContext('2d').putImageData(g, -Math.round(c[0] * g.width), -Math.round(c[1] * g.height));
    const q = await ia.sujeto(t).catch((e) => { console.error(e); return null; }); return q ? [juntarCerca(r, q, c, b.width, b.height), c[2] * c[3] < 0.3 ? { c, m: q } : null] : [r, null];
  }
  /** Mira de cerca el contorno, cuadro a cuadro: a un solo vistazo, el pelo queda borroso en una foto grande. */
  async #contorno(r, visto) {
    this.fina = null; const foto = this.motor.foto, l = visto ? [visto.c] : cuadrosDe(r), lado = Math.min(FINO, Math.max(foto.w, foto.h)); if (!l.length || lado <= LADO) return;
    const g = this.motor.miniatura({ ...AJUSTES, pelicula: 'neutra' }, Math.min(2432, Math.max(foto.w, foto.h))), img = new OffscreenCanvas(g.width, g.height); img.getContext('2d').putImageData(g, 0, 0);
    const cuadros = visto ? [visto] : [];
    for (const c of visto ? [] : l) {
      const t = new OffscreenCanvas(Math.round(c[2] * g.width), Math.round(c[3] * g.height)); t.getContext('2d').drawImage(img, -Math.round(c[0] * g.width), -Math.round(c[1] * g.height));
      const m = await ia.sujeto(t).catch((e) => { console.error(e); return null; }); if (this.motor.foto !== foto) return; if (m) cuadros.push({ c, m });
    }
    if (!cuadros.length) return;
    const k = lado / Math.max(foto.w, foto.h), w = Math.round(foto.w * k), h = Math.round(foto.h * k), p = new OffscreenCanvas(w, h).getContext('2d'); p.imageSmoothingQuality = 'high'; p.drawImage(img, 0, 0, w, h);
    const { m } = await enFondo({ w, h, rgba: p.getImageData(0, 0, w, h).data, sujeto: r, cuadros }); if (this.motor.foto === foto) this.fina = { w, h, l: deAlfa(m, w, h) };
  }
  /** La figura lista para pintar, con el contorno más fino que haya. */
  #dibujo() { const b = this.base(0); return this.fina?.l ?? (this.figura && (this.figura.l ??= deAlfa(this.figura, b.width, b.height))); }
  /** Ajusta los mapas a los bordes de la foto, en otro hilo para no parar la ventana. */
  async #mapas(b) {
    const m = await enFondo({ w: b.width, h: b.height, rgba: b.data, distancia: this.ia.distancia, sujeto: this.ia.sujeto });
    this.figura = m.m; this.mapa = m.d && { w: b.width, h: b.height, d: m.d, foco: m.foco }; this.clave.distancia = null;
  }
  /** Tamaño de las máscaras: el lado largo mide LADO. */
  medida() { const { foto } = this.motor, k = LADO / Math.max(foto.w, foto.h); return [Math.round(foto.w * k), Math.round(foto.h * k)]; }
  async detectar(g, buscar) {
    const img = this.base(g), gris = new Uint8Array(img.width * img.height);
    for (let i = 0; i < gris.length; i++) gris[i] = 0.299 * img.data[i * 4] + 0.587 * img.data[i * 4 + 1] + 0.114 * img.data[i * 4 + 2];
    // Windows ciñe la caja a cejas y boca; aquí se amplía hasta la frente y la barbilla.
    return (await buscar(gris, img.width, img.height)).map(([x, y, w, h]) => [...[x - 0.165 * w, y - 0.23 * h, w * 1.35, h * 1.34].map((v) => +v.toFixed(4)), g]);
  }
  #trazos(c, z, a, W, H) {
    const lado = Math.max(W, H);
    for (const t of a.trazos ?? []) {
      if (t.z !== z) continue;
      if (t.o) { const m = this.objetos.get(claveClic(t)); if (m) { c.save(); c.globalCompositeOperation = t.b ? 'destination-out' : 'source-over'; c.drawImage(m, 0, 0, W, H); c.restore(); } continue; }
      if (!t.p) continue;
      const r = t.r * lado; c.save();
      c.globalCompositeOperation = t.b ? 'destination-out' : 'source-over'; c.filter = `blur(${Math.max(0.4, r * 0.28)}px)`;
      c.lineCap = c.lineJoin = 'round'; c.lineWidth = r * 1.5; c.beginPath();
      for (let i = 0; i < t.p.length; i += 2) c.lineTo(t.p[i] * W, t.p[i + 1] * H);
      if (t.p.length === 2) c.lineTo(t.p[0] * W + 0.01, t.p[1] * H);
      c.stroke(); c.restore();
    }
  }
  /** Rehace solo la máscara que haya cambiado. Devuelve si alguna cambió. */
  actualizar(a) {
    const { foto } = this.motor; if (!foto) return false;
    const k = LADO / Math.max(foto.w, foto.h), W0 = Math.round(foto.w * k), H0 = Math.round(foto.h * k), W = W0, H = H0; let cambio = false;
    const de = (zs) => (a.trazos ?? []).filter((t) => zs.includes(t.z));
    if (this.mapa && this.clave.distancia !== this.mapa) { this.clave.distancia = this.mapa; cambio = true; this.motor.ponerDistancia(this.mapa.w, this.mapa.h, this.mapa.d, this.mapa.foco); }
    const kr = JSON.stringify([a.caras, de(ZONAS)]), A = pideIa(a), fig = !!this.figura && (A.distancia || A.reluz || A.sujeto);
    const ks = JSON.stringify([de(['sujeto', 'vidrio']), de(['sujeto']).some((t) => t.auto) && !this.figura && a.caras, fig, !!this.figura, de(['sujeto']).filter((t) => t.o && this.objetos.has(claveClic(t))).length]);
    if (kr !== this.clave.retrato) {
      this.clave.retrato = kr; cambio = true;
      if (!a.caras?.length && !de(ZONAS).length) { this.motor.ponerMascara('retrato'); for (const z of ZONAS) delete this.lienzos[z]; } else {
        const c = Object.fromEntries(ZONAS.map((z) => [z, (this.lienzos[z] = lienzo(W, H)).getContext('2d', { willReadFrequently: true })]));
        for (const [x, y, w, h, g] of a.caras ?? []) {
          const img = this.base(g), s = segmentarCara((img.plano ??= plano(img)), [x * img.width, y * img.height, w * img.width, h * img.height]);
          for (const z of ZONAS) { c[z].filter = `blur(${Math.max(0.5, w * img.width * 0.006)}px)`; desgirar(c[z], W, H, deAlfa(s[z], img.width, img.height), g); c[z].filter = 'none'; }
        }
        const rgba = new Uint8Array(W * H * 4);
        ZONAS.forEach((z, q) => { this.#trazos(c[z], z, a, W, H); const d = c[z].getImageData(0, 0, W, H).data; for (let i = 0; i < W * H; i++) rgba[i * 4 + q] = d[i * 4 + 3]; });
        this.motor.ponerMascara('retrato', W, H, rgba);
      }
    }
    if (ks !== this.clave.sujeto) {
      this.clave.sujeto = ks; cambio = true;
      if (!de(['sujeto', 'vidrio']).length && !fig) { this.motor.ponerMascara('sujeto'); delete this.lienzos.sujeto; delete this.lienzos.vidrio; } else {
        const conIA = !!this.figura && (de(['sujeto']).some((t) => t.auto) || (fig && !de(['sujeto']).length)), W = conIA && this.fina ? this.fina.w : W0, H = conIA && this.fina ? this.fina.h : H0;
        const l = (this.lienzos.sujeto = lienzo(W, H)), c = l.getContext('2d', { willReadFrequently: true }), auto = de(['sujeto']).find((t) => t.auto);
        const img0 = this.base(0);
        if ((auto || (fig && !de(['sujeto']).length)) && this.figura) c.drawImage(this.#dibujo(), 0, 0, W, H);
        else if (auto) { const img = this.base(auto.g, 384), m = segmentarSujeto(img, (a.caras ?? []).filter((q) => q[4] === auto.g)); c.imageSmoothingQuality = 'high'; desgirar(c, W, H, deAlfa(m, img.width, img.height), auto.g); }
        this.#trazos(c, 'sujeto', a, W, H);
        const b = lienzo(W / 4, H / 4), cb = b.getContext('2d'); cb.filter = `blur(${(Math.max(W, H) / 4) * 0.045}px)`; cb.drawImage(l, 0, 0, b.width, b.height);
        const f = lienzo(W, H), cf = f.getContext('2d'); cf.drawImage(b, 0, 0, W, H);
        const p = lienzo(W, H), cp = p.getContext('2d'); cp.filter = `blur(${Math.max(W, H) * 0.0075}px)`; cp.drawImage(l, 0, 0);
        const d = c.getImageData(0, 0, W, H).data, e = cf.getImageData(0, 0, W, H).data, z = cp.getImageData(0, 0, W, H).data, rgba = new Uint8Array(W * H * 4);
        for (let i = 0; i < W * H; i++) { rgba[i * 4] = d[i * 4 + 3]; rgba[i * 4 + 1] = e[i * 4 + 3]; rgba[i * 4 + 3] = z[i * 4 + 3]; }
        if (de(['vidrio']).length) { const v = (this.lienzos.vidrio = lienzo(W, H)).getContext('2d', { willReadFrequently: true }); this.#trazos(v, 'vidrio', a, W, H); const q = v.getImageData(0, 0, W, H).data; for (let i = 0; i < W * H; i++) rgba[i * 4 + 2] = q[i * 4 + 3]; } else delete this.lienzos.vidrio;
        this.motor.ponerMascara('sujeto', W, H, rgba);
      }
    }
    return this.#zonas(a, W, H) || cambio;
  }
  /** Lo pintado o detectado en cada zona. Las que son solo geometría, luz o color no ocupan nada hasta que se pintan. */
  #zonas(a, W, H) {
    const l = (a.zonas ?? []).slice(0, 8), hay = l.map((z) => {
      const t = (a.trazos ?? []).filter((q) => q.z === `z:${z.id}`), forma = TIPOS_ZONA[z.tipo]?.forma ?? 0; if (forma && !t.length) return null;
      const k = JSON.stringify([z.tipo, t, t.filter((q) => q.o && this.objetos.has(claveClic(q))).length, ['sujeto', 'fondo'].includes(z.tipo) && [!!this.figura, !this.figura && a.caras, a.giro], z.tipo === 'cielo' && !!this.cielo]), previa = this.pintadas.get(z.id);
      if (previa?.k === k) return previa;
      const c = lienzo(W, H).getContext('2d', { willReadFrequently: true }), figura = (d) => { const b = this.base(0); if (this.figura) d.drawImage(this.#dibujo(), 0, 0, W, H); else { const g = a.giro, i = this.base(g, 384); d.imageSmoothingQuality = 'high'; desgirar(d, W, H, deAlfa(segmentarSujeto(i, (a.caras ?? []).filter((q) => q[4] === g)), i.width, i.height), g); } };
      if (forma) { c.fillStyle = 'rgba(0,0,0,0.502)'; c.fillRect(0, 0, W, H); }
      else if (z.tipo === 'sujeto') figura(c); else if (z.tipo === 'fondo') { c.fillRect(0, 0, W, H); const s = lienzo(W, H); figura(s.getContext('2d')); c.globalCompositeOperation = 'destination-out'; c.drawImage(s, 0, 0); c.globalCompositeOperation = 'source-over'; } else if (z.tipo === 'cielo' && this.cielo) c.drawImage(this.cielo, 0, 0, W, H);
      this.#trazos(c, `z:${z.id}`, a, W, H);
      const d = c.getImageData(0, 0, W, H).data, m = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3];
      const r = { k, m, n: (this.nPintadas = (this.nPintadas ?? 0) + 1) }; this.pintadas.set(z.id, r); return r;
    });
    for (const id of this.pintadas.keys()) if (!l.some((z) => z.id === id)) this.pintadas.delete(id);
    let cambio = false;
    for (const i of [0, 1]) {
      const g = [0, 1, 2, 3].map((q) => hay[i * 4 + q] ?? null), formas = [0, 1, 2, 3].map((q) => TIPOS_ZONA[l[i * 4 + q]?.tipo]?.forma ?? 0), k = l.length > i * 4 ? JSON.stringify([g.map((q) => q?.n ?? 0), formas]) : ''; if (k === (this.clave[`z${i}`] ?? '')) continue;
      this.clave[`z${i}`] = k; cambio = true; if (!k) { this.motor.ponerPintado(i); continue; }
      const rgba = new Uint8Array(W * H * 4); g.forEach((q, c) => { const m = q?.m, v = formas[c] ? 128 : 0; if (m) for (let x = 0; x < m.length; x++) rgba[x * 4 + c] = m[x]; else if (v) for (let x = c; x < rgba.length; x += 4) rgba[x] = v; });
      this.motor.ponerPintado(i, W, H, rgba);
    }
    return cambio;
  }
  /** Mancha en (x, y) con radio r: elige al lado el trozo que mejor encaja. */
  parche(x, y, r) {
    const img = this.base(0), { w, h, y: Y } = (img.plano ??= plano(img)), lado = Math.max(w, h), R = Math.max(2, r * lado);
    const en = (u, v) => Y[Math.min(h - 1, Math.max(0, Math.round(v))) * w + Math.min(w - 1, Math.max(0, Math.round(u)))];
    let mejor = null, menos = Infinity;
    for (const d of [2.3, 3.2, 4.4]) for (let k = 0; k < 16; k++) {
      const t = (k * Math.PI) / 8, u = x * w + Math.cos(t) * R * d, v = y * h + Math.sin(t) * R * d;
      if (u < R || v < R || u > w - R || v > h - R) continue;
      let e = 0, s = 0, q = 0;
      for (let i = 0; i < 12; i++) { const c = Math.cos(i * 0.5236) * R * 1.2, z = Math.sin(i * 0.5236) * R * 1.2; e += Math.abs(en(u + c, v + z) - en(x * w + c, y * h + z)); const o = en(u + c * 0.5, v + z * 0.5); s += o; q += o * o; }
      const p = e / 12 + 2.5 * Math.sqrt(Math.max(0, q / 12 - (s / 12) ** 2)) + d * 0.004; if (p < menos) { menos = p; mejor = [u / w, v / h]; }
    }
    return mejor && [x, y, r, ...mejor].map((v) => +v.toFixed(5));
  }
}
