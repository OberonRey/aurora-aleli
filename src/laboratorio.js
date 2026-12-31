// Curvas, ruedas, mezcla de colores y medidores.
import { monotona, deRueda } from './motor/tono.js';
import { deslizador, el, opciones, signo } from './controles.js';

const dpr = () => window.devicePixelRatio || 1;
function hoja(c) { const w = (c.width = Math.round(c.clientWidth * dpr())), h = (c.height = Math.round(c.clientHeight * dpr())); return [c.getContext('2d'), w, h]; }

// ---- Curvas ----
const CANAL = { l: ['Luz', '#e9d8b0'], m: ['RGB', '#ececec'], r: ['Rojo', '#ff7d75'], g: ['Verde', '#79d387'], b: ['Azul', '#7ba4ff'] };
/** `tomar()` activa la herramienta para mover la curva desde la foto; `api` recibe lo que esa herramienta usa. */
export function editorCurvas(caja, { mover, soltar, tomar, api = {} }) {
  let canal = 'l', curvas = null, sel = -1, hist = null, deFoto = null;
  const lienzo = el('canvas', { className: 'curvas', tabIndex: 0 });
  lienzo.setAttribute('role', 'application'); lienzo.setAttribute('aria-label', 'Curva. Clic añade un punto, arrastrar lo mueve, doble clic o Supr lo quita');
  const fichas = opciones('', Object.entries(CANAL).map(([k, v]) => [k, v[0]]), (k) => { canal = k; sel = -1; fichas.poner(k); nota.textContent = k === 'l' ? 'Cambia la luz sin mover los colores.' : ''; pintar(); });
  const nota = el('p', { className: 'nota' }); caja.append(fichas.caja, lienzo); if (tomar) caja.append(tomar); caja.append(nota); fichas.poner(canal);
  const puntos = () => curvas?.[canal] ?? [[0, 0], [1, 1]];
  const fijar = (p) => {
    const recta = p.length === 2 && p[0][0] === 0 && p[0][1] === 0 && p[1][0] === 1 && p[1][1] === 1;
    const q = { ...curvas, [canal]: recta ? undefined : p }; if (recta) delete q[canal];
    curvas = Object.keys(q).length ? q : null; mover('curvas', curvas); pintar();
  };
  function pintar() {
    if (!lienzo.clientWidth) return;
    const [c, w, h] = hoja(lienzo), m = 7 * dpr(), X = (x) => m + x * (w - 2 * m), Y = (y) => h - m - y * (h - 2 * m);
    if (hist) { const q = hist[canal], t = [...q].sort((x, y) => y - x)[4] || 1; c.fillStyle = CANAL[canal][1]; c.globalAlpha = 0.16; c.beginPath(); c.moveTo(X(0), Y(0)); q.forEach((v, i) => c.lineTo(X(i / (q.length - 1)), Y(Math.min(1, v / t) * 0.8))); c.lineTo(X(1), Y(0)); c.fill(); c.globalAlpha = 1; }
    c.strokeStyle = '#333'; c.lineWidth = dpr();
    for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(X(i / 4), Y(0)); c.lineTo(X(i / 4), Y(1)); c.moveTo(X(0), Y(i / 4)); c.lineTo(X(1), Y(i / 4)); c.stroke(); }
    c.strokeStyle = '#4a4a4a'; c.beginPath(); c.moveTo(X(0), Y(0)); c.lineTo(X(1), Y(1)); c.stroke();
    for (const k of ['r', 'g', 'b', 'm', 'l'].filter((x) => x !== canal && curvas?.[x]).concat(canal)) {
      const f = monotona(curvas?.[k] ?? [[0, 0], [1, 1]]); c.globalAlpha = k === canal ? 1 : 0.35; c.strokeStyle = CANAL[k][1]; c.lineWidth = 1.6 * dpr(); c.beginPath();
      for (let i = 0; i <= 100; i++) c.lineTo(X(i / 100), Y(Math.min(1, Math.max(0, f(i / 100))))); c.stroke();
    }
    c.globalAlpha = 1;
    puntos().forEach((p, i) => { c.beginPath(); c.arc(X(p[0]), Y(p[1]), (i === sel ? 5 : 4) * dpr(), 0, 7); c.fillStyle = i === sel ? CANAL[canal][1] : '#1b1b1b'; c.fill(); c.stroke(); });
  }
  const donde = (e) => { const r = lienzo.getBoundingClientRect(); return [(e.clientX - r.left - 7) / (r.width - 14), 1 - (e.clientY - r.top - 7) / (r.height - 14)].map((v) => Math.min(1, Math.max(0, v))); };
  const cerca = ([x, y]) => puntos().findIndex((p) => Math.hypot((p[0] - x) * lienzo.clientWidth, (p[1] - y) * lienzo.clientHeight) < 13);
  lienzo.addEventListener('pointerdown', (e) => {
    if (e.button) return; const q = donde(e); sel = cerca(q); lienzo.setPointerCapture(e.pointerId);
    if (sel < 0 && puntos().length < 12) { const p = [...puntos(), q].sort((a, b) => a[0] - b[0]); sel = p.indexOf(q); fijar(p); } else pintar();
  });
  lienzo.addEventListener('pointermove', (e) => {
    if (!lienzo.hasPointerCapture(e.pointerId) || sel < 0) return;
    const p = puntos().map((x) => [...x]), [x, y] = donde(e);
    p[sel] = [Math.min((p[sel + 1]?.[0] ?? 1.01) - 0.01, Math.max((p[sel - 1]?.[0] ?? -0.01) + 0.01, x)), y]; fijar(p);
  });
  lienzo.addEventListener('lostpointercapture', soltar);
  const quitar = () => { const p = puntos(); if (sel > 0 && sel < p.length - 1) { fijar(p.filter((_, i) => i !== sel)); sel = -1; pintar(); soltar(); } };
  lienzo.addEventListener('dblclick', (e) => { sel = cerca(donde(e)); quitar(); });
  lienzo.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key], p = puntos().map((x) => [...x]);
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); quitar(); }
    if (e.key === ' ') { e.preventDefault(); sel = (sel + 1) % p.length; pintar(); }
    if (d && sel >= 0) { e.preventDefault(); p[sel][1] = Math.min(1, Math.max(0, p[sel][1] + d[1] / 100)); if (sel && sel < p.length - 1) p[sel][0] = Math.min(p[sel + 1][0] - 0.01, Math.max(p[sel - 1][0] + 0.01, p[sel][0] + d[0] / 100)); fijar(p); soltar(); }
  });
  // Desde la foto: el punto que tocas aparece en la curva y sube o baja con el ratón.
  Object.assign(api, {
    canal: () => canal, visible: () => lienzo.clientWidth > 0,
    histograma(im) { hist = { l: new Float32Array(64), m: new Float32Array(64), r: new Float32Array(64), g: new Float32Array(64), b: new Float32Array(64) }; const d = im.data; for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; hist.l[l >> 2]++; hist.m[d[i] >> 2]++; hist.m[d[i + 1] >> 2]++; hist.m[d[i + 2] >> 2]++; hist.r[d[i] >> 2]++; hist.g[d[i + 1] >> 2]++; hist.b[d[i + 2] >> 2]++; } pintar(); },
    toma([r, g, b]) {
      const x = Math.min(0.985, Math.max(0.015, { l: 0.2126 * r + 0.7152 * g + 0.0722 * b, m: 0.2126 * r + 0.7152 * g + 0.0722 * b, r, g, b }[canal])), p = puntos().map((q) => [...q]);
      sel = p.findIndex((q) => Math.abs(q[0] - x) < 0.05); if (sel < 0) { if (p.length >= 12) return false; const q = [+x.toFixed(4), +monotona(p)(x).toFixed(4)]; p.push(q); p.sort((u, v) => u[0] - v[0]); sel = p.indexOf(q); }
      deFoto = { p, y: p[sel][1] }; pintar(); return true;
    },
    sube(d) { if (!deFoto) return; const p = deFoto.p.map((q) => [...q]); p[sel][1] = Math.min(1, Math.max(0, deFoto.y + d)); fijar(p); },
    deja() { deFoto = null; },
  });
  new ResizeObserver(pintar).observe(lienzo);
  return (a) => { curvas = a.curvas; nota.textContent = canal === 'l' ? 'Cambia la luz sin mover los colores.' : ''; pintar(); };
}

