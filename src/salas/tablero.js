// Tablero de inspiración: fotos, notas y paletas sobre un lienzo infinito.
import * as nativo from '../nativo.js';
import * as almacen from '../almacen.js';
import { el } from '../controles.js';
import { azar } from '../capa.js';
import { elegirFotos } from './biblioteca.js';
import { imagen, olvidarImagenes } from './mockups.js';

const FONDOS = ['#fff1e6', '#1b1b1b', '#eeebe4', '#c9c2b4', '#3c4a44', '#4b3a36'], NOTAS = ['#f4e9a8', '#f3cfc4', '#cfe0d2', '#cbd8e8', '#f7f5f0'];
/** Un tablero nuevo toma el fondo del tema: crema en el retro y gris en el oscuro. */
const delTema = () => (document.documentElement.dataset.tema === 'retro' ? '#fff1e6' : '#1b1b1b');
const nuevo = () => ({ id: Date.now().toString(36), nombre: 'Tablero nuevo', fondo: delTema(), piezas: [] });
/** Colores que resumen una imagen, por medias móviles (k-means) en una muestra pequeña. */
export function paleta(img, n = 5) {
  const c = new OffscreenCanvas(48, 48), g = c.getContext('2d'); g.drawImage(img, 0, 0, 48, 48); const d = g.getImageData(0, 0, 48, 48).data, p = []; for (let i = 0; i < d.length; i += 4) p.push([d[i], d[i + 1], d[i + 2]]);
  const luz = (q) => 0.3 * q[0] + 0.59 * q[1] + 0.11 * q[2]; p.sort((a, b) => luz(a) - luz(b)); let m = Array.from({ length: n }, (_, i) => p[Math.floor(((i + 0.5) / n) * p.length)]);
  for (let k = 0; k < 14; k++) { const s = m.map(() => [0, 0, 0, 0]); for (const q of p) { let b = 0, z = Infinity; m.forEach((c, i) => { const e = (c[0] - q[0]) ** 2 + (c[1] - q[1]) ** 2 + (c[2] - q[2]) ** 2; if (e < z) { z = e; b = i; } }); s[b][0] += q[0]; s[b][1] += q[1]; s[b][2] += q[2]; s[b][3]++; } m = s.map((v, i) => (v[3] ? v.slice(0, 3).map((x) => x / v[3]) : m[i])); }
  return m.sort((a, b) => luz(a) - luz(b)).map((q) => `#${q.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`);
}
/** Matiz y luz de un color, para ordenar. */
const matiz = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; if (d < 0.06) return 7 + M; return (M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4); };

