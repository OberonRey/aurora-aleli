// Ver fotos en grande, de una a cuatro a la vez, con el mismo zoom y la misma zona. Para elegir entre tomas parecidas.
import * as nativo from './nativo.js';
import { el } from './controles.js';
import { crearMarcador, marcar, puntuar, teclaMarca } from './marcas.js';
import { centrar, vecina } from './recorrer.js';
import { aLienzo } from './motor/exportar.js';
import { cerrarTaller, conFoto } from './taller.js';
import * as almacen from './almacen.js';

const LADO = 5000, GUARDADAS = 5;

/** `fotos`: las de la biblioteca en su orden. `ids`: las que se abren. Al cerrar devuelve la última que se miraba. */
export async function comparar(fotos, ids, { avisar }) {
  const orden = fotos.map((x) => x.id), de = new Map(fotos.map((x) => [x.id, x])), prefs = await almacen.cargar('preferencias', {});
  const grandes = new Map(), esperando = new Set(); let z = 1, centro = [0.5, 0.5], activo = 0, cerrado = false, reloj = 0;
  const d = el('dialog', { className: 'comparar' }), reja = el('div', { className: 'huecos' }), cuenta = el('span', { className: 'nota' }), lupa = el('output');
  const b = (t, f, x = {}) => el('button', { type: 'button', className: 'boton', textContent: t, onclick: f, ...x });
  const avanza = el('input', { type: 'checkbox', checked: prefs.avanzar ?? true, onchange: () => { prefs.avanzar = avanza.checked; almacen.guardar('preferencias'); } });
  const bEntera = b('Ajustar', () => zoom(1), { title: 'Ver enteras (Z)' }), bCien = b('100 %', () => alCien(), { title: 'Ver al 100 % (Z)' });
  d.append(el('header', {}, el('h2', { textContent: ids.length > 1 ? 'Comparar' : 'Revisar' }), cuenta, el('span', { className: 'hueco-flexible' }), el('label', { className: 'casilla', title: 'Pasa a la siguiente foto al elegir o rechazar' }, avanza, 'Avanzar al marcar'), el('div', { className: 'grupo lupa' }, lupa, bEntera, bCien), b('Cerrar', () => d.close(), { className: 'boton borde', title: 'Esc' })), reja,
    el('footer', {}, el('p', { className: 'nota', textContent: ids.length > 1 ? '← → cambia la foto marcada · Tab pasa a la otra · P elegir · X rechazar · U quitar marca · 0 a 5 estrellas · Z zoom · Mayús y arrastrar mueve solo una' : '← → otra foto · P elegir · X rechazar · U quitar marca · 0 a 5 estrellas · Z zoom' })));
  const huecos = ids.slice(0, 4).map((id, i) => {
    const c = el('canvas'), nombre = el('span', { className: 'nombre' }), marcador = crearMarcador({ alMarcar: (_, v) => { activar(i); if (v && avanza.checked) pasar(1); } }), caja = el('section', { className: 'hueco-foto' }, c, el('div', { className: 'pie' }, nombre, marcador.caja));
    const h = { id, c, caja, nombre, marcador, im: null, dx: 0, dy: 0, turno: 0 }; caja.addEventListener('pointerdown', () => activar(i)); reja.append(caja); raton(h); return h;
  });
  reja.dataset.n = huecos.length;

  const encaje = (h) => (h.im ? Math.min(h.c.width / h.im.width, h.c.height / h.im.height) : 1);
  /** Ancho real de la foto: la vista previa es más pequeña, pero el zoom se cuenta sobre la foto. */
  const real = (h) => { const m = de.get(h.id)?.meta; return Math.max(h.im?.width ?? 1, m?.ancho && m?.alto ? Math.round(Math.max(m.ancho, m.alto) * (h.im ? h.im.width / Math.max(h.im.width, h.im.height) : 1)) : 0); };
  function pinta() {
    for (const h of huecos) {
      const g = h.c.getContext('2d'), { width: W, height: H } = h.c; g.clearRect(0, 0, W, H); if (!h.im) continue;
      const k = encaje(h) * z, w = h.im.width * k, a = h.im.height * k, cx = centrar(centro[0] + h.dx, w, W), cy = centrar(centro[1] + h.dy, a, H);
      g.imageSmoothingEnabled = k < 2; g.imageSmoothingQuality = 'high'; g.drawImage(h.im, W / 2 - cx * w, H / 2 - cy * a, w, a);
    }
    const h = huecos[activo]; lupa.textContent = h.im ? `${Math.round((encaje(h) * z * h.im.width * 100) / real(h))} %` : ''; bEntera.setAttribute('aria-pressed', z === 1);
  }
  const mide = () => { for (const h of huecos) { const r = h.c.getBoundingClientRect(); h.c.width = Math.max(1, Math.round(r.width * devicePixelRatio)); h.c.height = Math.max(1, Math.round(r.height * devicePixelRatio)); } pinta(); };
  const tope = () => { const h = huecos[activo]; return Math.max(4, (4 * real(h)) / Math.max(1, (h.im?.width ?? 1) * encaje(h))); };
  function zoom(v) { z = Math.min(tope(), Math.max(1, v)); if (z === 1) { centro = [0.5, 0.5]; for (const h of huecos) h.dx = h.dy = 0; } pinta(); }
  function alCien(punto) { const h = huecos[activo]; if (!h.im) return; if (punto) centro = punto; zoom(real(h) / (h.im.width * encaje(h))); }
  function raton(h) {
    const { c } = h; let g = null; const punto = (e) => { const r = c.getBoundingClientRect(), k = encaje(h) * z, w = h.im.width * k, a = h.im.height * k; return [centrar(centro[0] + h.dx, w, c.width) + ((e.clientX - r.left) * devicePixelRatio - c.width / 2) / w, centrar(centro[1] + h.dy, a, c.height) + ((e.clientY - r.top) * devicePixelRatio - c.height / 2) / a]; };
    c.addEventListener('wheel', (e) => { e.preventDefault(); if (!h.im) return; const p = punto(e), v = Math.min(tope(), Math.max(1, z * 2 ** (-e.deltaY / 400))), s = z / v; centro = [p[0] + (centro[0] - p[0]) * s, p[1] + (centro[1] - p[1]) * s]; zoom(v); }, { passive: false });
    c.addEventListener('dblclick', (e) => { if (h.im) z > 1 ? zoom(1) : alCien(punto(e).map((v) => Math.min(1, Math.max(0, v)))); });
    c.addEventListener('pointerdown', (e) => { if (e.button || !h.im) return; c.setPointerCapture(e.pointerId); g = [e.clientX, e.clientY]; });
    c.addEventListener('pointermove', (e) => { if (!g || !c.hasPointerCapture(e.pointerId)) return; const k = encaje(h) * z, dx = ((g[0] - e.clientX) * devicePixelRatio) / (h.im.width * k), dy = ((g[1] - e.clientY) * devicePixelRatio) / (h.im.height * k); g = [e.clientX, e.clientY]; if (z === 1) return; if (e.shiftKey) { h.dx += dx; h.dy += dy; } else centro = [Math.min(1, Math.max(0, centro[0] + dx)), Math.min(1, Math.max(0, centro[1] + dy))]; pinta(); });
    c.addEventListener('lostpointercapture', () => { g = null; });
  }

  // Primero la vista previa; enseguida, la foto revelada a buen tamaño para poder juzgar el enfoque.
  async function carga(h) {
    const id = h.id, mio = ++h.turno, x = de.get(id); h.dx = h.dy = 0; h.nombre.textContent = x?.nombre ?? ''; h.marcador.poner(id); h.caja.classList.remove('falla'); h.im = grandes.get(id) ?? null; pinta();
    if (h.im) return; h.caja.classList.add('espera');
    try { const r = await fetch(nativo.urlFoto(id, { lado: 1600, v: Date.now() })); if (!r.ok) throw new Error(); const im = await createImageBitmap(await r.blob()); if (mio !== h.turno || h.im) return; h.im = im; pinta(); } catch { if (mio === h.turno && !h.im) h.caja.classList.add('falla'); }
  }
  const alVer = () => { clearTimeout(reloj); reloj = setTimeout(detalles, 180); };
  async function detalles() {
    for (const h of [huecos[activo], ...huecos]) {
      const id = h.id; if (cerrado) return; if (grandes.has(id) || esperando.has(id)) continue; esperando.add(id);
      try {
        const l = await conFoto(id, (m, a, { capa }) => (cerrado || !huecos.some((q) => q.id === id) ? null : aLienzo(m, a, { lado: LADO, capa })), { rapido: true });
        if (l && !cerrado) { grandes.set(id, l.transferToImageBitmap()); for (const k of grandes.keys()) { if (grandes.size <= GUARDADAS) break; if (!huecos.some((q) => q.id === k)) { grandes.get(k).close(); grandes.delete(k); } } for (const q of huecos) if (q.id === id) { q.im = grandes.get(id); q.caja.classList.remove('espera', 'falla'); } pinta(); }
      } catch (e) { console.error(e); for (const q of huecos) if (q.id === id) { q.caja.classList.remove('espera'); q.caja.classList.toggle('falla', !q.im); } } finally { esperando.delete(id); }
    }
  }
  function activar(i) { activo = (i + huecos.length) % huecos.length; huecos.forEach((h, k) => h.caja.classList.toggle('activo', k === activo && huecos.length > 1)); cuenta.textContent = `${orden.indexOf(huecos[activo].id) + 1} de ${orden.length}`; pinta(); }
  function pasar(s) { const h = huecos[activo], id = vecina(orden, h.id, huecos.map((q) => q.id), s); if (!id) return avisar(s > 0 ? 'Es la última foto.' : 'Es la primera foto.'); h.id = id; carga(h); activar(activo); alVer(); }
  d.addEventListener('keydown', (e) => {
    e.stopPropagation(); const k = e.key.toLowerCase(), id = huecos[activo].id; if (e.ctrlKey || e.altKey || e.metaKey) return; if (k === ' ' && e.target.tagName === 'BUTTON') return;
    const s = { arrowright: 1, arrowleft: -1 }[k]; if (s) { e.preventDefault(); return pasar(s); }
    if (k === 'tab' && huecos.length > 1) { e.preventDefault(); return activar(activo + (e.shiftKey ? -1 : 1)); }
    const m = teclaMarca(k); if (m !== null) { marcar([id], m); if (m && avanza.checked) pasar(1); return; }
    if (/^[0-5]$/.test(k)) return puntuar([id], +k); if (k === 'z' || k === ' ') { e.preventDefault(); z > 1 ? zoom(1) : alCien(); }
  });
  const ve = new ResizeObserver(mide); document.body.append(d); d.showModal(); ve.observe(reja); mide(); huecos.forEach(carga); activar(0); alVer();
  d.medicion = { huecos, zoom, alCien, pasar, activar, estado: () => ({ z, centro, activo, grandes: grandes.size }) }; window.__medir && (window.__medir.comparador = d.medicion);
  return new Promise((listo) => d.addEventListener('close', () => { cerrado = true; clearTimeout(reloj); ve.disconnect(); for (const im of grandes.values()) im.close(); grandes.clear(); d.remove(); cerrarTaller(); listo(huecos[activo].id); }));
}