// ---- Ruedas ----
export function editorRuedas(caja, { mover, soltar }) {
  let ruedas = null; const pintores = [], reja = el('div', { className: 'ruedas' }); caja.append(reja);
  const pon = (k, x) => { const q = { ...ruedas, [k]: x }; ruedas = Object.values(q).every((r) => r.every((n) => !n)) ? null : q; mover('ruedas', ruedas); };
  for (const [k, nombre] of [['g', 'General'], ['s', 'Sombras'], ['m', 'Medios'], ['a', 'Luces']]) {
    const lienzo = el('canvas', { className: 'rueda', tabIndex: 0, title: 'Arrastra para teñir. Doble clic para centrar' });
    lienzo.setAttribute('role', 'application'); lienzo.setAttribute('aria-label', `Tinte de ${nombre.toLowerCase()}. Flechas para mover`);
    const v = () => ruedas?.[k] ?? [0, 0, 0];
    const fijar = (x) => { pon(k, x); pintar(); };
    const brillo = deslizador({ id: `rueda-${k}`, nombre: 'Luz', min: -100, max: 100, texto: (x) => signo(x), inicial: 0 }, (x) => fijar([v()[0], v()[1], x / 100]), soltar);
    reja.append(el('div', { className: 'bloque-rueda' }, el('b', { textContent: nombre }), lienzo, brillo.caja));
    let fondo;
    const pintar = () => {
      if (!lienzo.clientWidth) return;
      const [c, w] = hoja(lienzo), R = w / 2, r = R - 3 * dpr();
      if (!fondo || fondo.width !== w) {
        const im = new ImageData(w, w);
        for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
          const a = (x - R) / r, b = (R - y) / r, d = Math.hypot(a, b); if (d > 1.03) continue;
          const t = deRueda([a, b]), i = (y * w + x) * 4; for (let q = 0; q < 3; q++) im.data[i + q] = 62 + t[q] * 118; im.data[i + 3] = 255 * Math.min(1, Math.max(0, (1.0 - d) * r / dpr() + 0.5));
        }
        fondo = new OffscreenCanvas(w, w); fondo.getContext('2d').putImageData(im, 0, 0);
      }
      c.drawImage(fondo, 0, 0); const [x, y] = v();
      c.strokeStyle = '#0005'; c.lineWidth = dpr(); c.beginPath(); c.moveTo(R - r, R); c.lineTo(R + r, R); c.moveTo(R, R - r); c.lineTo(R, R + r); c.stroke();
      c.strokeStyle = '#fff'; c.lineWidth = 2 * dpr(); c.beginPath(); c.arc(R + x * r, R - y * r, 5 * dpr(), 0, 7); c.stroke();
    };
    const mueve = (e) => { const q = lienzo.getBoundingClientRect(); let x = ((e.clientX - q.left) / q.width) * 2 - 1, y = 1 - ((e.clientY - q.top) / q.height) * 2; const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } if (d < 0.06) x = y = 0; fijar([+x.toFixed(3), +y.toFixed(3), v()[2]]); };
    lienzo.addEventListener('pointerdown', (e) => { lienzo.setPointerCapture(e.pointerId); mueve(e); });
    lienzo.addEventListener('pointermove', (e) => { if (lienzo.hasPointerCapture(e.pointerId)) mueve(e); });
    lienzo.addEventListener('lostpointercapture', soltar);
    lienzo.addEventListener('dblclick', () => { fijar([0, 0, v()[2]]); soltar(); });
    lienzo.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return; e.preventDefault(); fijar([v()[0] + d[0] / 50, v()[1] + d[1] / 50, v()[2]].map((n, i) => (i < 2 ? Math.min(0.7, Math.max(-0.7, n)) : n))); soltar(); });
    new ResizeObserver(pintar).observe(lienzo);
    pintores.push(() => { brillo.poner(Math.round(v()[2] * 100)); pintar(); });
  }
  const eq = deslizador({ id: 'rueda-b', nombre: 'Equilibrio', ayuda: 'A la izquierda manda el tinte de las sombras; a la derecha, el de las luces', min: -100, max: 100, texto: (x) => signo(x), inicial: 0 }, (x) => pon('b', [x / 100, 0, 0]), soltar); caja.append(eq.caja);
  return (a) => { ruedas = a.ruedas; pintores.forEach((p) => p()); eq.poner(Math.round((a.ruedas?.b?.[0] ?? 0) * 100)); };
}