export async function montar(raiz, barra, { avisar }) {
  const datos = await almacen.cargar('tableros', { actual: 0, lista: [nuevo()] }); if (!datos.lista.length) datos.lista.push(nuevo()); for (const t of datos.lista) if (!t.piezas.length && ['#1b1b1b', '#fff1e6'].includes(t.fondo)) t.fondo = delTema();
  let sel = new Set(), vista = { x: 0, y: 0, z: 1 }, historia = [], futuro = [], foto0 = ''; const T = () => datos.lista[datos.actual] ?? datos.lista[(datos.actual = 0)], nodos = new Map();
  const mesa = el('div', { className: 'tablero', tabIndex: 0 }), plano = el('div', { className: 'plano' }), vacio = el('div', { className: 'vacio' }, el('h2', { textContent: 'Reúne lo que te inspira' }), el('p', { textContent: 'Añade fotos, notas y paletas. Muévelas, cámbialas de tamaño y gíralas.' })); mesa.append(plano, vacio); mesa.setAttribute('aria-label', 'Tablero. Flechas para mover lo elegido, Supr para quitarlo'); mesa.setAttribute('role', 'application'); raiz.append(mesa);
  const cual = el('select', { className: 'campo', ariaLabel: 'Tablero', onchange: () => { if (cual.value === '+') { datos.lista.push(nuevo()); datos.actual = datos.lista.length - 1; } else datos.actual = +cual.value; cambia(); } }), nombre = el('input', { className: 'campo', ariaLabel: 'Nombre del tablero', maxLength: 60, oninput: () => { T().nombre = nombre.value; almacen.guardar('tableros'); lista(); } });
  const b = (t, f, x = {}) => el('button', { type: 'button', className: 'boton', textContent: t, onclick: f, ...x });
  const orden = el('select', { className: 'campo', ariaLabel: 'Ordenar', onchange: () => { ordenar(orden.value); orden.value = ''; } }, new Option('Ordenar…', ''), new Option('En filas', 'filas'), new Option('Suelto', 'suelto'), new Option('Por color', 'color')), fondos = el('div', { className: 'colores' }, ...FONDOS.map((k) => b('', () => { T().fondo = k; anota(); pinta(); }, { className: '', style: `background:${k};box-shadow:inset 0 0 0 1px #777`, title: 'Fondo', ariaLabel: `Fondo ${k}` })));
  const quitar = b('Quitar', () => borrar()), bPaleta = b('Paleta', () => sacarPaleta()), bTab = b('Eliminar tablero', eliminar);
  const mas = el('div', { className: 'desplegable izquierda', hidden: true }, el('label', { className: 'etiqueta' }, 'Nombre', nombre), el('div', { className: 'opciones' }, el('span', { textContent: 'Fondo' }), fondos), orden, bTab), bMas = b('Ajustes', () => { mas.hidden = !mas.hidden; bMas.setAttribute('aria-expanded', !mas.hidden); }); addEventListener('pointerdown', (e) => { if (!mas.hidden && !e.target.closest('.menu')) { mas.hidden = true; bMas.setAttribute('aria-expanded', false); } });
  barra.append(cual, el('div', { className: 'menu' }, bMas, mas), b('Fotos', () => anadeFotos().catch((e) => avisar(String(e?.message ?? e))), { disabled: !nativo.esPrograma }), b('Nota', nota), bPaleta, quitar, el('span', { className: 'hueco-flexible' }), b('Ver todo', () => encajar(), { className: 'boton ver-todo' }), b('Guardar imagen', exportar, { className: 'boton principal' }));

  const lista = () => { cual.replaceChildren(...datos.lista.map((t, i) => new Option(t.nombre || 'Sin nombre', i)), new Option('Tablero nuevo…', '+')); cual.value = datos.actual; };
  const cambia = () => { sel.clear(); historia = []; futuro = []; foto0 = JSON.stringify(T().piezas); almacen.guardar('tableros'); lista(); nombre.value = T().nombre; for (const n of nodos.values()) n.remove(); nodos.clear(); pinta(); encajar(); };
  function anota() { const f = JSON.stringify(T().piezas); if (f !== foto0) { historia.push(foto0); futuro = []; foto0 = f; } almacen.guardar('tableros'); }
  const salta = (de, a) => { if (!de.length) return; a.push(foto0); foto0 = de.pop(); T().piezas = JSON.parse(foto0); sel.clear(); almacen.guardar('tableros'); pinta(); };
  let porEliminar = 0; function eliminar() { if (Date.now() - porEliminar > 4000) { porEliminar = Date.now(); bTab.textContent = '¿Seguro? Pulsa otra vez'; setTimeout(() => { bTab.textContent = 'Eliminar tablero'; }, 4000); return; } porEliminar = 0; bTab.textContent = 'Eliminar tablero'; datos.lista.splice(datos.actual, 1); if (!datos.lista.length) datos.lista.push(nuevo()); datos.actual = 0; cambia(); }

  function pinta() {
    const t = T(); mesa.style.background = t.fondo; vacio.hidden = !!t.piezas.length; vacio.style.color = matizClaro(t.fondo) ? '#222' : '#ececf0'; plano.style.transform = `translate(${vista.x}px,${vista.y}px) scale(${vista.z})`; plano.style.setProperty('--z', 1 / vista.z); const vivos = new Set();
    t.piezas.forEach((p, i) => {
      vivos.add(p.id); let n = nodos.get(p.id); if (!n) { n = crea(p); nodos.set(p.id, n); plano.append(n); }
      n.style.cssText = `left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px;transform:rotate(${p.g || 0}deg);z-index:${i};${p.t === 'nota' ? `background:${p.color};font-size:${Math.max(12, Math.min(p.w, p.h * 1.4) * 0.085)}px` : ''}`; n.classList.toggle('elegida', sel.has(p.id));
      if (p.t === 'nota') { const a = n.querySelector('textarea'); if (document.activeElement !== a) a.value = p.texto; }
    });
    for (const [k, n] of nodos) if (!vivos.has(k)) { n.remove(); nodos.delete(k); } quitar.disabled = !sel.size; bPaleta.disabled = !t.piezas.some((p) => p.t === 'foto');
  }
  const matizClaro = (h) => parseInt(h.slice(3, 5), 16) > 130;
  let version = Date.now();
  /** Si la foto cambió de recorte o de marco, la pieza toma su nueva proporción en vez de estirarla. */
  function ajusta(id, r) { const p = p2(id); if (!p || Math.abs((p.w / p.h) / r - 1) < 0.02) return false; const s = p.w * p.h; p.w = Math.sqrt(s * r); p.h = p.w / r; foto0 = JSON.stringify(T().piezas); almacen.guardar('tableros'); return true; }
  function crea(p) {
    const n = el('div', { className: `pieza ${p.t}` }); n.dataset.id = p.id;
    if (p.t === 'foto') { const i = el('img', { draggable: false, alt: '', src: nativo.urlFoto(p.foto, { lado: 1600, v: version }) }); i.onerror = () => n.classList.add('falta'); i.onload = () => { n.classList.remove('falta'); if (ajusta(p.id, i.naturalWidth / i.naturalHeight)) pinta(); }; n.append(i); }
    if (p.t === 'nota') { const a = el('textarea', { maxLength: 1000, spellcheck: false, ariaLabel: 'Nota', readOnly: true, oninput: () => { p2(p.id).texto = a.value; }, onblur: () => { a.readOnly = true; anota(); } }); a.addEventListener('keydown', (e) => { if (a.readOnly) return; e.stopPropagation(); if (e.key === 'Escape') { a.blur(); mesa.focus(); } }); n.append(a); }
    if (p.t === 'paleta') n.append(...p.colores.map((c) => el('button', { type: 'button', style: `background:${c};color:${matizClaro(c) ? '#111' : '#fff'}`, textContent: c, title: 'Copiar', onclick: () => navigator.clipboard?.writeText(c).then(() => avisar(`${c} copiado.`), () => {}) })));
    n.append(el('i', { className: 'asa tam', title: 'Cambiar tamaño' }), el('i', { className: 'asa giro', title: 'Girar' })); return n;
  }
  const p2 = (id) => T().piezas.find((p) => p.id === id); let serie = 0; const clave = () => `${Date.now().toString(36)}${(serie++).toString(36)}`, centro = () => [(mesa.clientWidth / 2 - vista.x) / vista.z, (mesa.clientHeight / 2 - vista.y) / vista.z];
  const suma = (ps) => { T().piezas.push(...ps); sel = new Set(ps.map((p) => p.id)); anota(); pinta(); };
  async function anadeFotos() { const l = await elegirFotos({ titulo: 'Fotos para el tablero', referencias: true }); if (!l.length) return; const primera = !T().piezas.length, [cx, cy] = centro(), ps = []; for (const x of l) { const im = await imagen(x.id).catch(() => null), r = im ? im.width / im.height : 1.5, w = 320 * Math.sqrt(r), i = ps.length; ps.push({ id: clave(), t: 'foto', foto: x.id, x: cx - w / 2 + (i % 5) * 60, y: cy - 150 + Math.floor(i / 5) * 60 + (i % 5) * 30, w, h: w / r, g: 0, c: im ? paleta(im, 3)[1] : '#888888' }); } suma(ps); if (primera) ordenar('filas'); }
  function nota() { const [x, y] = centro(), p = { id: clave(), t: 'nota', texto: '', color: NOTAS[T().piezas.filter((q) => q.t === 'nota').length % NOTAS.length], x: x - 110, y: y - 80, w: 220, h: 160, g: 0 }; suma([p]); escribir(p.id); }
  const escribir = (id) => { const a = nodos.get(id).querySelector('textarea'); a.readOnly = false; a.focus(); };
  async function sacarPaleta() { const fs = T().piezas.filter((p) => p.t === 'foto'), e = fs.filter((p) => sel.has(p.id)), l = e.length ? e : fs, c = new OffscreenCanvas(48 * l.length, 48), g = c.getContext('2d'); for (let i = 0; i < l.length; i++) { const im = await imagen(l[i].foto).catch(() => null); if (im) g.drawImage(im, i * 48, 0, 48, 48); } const ult = l.at(-1); suma([{ id: clave(), t: 'paleta', colores: paleta(c), x: ult.x, y: ult.y + ult.h + 24, w: 420, h: 84, g: 0 }]); }
  function borrar() { if (!sel.size) return; T().piezas = T().piezas.filter((p) => !sel.has(p.id)); sel.clear(); anota(); pinta(); }

  function ordenar(como) {
    const t = T(), franjas = t.piezas.filter((p) => p.t === 'paleta'), ps = t.piezas.filter((p) => p.t !== 'paleta'); if (!como || !ps.length) return; if (como === 'color') { const o = (p) => (p.t === 'foto' ? matiz(p.c) : p.t === 'nota' ? 20 : 30); ps.sort((a, b) => o(a) - o(b)); }
    const area = ps.reduce((s, p) => s + p.w * p.h, 0), W = Math.max(600, Math.sqrt(area * 1.9)), H = Math.sqrt(area / ps.length) * 0.95, r = azar(ps.length + historia.length); let fila = [], y = 0;
    const cierra = (ult) => { const s = fila.reduce((q, p) => q + p.w / p.h, 0), h = ult ? Math.min(H * 1.1, (W - 16 * (fila.length - 1)) / s) : (W - 16 * (fila.length - 1)) / s; let x = 0; for (const p of fila) { p.w = (p.w / p.h) * h; p.h = h; p.x = x; p.y = y; p.g = 0; x += p.w + 16; } y += h + 16; fila = []; };
    for (const p of ps) { fila.push(p); if (fila.reduce((q, z) => q + z.w / z.h, 0) * H + 16 * (fila.length - 1) >= W) cierra(false); } if (fila.length) cierra(true); for (const p of franjas) { p.x = 0; p.y = y; p.w = W; p.h = H * 0.3; p.g = 0; y += p.h + 16; }
    if (como === 'suelto') for (const p of ps) { p.g = (r() - 0.5) * 11; p.x += (r() - 0.5) * 70; p.y += (r() - 0.5) * 60; const k = 0.92 + r() * 0.3; p.w *= k; p.h *= k; } if (como === 'color') t.piezas = [...ps, ...franjas]; anota(); pinta(); encajar();
  }
  const limites = () => { let a = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of T().piezas) { const q = ((p.g || 0) * Math.PI) / 180, w = Math.abs(p.w * Math.cos(q)) + Math.abs(p.h * Math.sin(q)), h = Math.abs(p.w * Math.sin(q)) + Math.abs(p.h * Math.cos(q)), x = p.x + p.w / 2, y = p.y + p.h / 2; a = [Math.min(a[0], x - w / 2), Math.min(a[1], y - h / 2), Math.max(a[2], x + w / 2), Math.max(a[3], y + h / 2)]; } return a; };
  function encajar() { if (!mesa.clientWidth) return; if (!T().piezas.length) vista = { x: mesa.clientWidth / 2, y: mesa.clientHeight / 2, z: 1 }; else { const [a, b2, c, d] = limites(), z = Math.min(1.5, (mesa.clientWidth - 80) / (c - a), (mesa.clientHeight - 80) / (d - b2)); vista = { z, x: mesa.clientWidth / 2 - ((a + c) / 2) * z, y: mesa.clientHeight / 2 - ((b2 + d) / 2) * z }; } pinta(); }

  let g = null;
  mesa.addEventListener('pointerdown', (e) => {
    const n = e.target.closest('.pieza'); if (e.target.tagName === 'TEXTAREA' && !e.target.readOnly) return; if (e.button === 1 || (e.button === 0 && !n)) { if (!n && !e.shiftKey) sel.clear(); g = { t: 'ver', x: e.clientX - vista.x, y: e.clientY - vista.y }; mesa.setPointerCapture(e.pointerId); if (document.activeElement?.tagName === 'TEXTAREA') document.activeElement.blur(); pinta(); return; } if (e.button) return;
    const id = n.dataset.id, p = p2(id); if (e.shiftKey || e.ctrlKey) { if (sel.has(id)) sel.delete(id); else sel.add(id); } else if (!sel.has(id)) sel = new Set([id]);
    const asa = e.target.classList.contains('tam') ? 'tam' : e.target.classList.contains('giro') ? 'giro' : 'mover'; if (asa === 'mover') { const ps = T().piezas; T().piezas = [...ps.filter((q) => !sel.has(q.id)), ...ps.filter((q) => sel.has(q.id))]; }
    g = { t: asa, p, x: e.clientX, y: e.clientY, w: p.w, h: p.h, ini: T().piezas.filter((q) => sel.has(q.id)).map((q) => [q, q.x, q.y]) }; if (e.target.tagName !== 'BUTTON') mesa.setPointerCapture(e.pointerId); pinta();
  });
  mesa.addEventListener('pointermove', (e) => {
    if (!g || !e.buttons) return; const dx = (e.clientX - g.x) / vista.z, dy = (e.clientY - g.y) / vista.z;
    if (g.t === 'ver') { vista.x = e.clientX - g.x; vista.y = e.clientY - g.y; }
    if (g.t === 'mover') for (const [q, x, y] of g.ini) { q.x = x + dx; q.y = y + dy; }
    if (g.t === 'tam') { const a = (-(g.p.g || 0) * Math.PI) / 180, u = dx * Math.cos(a) - dy * Math.sin(a), v = dx * Math.sin(a) + dy * Math.cos(a); if (g.p.t === 'nota') { g.p.w = Math.max(90, g.w + u); g.p.h = Math.max(60, g.h + v); } else { const k = Math.max(50 / g.w, 1 + (u / g.w + v / g.h) / 2); g.p.w = g.w * k; g.p.h = g.h * k; } }
    if (g.t === 'giro') { const r = mesa.getBoundingClientRect(), cx = (g.p.x + g.p.w / 2) * vista.z + vista.x + r.left, cy = (g.p.y + g.p.h / 2) * vista.z + vista.y + r.top; let a = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI + 90; if (e.shiftKey) a = Math.round(a / 15) * 15; else if (Math.abs(a - Math.round(a / 90) * 90) < 2) a = Math.round(a / 90) * 90; g.p.g = +a.toFixed(1); }
    pinta();
  });
  const suelta = () => { if (g && g.t !== 'ver') anota(); g = null; }; mesa.addEventListener('pointerup', suelta); mesa.addEventListener('lostpointercapture', suelta);
  mesa.addEventListener('dblclick', (e) => { const n = e.target.closest('.nota'); if (n) escribir(n.dataset.id); });
  mesa.addEventListener('wheel', (e) => { e.preventDefault(); const r = mesa.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, z = Math.min(4, Math.max(0.08, vista.z * 2 ** (-e.deltaY / 500))); vista.x = x - ((x - vista.x) * z) / vista.z; vista.y = y - ((y - vista.y) * z) / vista.z; vista.z = z; pinta(); }, { passive: false });

  async function exportar() {
    const t = T(); if (!t.piezas.length) return avisar('El tablero está vacío.');
    try {
      const ok = await nativo.guardarComo(`${t.nombre || 'Tablero'}.png`, async () => {
        const [a, b2, c2, d] = limites(), m = 60, k = Math.min(3, 6000 / Math.max(c2 - a + 2 * m, d - b2 + 2 * m)), l = new OffscreenCanvas((c2 - a + 2 * m) * k, (d - b2 + 2 * m) * k), c = l.getContext('2d'); c.fillStyle = t.fondo; c.fillRect(0, 0, l.width, l.height); c.imageSmoothingQuality = 'high'; c.scale(k, k); c.translate(m - a, m - b2);
        for (const p of t.piezas) {
          c.save(); c.translate(p.x + p.w / 2, p.y + p.h / 2); c.rotate(((p.g || 0) * Math.PI) / 180); c.translate(-p.w / 2, -p.h / 2); c.save(); c.shadowColor = 'rgba(0,0,0,.3)'; c.shadowBlur = 14 * k; c.shadowOffsetY = 4 * k; c.fillStyle = p.color ?? '#888'; c.fillRect(0, 0, p.w, p.h); c.restore();
          if (p.t === 'foto') { const im = await imagen(p.foto, version).catch(() => null); if (im) c.drawImage(im, 0, 0, p.w, p.h); }
          if (p.t === 'paleta') p.colores.forEach((q, i) => { const w = p.w / p.colores.length; c.fillStyle = q; c.fillRect(i * w, 0, w + 0.5, p.h); c.fillStyle = matizClaro(q) ? '#111' : '#fff'; c.font = '12px Bahnschrift'; c.fillText(q, i * w + 8, p.h - 10); });
          if (p.t === 'nota') { const s = Math.max(12, Math.min(p.w, p.h * 1.4) * 0.085), q = s * 0.9; c.font = `${s}px "Segoe UI"`; c.fillStyle = '#222'; c.textBaseline = 'top'; let y = q; for (const par of p.texto.split('\n')) { let li = ''; const pon = () => { if (y + s < p.h) c.fillText(li, q, y); y += s * 1.4; }; for (const w of par.split(' ')) { const z = li ? `${li} ${w}` : w; if (li && c.measureText(z).width > p.w - 2 * q) { pon(); li = w; } else li = z; } pon(); } }
          c.restore();
        } return l.convertToBlob({ type: 'image/png' });
      }); if (ok) avisar('Tablero guardado.');
    } catch (e) { console.error(e); avisar(String(e?.message ?? e)); }
  }
  let antes = 0; new ResizeObserver(() => { if (!antes && mesa.clientWidth) encajar(); antes = mesa.clientWidth; }).observe(mesa); cambia();
  return { medicion: { T, suma, ordenar, clave, sacarPaleta, paleta, pinta, sel: () => sel }, mostrar(si) { if (!si) return olvidarImagenes(); version = Date.now(); for (const [id, n] of nodos) { const p = p2(id), i = n.querySelector('img'); if (p && i) i.src = nativo.urlFoto(p.foto, { lado: 1600, v: version }); } pinta(); }, tecla(e) {
    const k = e.key.toLowerCase(); if (e.ctrlKey) { if (k === 'z') { e.preventDefault(); if (e.shiftKey) salta(futuro, historia); else salta(historia, futuro); } if (k === 'y') { e.preventDefault(); salta(futuro, historia); } if (k === 'a') { e.preventDefault(); sel = new Set(T().piezas.map((p) => p.id)); pinta(); } if (k === 'd' && sel.size) { e.preventDefault(); suma(T().piezas.filter((p) => sel.has(p.id)).map((p) => ({ ...structuredClone(p), id: clave(), x: p.x + 24, y: p.y + 24 }))); } return; }
    if (k === 'delete' || k === 'backspace') borrar(); if (k === '0') encajar(); if (k === 'escape') { sel.clear(); pinta(); } const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k]; if (d && sel.size) { e.preventDefault(); const q = e.shiftKey ? 20 : 4; for (const p of T().piezas) if (sel.has(p.id)) { p.x += d[0] * q; p.y += d[1] * q; } anota(); pinta(); }
  } };
}