// ---- Mezcla: ocho familias alrededor del círculo de color de OKLab ----
const FAMILIAS = [['Rosa', '#d8568f'], ['Naranja', '#d9743c'], ['Amarillo', '#c9a32a'], ['Verde', '#6da23a'], ['Turquesa', '#2fa58c'], ['Cian', '#3a9cc4'], ['Azul', '#5b7fd6'], ['Violeta', '#a067c8']];
export function editorMezcla(caja, { mover, soltar }) {
  let mezcla = null, i = 0;
  const v = () => mezcla?.[i] ?? [0, 0, 0];
  const fijar = (k, x) => { const q = Array.from({ length: 8 }, (_, j) => [...(mezcla?.[j] ?? [0, 0, 0])]); q[i][k] = x; mezcla = q.flat().some(Boolean) ? q : null; mover('mezcla', mezcla); marcar(); };
  const fila = el('div', { className: 'familias' }); fila.setAttribute('role', 'radiogroup'); fila.setAttribute('aria-label', 'Familia de color');
  const b = FAMILIAS.map(([n, k], j) => { const x = el('button', { type: 'button', title: n, style: `--c:${k}`, onclick: () => { i = j; poner(); } }); x.setAttribute('role', 'radio'); x.setAttribute('aria-label', n); fila.append(x); return x; });
  const titulo = el('b', { className: 'familia' });
  const ds = ['Tono', 'Saturación', 'Luz'].map((n, k) => deslizador({ id: `mezcla-${k}`, nombre: n, min: -100, max: 100, texto: (x) => signo(x), inicial: 0 }, (x) => fijar(k, x), soltar));
  caja.append(fila, titulo, ...ds.map((d) => d.caja));
  const marcar = () => b.forEach((x, j) => { x.setAttribute('aria-checked', j === i); x.classList.toggle('tocada', !!mezcla?.[j]?.some(Boolean)); });
  const poner = () => { titulo.textContent = FAMILIAS[i][0]; ds.forEach((d, k) => d.poner(v()[k])); marcar(); };
  return (a) => { mezcla = a.mezcla; poner(); };
}

// ---- Primarios ----
const PRIM = [['Rojo', '#d8574b', 'Hacia naranja o hacia magenta'], ['Verde', '#5aa552', 'Hacia cian o hacia amarillo'], ['Azul', '#5478d8', 'Hacia violeta o hacia cian']];
const PISTAS = ['linear-gradient(to right, #c2508f, #cf4b40, #d08a3a)', 'linear-gradient(to right, #b0a63a, #55a34c, #3aa39a)', 'linear-gradient(to right, #3a94b8, #4f72d2, #8a5cc4)'];
export function editorPrimarios(caja, { mover, soltar }) {
  let v = null; const pon = (i, x) => { const q = [...(v ?? [0, 0, 0, 0, 0, 0, 0])]; q[i] = x; v = q.some(Boolean) ? q : null; mover('primarios', v); };
  const una = (i, nombre, extra) => { const d = deslizador({ id: `prim-${i}`, nombre, min: -100, max: 100, texto: (x) => signo(x), inicial: 0, ...extra }, (x) => pon(i, x), soltar); caja.append(d.caja); return d; };
  const ds = []; PRIM.forEach(([n, c, ayuda], k) => { caja.append(el('b', { className: 'primario', textContent: n, style: `--c:${c}` })); ds.push(una(k * 2, 'Tono', { ayuda, pista: PISTAS[k] }), una(k * 2 + 1, 'Pureza')); });
  caja.append(el('b', { className: 'primario', textContent: 'Sombras', style: '--c:#555' })); ds.push(una(6, 'Tinte', { pista: 'linear-gradient(to right, #4d8a52, #555, #96588f)' }));
  return (a) => { v = a.primarios; ds.forEach((d, i) => d.poner(v?.[i] ?? 0)); };
}

// ---- Medidores ----
export const MEDIDORES = [['histograma', 'Histograma'], ['onda', 'Onda'], ['desfile', 'Desfile'], ['vector', 'Vector']];
export function medidor(lienzo, tipo, img) {
  const [c, w, h] = hoja(lienzo), { data, width: W, height: H } = img;
  if (tipo === 'onda' || tipo === 'desfile') {
    const n = tipo === 'desfile' ? 3 : 1, im = c.createImageData(w, h), a = new Float32Array(w * h * 3), ancho = Math.floor(w / n), k = (w * h) / (W * H) / n;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let q = 0; q < 3; q++) {
      const v = data[(y * W + x) * 4 + q], X = Math.floor(((x + 0.5) / W) * ancho) + (n === 3 ? q * ancho : 0), Y = Math.round((1 - v / 255) * (h - 1)); a[(Y * w + X) * 3 + q] += 1;
    }
    const t = 3.4 / Math.max(1, H / 40) / Math.sqrt(k + 0.2);
    for (let i = 0; i < w * h; i++) for (let q = 0; q < 3; q++) im.data[i * 4 + q] = 0, im.data[i * 4 + 3] = 255;
    const tinte = [[255, 70, 60], [70, 225, 95], [85, 130, 255]];
    for (let i = 0; i < w * h; i++) for (let q = 0; q < 3; q++) { const v = 1 - Math.exp(-a[i * 3 + q] * t); if (v > 0) for (let z = 0; z < 3; z++) im.data[i * 4 + z] = Math.min(255, im.data[i * 4 + z] + tinte[q][z] * v); }
    c.putImageData(im, 0, 0); c.fillStyle = '#ffffff22'; for (const y of [0.25, 0.5, 0.75]) c.fillRect(0, h * y, w, dpr());
    return true;
  }
  if (tipo === 'vector') {
    const R = h / 2 - 4 * dpr(), cx = w / 2, cy = h / 2; c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#3a3a3a'; c.lineWidth = dpr(); for (const r of [1, 0.5]) { c.beginPath(); c.arc(cx, cy, R * r, 0, 7); c.stroke(); }
    const cb = (r, g, b) => [(-0.1146 * r - 0.3854 * g + 0.5 * b) * 2, (0.5 * r - 0.4542 * g - 0.0458 * b) * 2];
    c.strokeStyle = '#6e6250'; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + R * Math.cos(2.146), cy - R * Math.sin(2.146)); c.stroke();     // línea de tono de piel
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.35; const s = Math.max(1, dpr());
    for (let i = 0; i < data.length; i += 4) { const [u, v] = cb(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255); c.fillStyle = `rgb(${data[i] >> 1 | 64} ${data[i + 1] >> 1 | 64} ${data[i + 2] >> 1 | 64})`; c.fillRect(cx + u * R, cy - v * R, s, s); }
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.font = `${9 * dpr()}px Bahnschrift`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const [n, r, g, b, k] of [['R', .75, 0, 0, '#ff7d75'], ['M', .75, 0, .75, '#e58ae0'], ['A', 0, 0, .75, '#7ba4ff'], ['C', 0, .75, .75, '#6fd3d8'], ['V', 0, .75, 0, '#79d387'], ['Am', .75, .75, 0, '#e2d36b']]) { const [u, v] = cb(r, g, b); c.strokeStyle = c.fillStyle = k; c.strokeRect(cx + u * R - 3 * dpr(), cy - v * R - 3 * dpr(), 6 * dpr(), 6 * dpr()); c.fillText(n, cx + u * R * 1.0 + Math.sign(u) * 11 * dpr(), cy - v * R); }
    return true;
  }
  return false;       // el histograma lo dibuja quien llama, junto a la curva de la película
}
