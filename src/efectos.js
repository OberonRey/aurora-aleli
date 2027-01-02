// Controles propios de los efectos: lentes, distancias, luces, cristal, niveles y ruido, y las asas que se mueven sobre la foto.
import { AJUSTES, EFECTO_DE, EFECTOS, LENTES, VIDRIOS, conDistancia } from './motor/motor.js';
import { ANCHO_REPITE, CENTRO_ARCO, MESA_CALEIDO, TALLA, dentroAnillo, esPrisma, largoArco, mesaDe, tallaCaleido } from './motor/prisma.js';
import { deslizador, el, opciones } from './controles.js';
import { analizarNiveles } from './igualar.js';
import { AMBIENTES, alOtroLado } from './luces.js';

const dpr = () => window.devicePixelRatio || 1, TAU = Math.PI * 2, rad = (g) => (g * Math.PI) / 180;
const hoja = (c) => { const w = (c.width = Math.max(1, Math.round(c.clientWidth * dpr()))), h = (c.height = Math.max(1, Math.round(c.clientHeight * dpr()))); return [c.getContext('2d'), w, h]; };
const enCaja = (c, e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** Arrastrar sobre un lienzo del panel. */
function arrastre(c, { baja, mueve, sube }) {
  c.addEventListener('pointerdown', (e) => { if (e.button) return; c.setPointerCapture(e.pointerId); baja?.(...enCaja(c, e), e); mueve(...enCaja(c, e), e); });
  c.addEventListener('pointermove', (e) => { if (c.hasPointerCapture(e.pointerId)) mueve(...enCaja(c, e), e); });
  c.addEventListener('lostpointercapture', () => sube?.());
}

// ---- Dibujos de cada lente ----
const PUNTOS = [[0.12, 0.25, 1], [0.27, 0.62, 0.7], [0.40, 0.20, 0.8], [0.60, 0.74, 0.7], [0.74, 0.28, 1], [0.88, 0.60, 0.9], [0.16, 0.86, 0.6], [0.55, 0.42, 0.5], [0.93, 0.14, 0.6]], TINTES = ['#f2c27b', '#e58f63', '#8fb7e6', '#f4e3bd', '#d98aa0'];
function corazon(c, x, y, r) { c.beginPath(); c.moveTo(x, y + r * 0.9); c.bezierCurveTo(x - r * 1.5, y - r * 0.2, x - r * 0.7, y - r * 1.2, x, y - r * 0.4); c.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.5, y - r * 0.2, x, y + r * 0.9); }
function pintarLente(c, w, h, id) {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#26292f'); g.addColorStop(1, '#3a3330'); c.fillStyle = g; c.fillRect(0, 0, w, h); const R = h * 0.15;
  if (!id) { c.strokeStyle = '#9a9a9a'; c.lineWidth = h * 0.035; c.beginPath(); c.arc(w / 2, h / 2, h * 0.2, 0, TAU); c.moveTo(w / 2 - h * 0.14, h / 2 + h * 0.14); c.lineTo(w / 2 + h * 0.14, h / 2 - h * 0.14); return c.stroke(); }
  if (id === 'ojo') { c.strokeStyle = '#c9c1b4'; c.lineWidth = h * 0.02; for (let i = -3; i <= 3; i++) { c.beginPath(); c.ellipse(w / 2, h / 2, Math.abs(i) * w * 0.125 + 0.5, h * 0.44, 0, i < 0 ? Math.PI / 2 : -Math.PI / 2, i < 0 ? -Math.PI / 2 : Math.PI / 2); c.stroke(); c.beginPath(); c.ellipse(w / 2, h / 2, w * 0.40, Math.abs(i) * h * 0.14 + 0.5, 0, i < 0 ? Math.PI : 0, i < 0 ? 0 : Math.PI); c.stroke(); } return; }
  if (id === 'maqueta') { for (const [y, a, s] of [[0.18, 0.35, 5], [0.5, 1, 0], [0.84, 0.35, 5]]) { c.save(); c.filter = s ? `blur(${(s * h) / 100}px)` : 'none'; c.globalAlpha = s ? 0.8 : 1; for (let i = 0; i < 7; i++) { c.fillStyle = TINTES[i % 5]; c.fillRect(w * (0.04 + i * 0.138), h * (y - 0.1 + (i % 3) * 0.02), w * 0.09, h * (0.17 + a * 0.02)); } c.restore(); } return; }
  c.save(); c.globalCompositeOperation = 'lighter';
  PUNTOS.forEach(([x, y, k], i) => {
    const X = x * w, Y = y * h, r = R * (0.65 + 0.5 * k), t = Math.atan2(Y - h / 2, X - w / 2), d = Math.hypot((X - w / 2) / w, (Y - h / 2) / h); c.fillStyle = c.strokeStyle = TINTES[i % 5]; c.globalAlpha = 0.62; c.save(); c.translate(X, Y);
    if (id === 'formas') { corazon(c, 0, 0, r * 0.95); c.fill(); }
    else if (id === 'anamorfica') { c.beginPath(); c.ellipse(0, 0, r * 0.55, r * 1.15, 0, 0, TAU); c.fill(); if (k === 1) { const q = c.createLinearGradient(-w * 0.5, 0, w * 0.5, 0); q.addColorStop(0, '#0000'); q.addColorStop(0.5, '#5aa2ff'); q.addColorStop(1, '#0000'); c.fillStyle = q; c.globalAlpha = 1; c.fillRect(-w * 0.5, -h * 0.018, w, h * 0.036); } }
    else if (id === 'remolino') { c.rotate(t); c.beginPath(); c.ellipse(0, 0, r * (1.1 - 1.3 * d), r * 1.1, 0, 0, TAU); c.fill(); }
    else if (id === 'petalos') { c.rotate(t); c.beginPath(); c.moveTo(r * 1.5, 0); c.quadraticCurveTo(-r * 0.1, r * 1.05, -r * 1.2, 0); c.quadraticCurveTo(-r * 0.1, -r * 1.05, r * 1.5, 0); c.fill(); }
    else if (id === 'clasica') { const q = c.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.1); q.addColorStop(0, TINTES[i % 5]); q.addColorStop(1, '#0000'); c.fillStyle = q; c.beginPath(); c.arc(0, 0, r * 2.1, 0, TAU); c.fill(); }
    else { c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); }
    c.restore();
  }); c.restore();
}

// ---- Dibujos de cada prisma ----
const IRIS = ['#ff4a3a', '#ff9a40', '#ffe05a', '#58d68a', '#3a9bff', '#7a5cff'];
function pintarPrisma(c, w, h, id) {
  if (!id) return pintarLente(c, w, h, '');
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2b3440'); g.addColorStop(1, '#4a3b33'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  const persona = (x, y, k, a) => { c.globalAlpha = a; c.fillStyle = '#e9b48c'; c.beginPath(); c.arc(x, y - h * 0.16 * k, h * 0.14 * k, 0, TAU); c.fill(); c.fillStyle = '#d0593f'; c.beginPath(); c.ellipse(x, y + h * 0.26 * k, h * 0.25 * k, h * 0.26 * k, 0, Math.PI, TAU); c.fill(); c.globalAlpha = 1; }, X = w / 2, Y = h / 2;
  if (id === 'cristal') { for (let i = 0; i < 6; i++) { const t = (i * TAU) / 6; persona(X + Math.cos(t) * w * 0.27, Y + Math.sin(t) * h * 0.36, 0.72, 0.55); } persona(X, Y, 1.1, 1); c.strokeStyle = '#eef4ffaa'; c.lineWidth = h * 0.014; for (const p of facetas('hexagono')) { c.beginPath(); for (const [x, y] of p) c.lineTo(X + x * h * 0.72, Y + y * h * 0.56); c.closePath(); c.stroke(); } }
  else if (id === 'reflejo') { persona(w * 0.33, Y, 1.5, 1); c.save(); c.filter = `blur(${h * 0.02}px)`; persona(w * 0.75, Y, 1.5, 0.55); c.restore(); IRIS.forEach((q, i) => { c.globalAlpha = 0.75; c.fillStyle = q; c.fillRect(w * (0.525 + i * 0.008), 0, w * 0.009, h); }); c.globalAlpha = 1; }
  else if (id === 'fantasma') { persona(X, Y, 1.5, 1); persona(X - w * 0.22, Y, 1.5, 0.35); persona(X + w * 0.22, Y, 1.5, 0.35); }
  else if (id === 'repite') { for (let i = 3; i >= 0; i--) { c.save(); c.beginPath(); c.rect(i ? w * (0.28 + i * 0.18) : 0, 0, i ? w * 0.18 : w * 0.46, h); c.clip(); persona(w * (0.30 + i * 0.18), Y, 1.5, 1 - i * 0.14); c.restore(); } }
  else if (id === 'anillo') { persona(X, Y, 1, 1); c.lineWidth = h * 0.022; IRIS.forEach((q, i) => { c.globalAlpha = 0.85; c.strokeStyle = q; c.beginPath(); c.arc(X, Y, h * (0.44 - i * 0.02), 0, TAU); c.stroke(); }); c.globalAlpha = 1; }
  else { const N = 8; for (let i = 0; i < N; i++) { c.save(); c.translate(X, Y); c.rotate((i * TAU) / N); if (i % 2) c.scale(1, -1); c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w * Math.cos(TAU / N), w * Math.sin(TAU / N)); c.closePath(); c.clip(); persona(h * 0.52, h * 0.12, 1, 0.85); c.fillStyle = TINTES[i % 2 ? 2 : 0]; c.globalAlpha = 0.5; c.beginPath(); c.arc(h * 0.85, h * 0.30, h * 0.12, 0, TAU); c.fill(); c.restore(); } persona(X, Y, 0.8, 1); }
}

const COLORES_LUZ = ['#ffffff', '#ffd9a0', '#ff9a40', '#ff4a3a', '#ff4fb0', '#7a5cff', '#3a7bff', '#35c9b4'];
const LUZ = { x: 0.2, y: 0.2, z: 75, t: 50, f: 45, s: 50, c: '#ffd9a0' };
export const NOMBRE_EFECTO = {
  optica: (a) => `Lente ${LENTES[a.optica].nombre.toLowerCase()}`, vidrio: (a) => ({ acanalado: 'Vidrio acanalado', esmerilado: 'Vidrio esmerilado', cristal: 'Cristal tallado', reflejo: 'Reflejo de prisma', caleido: 'Caleidoscopio', fantasma: 'Doble fantasma', repite: 'Repetición en línea', anillo: 'Anillo de colores' })[a.vidrio], arcoiris: () => 'Arcoíris', chispas: () => 'Luces de cristal', reluz: () => 'Reiluminado',
  estrella: () => 'Estrella', niebla: () => 'Niebla', movimiento: () => 'Movimiento', resplandor: () => 'Sujeto que brilla', fuga: () => 'Fuga de luz', preexp: () => 'Preexpuesta', efecto: (a) => EFECTOS[a.efecto].nombre,
};
export const encendidos = (a) => Object.keys(EFECTO_DE).filter((k) => a[k]);

/** `ctx`: { ajustes, mover, soltar, aplicar, tomar, boton, botonTool, pincelTam, pedir, motor, mascaras, avisar, encuadreAncho, limpiarRuido, imagen, centroSujeto } */
export function huecosEfectos(ctx) {
  const { ajustes, mover, soltar, aplicar, boton, botonTool, motor, mascaras } = ctx; ctx.luzViva = 0;
  const huecos = {
    etiquetas(caja) {
      const fila = el('div', { className: 'etiquetas' }), nada = el('p', { className: 'nota', textContent: 'Ningún efecto encendido.' }); caja.append(fila, nada);
      return (a) => {
        const l = encendidos(a), p = a.pausa ?? []; nada.hidden = !!l.length;
        fila.replaceChildren(...l.map((k) => {
          const n = NOMBRE_EFECTO[k](a), off = p.includes(k), v = el('button', { type: 'button', textContent: n, title: off ? 'Volver a mostrar' : 'Ocultar un momento', onclick: () => { const q = off ? p.filter((x) => x !== k) : [...p, k]; aplicar({ pausa: q.length ? q : null }); } });
          v.setAttribute('aria-pressed', !off); const x = el('button', { type: 'button', className: 'cierra', textContent: '×', title: `Quitar ${n}`, onclick: () => { const q = p.filter((y) => y !== k); aplicar({ [k]: EFECTO_DE[k], pausa: q.length ? q : null }); } }); x.setAttribute('aria-label', `Quitar ${n}`);
          return el('span', { className: `ficha-efecto${off ? ' off' : ''}` }, v, x);
        }));
      };
    },
    lentes(caja) {
      const reja = el('div', { className: 'reja-lentes' }); reja.setAttribute('role', 'radiogroup'); reja.setAttribute('aria-label', 'Lente'); caja.append(reja);
      const b = Object.entries(LENTES).map(([id, l]) => {
        const c = el('canvas', { width: 168, height: 112 }), q = el('button', { type: 'button', onclick: () => { mover('optica', id); if (['petalos', 'remolino', 'maqueta'].includes(id) && !ajustes().centroLente) mover('centroLente', ctx.centroSujeto()); soltar(); } }, c, l.nombre);
        q.setAttribute('role', 'radio'); pintarLente(c.getContext('2d'), 168, 112, id); reja.append(q); return [id, q];
      });
      return (a) => b.forEach(([id, q]) => q.setAttribute('aria-checked', id === a.optica));
    },
    ancho(caja) { const b = boton('Encuadre ancho 2,39:1', () => ctx.encuadreAncho()); caja.append(b); return (a) => { caja.hidden = a.optica !== 'anamorfica'; }; },
    // Las distancias de la foto, de cerca a lejos, con los colores que hay en cada una.
    distancias(caja) {
      const c = el('canvas', { className: 'distancias', tabIndex: 0 }), n = el('p', { className: 'nota' }), N = 120; let clave = null, col = null;
      c.setAttribute('role', 'slider'); c.setAttribute('aria-label', 'Distancia enfocada, de cerca a lejos'); c.setAttribute('aria-valuemin', 0); c.setAttribute('aria-valuemax', 100);
      const margen = deslizador({ id: 'margenFoco', nombre: 'Profundidad nítida', min: 0, max: 60 }, (v) => mover('margenFoco', v), soltar);
      caja.append(c, el('div', { className: 'ejes' }, el('span', { textContent: 'Cerca' }), el('span', { textContent: 'Lejos' })), n, el('div', { className: 'fila' }, botonTool('Enfocar un punto', { tipo: 'foco' }), boton('Enfocar al sujeto', () => aplicar({ foco: null }))), margen.caja);
      const foco = () => ajustes().foco ?? motor.focoAuto ?? 1, medio = () => (ajustes().margenFoco / 100) * 0.6;
      let modo = 'foco', salto = 0;
      arrastre(c, {
        baja(x) { const d = 1 - x, f = foco(), m = medio(), g = 0.035; modo = Math.abs(Math.abs(d - f) - m) < g && Math.abs(d - f) > m * 0.6 + 0.012 ? 'borde' : 'foco'; salto = modo === 'foco' && Math.abs(d - f) < m ? d - f : 0; },
        mueve(x) { const d = lim(1 - x); if (modo === 'borde') mover('margenFoco', Math.round(lim(Math.abs(d - foco()) / 0.6, 0, 0.6) * 100)); else mover('foco', +lim(d - salto).toFixed(3)); pinta(); margen.poner(ajustes().margenFoco); }, sube: soltar,
      });
      c.addEventListener('keydown', (e) => { const d = { ArrowLeft: 0.02, ArrowRight: -0.02 }[e.key]; if (d) { e.preventDefault(); mover('foco', +lim(foco() + d).toFixed(3)); soltar(); } });
      function pinta() {
        if (!c.clientWidth) return; const [g, w, h] = hoja(c), m = mascaras.mapa; g.fillStyle = '#171717'; g.fillRect(0, 0, w, h);
        if (m && clave !== m) {
          clave = m; const b = mascaras.base(0), s = Array.from({ length: N }, () => [0, 0, 0, 0]);
          for (let i = 0; i < m.d.length; i += 3) { const q = s[Math.min(N - 1, Math.floor((1 - m.d[i]) * N))]; for (let k = 0; k < 3; k++) q[k] += b.data[i * 4 + k]; q[3]++; }
          const techo = Math.sqrt(Math.max(...s.map((q) => q[3]))) || 1; col = s.map((q) => (q[3] ? [`rgb(${q.slice(0, 3).map((v) => Math.round(v / q[3]))})`, 0.22 + 0.78 * (Math.sqrt(q[3]) / techo)] : null));
        }
        if (m) col.forEach((q, i) => { if (q) { g.fillStyle = q[0]; const y = h * 0.92 * q[1]; g.fillRect((i * w) / N, h - y, w / N + 1, y); } });
        const f = foco(), k = Math.max(medio(), 0.006), x0 = (1 - f - k) * w, x1 = (1 - f + k) * w; g.fillStyle = 'rgba(16,16,16,.55)'; g.fillRect(0, 0, x0, h); g.fillRect(x1, 0, w - x1, h);
        g.strokeStyle = '#fff'; g.lineWidth = 1.5 * dpr(); g.strokeRect(x0, dpr(), x1 - x0, h - 2 * dpr()); c.setAttribute('aria-valuenow', Math.round((1 - f) * 100));
      }
      return (a) => { if (!conDistancia(a)) return; margen.poner(a.margenFoco); pinta(); n.textContent = mascaras.mapa ? 'Arrastra la zona clara para enfocar otra distancia.' : mascaras.figura ? 'Sin mapa de distancias: se separa el sujeto del fondo.' : 'Para medir las distancias hace falta un modelo de IA. Descárgalo en Preferencias › Modelos de IA.'; };
    },
    pintavidrio(caja) {
      const d = ctx.pincelTam(); caja.append(el('div', { className: 'fila' }, botonTool('Pintar vidrio', { tipo: 'pincel', zona: 'vidrio', borra: false }), botonTool('Borrar', { tipo: 'pincel', zona: 'vidrio', borra: true })), d.caja, boton('Empezar de nuevo', () => ctx.sinZona(['vidrio']))); d.poner(30);
      return (a) => { caja.hidden = !(a.vidrio && !esPrisma(a) && a.zonaVidrio === 'pintado'); };
    },
    prismas(caja) {
      const reja = el('div', { className: 'reja-lentes' }); reja.setAttribute('role', 'radiogroup'); reja.setAttribute('aria-label', 'Prisma'); caja.append(reja);
      // El reflejo y la repetición entran por un lado; el caleidoscopio y el anillo rodean a la persona. Lo que se movió a mano se respeta.
      const sitio = (id) => ({ reflejo: [0.68, 0.5], repite: [0.60, 0.5] })[id] ?? (['caleido', 'anillo'].includes(id) ? ctx.centroSujeto() : null);
      const TAM = { cristal: 90, caleido: 45, repite: 60, anillo: 85 };
      const elegir = (id) => {
        const a = ajustes(); if (id === (esPrisma(a) ? a.vidrio : '')) return;
        const movido = esPrisma(a) && a.centroVidrio && JSON.stringify(a.centroVidrio) !== JSON.stringify(sitio(a.vidrio)), p = a.pausa?.filter((k) => k !== 'vidrio');
        aplicar({ vidrio: id, pausa: p?.length ? p : null, ...(id && !movido && { centroVidrio: sitio(id) }), ...(TAM[id] && [AJUSTES.tamVidrio, ...Object.values(TAM)].includes(a.tamVidrio) && { tamVidrio: TAM[id] }), ...((id === 'anillo' ? a.arcoVidrio === AJUSTES.arcoVidrio : a.vidrio === 'anillo' && a.arcoVidrio === 55) && { arcoVidrio: id === 'anillo' ? 55 : AJUSTES.arcoVidrio }), ...((id === 'fantasma' || a.vidrio === 'fantasma') && { sujetoVidrio: id === 'fantasma' }), ...(id === 'caleido' && a.corteVidrio === AJUSTES.corteVidrio && { corteVidrio: 'triangulo' }) });
      };
      const b = [['', 'Ninguno'], ['cristal', 'Cristal'], ['reflejo', 'Reflejo'], ['caleido', 'Caleidoscopio'], ['fantasma', 'Doble'], ['repite', 'Repetición'], ['anillo', 'Anillo']].map(([id, n]) => {
        const c = el('canvas', { width: 168, height: 112 }), q = el('button', { type: 'button', onclick: () => elegir(id) }, c, n); q.setAttribute('role', 'radio'); pintarPrisma(c.getContext('2d'), 168, 112, id); reja.append(q); return [id, q];
      });
      return (a) => b.forEach(([id, q]) => q.setAttribute('aria-checked', id === (esPrisma(a) ? a.vidrio : '')));
    },
    notaprisma(caja) {
      const n = el('p', { className: 'nota' }); caja.append(n);
      return (a) => { const sin = esPrisma(a) && a.sujetoVidrio && !mascaras.figura && !(a.trazos ?? []).some((t) => t.z === 'sujeto'); n.hidden = !sin; n.textContent = 'Aún no hay un sujeto separado. Si no aparece solo, márcalo en Luz › Sujeto que brilla.'; };
    },
    centroarco(caja) { const n = el('p', { className: 'nota', textContent: 'Arrastra el rombo sobre la foto para colocarlo y la bola para girarlo y alargarlo.' }); caja.append(n); return (a) => { caja.hidden = !(a.arcoiris > 0); }; },
    talla(caja) {
      const CORTES = [['cuna', 'Cuña'], ['mitades', 'Mitades'], ['triangulo', 'Triángulo'], ['cuadrado', 'Cuadrado'], ['hexagono', 'Hexágono'], ['gema', 'Gema']];
      const o = opciones('Talla', CORTES, (v) => aplicar({ corteVidrio: v })), lados = opciones('Espejos', [['triangulo', '3'], ['cuadrado', '4'], ['hexagono', '6'], ['gema', '8']], (v) => aplicar({ corteVidrio: v })); caja.append(o.caja, lados.caja);
      return (a) => { const k = a.vidrio === 'caleido'; caja.hidden = !k && a.vidrio !== 'cristal'; o.caja.hidden = k; lados.caja.hidden = !k; (k ? lados : o).poner(k && !TALLA[a.corteVidrio] ? 'hexagono' : a.corteVidrio); };
    },
    cristal(caja) {
      const c = el('canvas', { className: 'cristal', tabIndex: 0, title: 'Arrastra el cristal para girarlo y el mapa para moverlo. Doble clic lo centra' }); caja.append(c);
      c.setAttribute('role', 'application'); c.setAttribute('aria-label', 'Cristal. Flechas para girarlo');
      const MAPA = [0.72, 0.60, 0.25, 0.34]; let enMapa = false, ini = 0, base = 0; const ang = (x, y) => (Math.atan2((y - 0.5) * c.clientHeight, (x - 0.38) * c.clientWidth) * 180) / Math.PI;
      arrastre(c, {
        baja(x, y) { enMapa = x > MAPA[0] && y > MAPA[1]; ini = ang(x, y); base = ajustes().giroVidrio; },
        mueve(x, y) { if (enMapa) mover('centroVidrio', [+lim((x - MAPA[0]) / MAPA[2]).toFixed(4), +lim((y - MAPA[1]) / MAPA[3]).toFixed(4)]); else mover('giroVidrio', Math.round(((base + ang(x, y) - ini + 540) % 360) - 180)); pinta(ajustes()); }, sube: soltar,
      });
      c.addEventListener('dblclick', () => aplicar({ centroVidrio: null, giroVidrio: 0 }));
      c.addEventListener('keydown', (e) => { const d = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (d) { e.preventDefault(); aplicar({ giroVidrio: ((ajustes().giroVidrio + d + 540) % 360) - 180 }); } });
      function pinta(a) {
        if (!c.clientWidth) return; const [g, w, h] = hoja(c), R = h * 0.40; g.fillStyle = '#171717'; g.fillRect(0, 0, w, h); g.save(); g.translate(w * 0.38, h * 0.5); g.rotate(rad(a.giroVidrio));
        (a.vidrio === 'caleido' ? caleido(a.corteVidrio, mesaDe(a)) : facetas(a.corteVidrio, mesaDe(a))).forEach((p, i) => { g.beginPath(); for (const [x, y] of p) g.lineTo(x * R, y * R); g.closePath(); g.fillStyle = `hsl(${205 + ((i * 37) % 60)} 18% ${34 + ((i * 29) % 34)}%)`; g.fill(); g.strokeStyle = '#eef4ff'; g.lineWidth = dpr(); g.stroke(); }); g.restore();
        const [x, y] = a.centroVidrio ?? [0.5, 0.5]; g.strokeStyle = '#8a8a8a'; g.lineWidth = dpr(); g.strokeRect(MAPA[0] * w, MAPA[1] * h, MAPA[2] * w, MAPA[3] * h); g.fillStyle = '#fff'; g.beginPath(); g.arc((MAPA[0] + x * MAPA[2]) * w, (MAPA[1] + y * MAPA[3]) * h, 4 * dpr(), 0, TAU); g.fill();
      }
      return (a) => { caja.hidden = !['cristal', 'caleido'].includes(a.vidrio); if (!caja.hidden) pinta(a); };
    },
    // ---- Luces ----
    reluz(caja) {
      let hojaLuz = 0; const q = () => ajustes().reluz, poner = (r) => mover('reluz', r), luz = (c) => poner({ ...q(), luces: q().luces.map((l, i) => (i === hojaLuz ? { ...l, ...c } : l)) }), parte = (k, c) => poner({ ...q(), [k]: { ...q()[k], ...c } });
      const ir = (i) => { hojaLuz = i; if (typeof i === 'number') ctx.luzViva = i; ver(ajustes()); ctx.pedir(); };
      const nueva = () => { const r = q() ?? { cuarto: { f: 80, c: '#ffffff' }, fondo: { f: 0, c: '#ff9a40' }, luces: [] }; if (r.luces.length >= 4) return; const l = { ...LUZ, x: r.luces.length % 2 ? 0.8 : 0.2, c: COLORES_LUZ[[1, 6, 4, 0][r.luces.length]] }; hojaLuz = ctx.luzViva = r.luces.length; aplicar({ reluz: { ...r, luces: [...r.luces, l] } }); };
      const modos = [], elegirModo = async ({ nombre, r }) => {
        const pon = () => ({ ...ctx.colocarLuces(r), modo: nombre }); let v = pon(); hojaLuz = r.luces.length ? 0 : 'fondo'; ctx.luzViva = 0; aplicar({ reluz: v });
        if (r.luces.length && (await ctx.esperarFigura()) && ajustes().reluz === v) { mover('reluz', (v = pon())); soltar(); }      // ya se sabe dónde está la cara
      };
      const listas = el('div', { className: 'modos-luz' }, ...AMBIENTES.flatMap(([g, l]) => [el('h4', { textContent: g }), el('div', { className: 'fichas' }, ...l.map((m) => { const b = el('button', { type: 'button', className: 'opcion', textContent: m.nombre, title: m.nota, onclick: () => elegirModo(m) }); modos.push([m.nombre, b]); return b; }))]));
      const lado = boton('Cambiar de lado', () => aplicar({ reluz: alOtroLado(q()) }));
      const pestanas = el('div', { className: 'fichas' }), cuerpo = el('div', { className: 'hueco' }), quitar = boton('Quitar todas las luces', () => aplicar({ reluz: null })), nota = el('p', { className: 'nota' });
      const d = (id, nombre, clave, extra, f = luz) => deslizador({ id: `luz-${id}`, nombre, min: 0, max: 100, inicial: LUZ[clave] ?? 0, ...extra }, (v) => f({ [clave]: v }), soltar);
      const paleta = (f) => { const libre = el('input', { type: 'color', oninput: () => f({ c: libre.value }), onchange: soltar }); libre.setAttribute('aria-label', 'Otro color de luz'); const b = COLORES_LUZ.map((k) => { const x = el('button', { type: 'button', style: `background:${k}`, onclick: () => { f({ c: k }); soltar(); } }); x.setAttribute('aria-label', `Luz ${k}`); return x; }); return { caja: el('div', { className: 'colores' }, ...b, libre), poner: (v) => { libre.value = v; b.forEach((x, i) => x.setAttribute('aria-pressed', COLORES_LUZ[i] === v)); } }; };
      const L = { f: d('f', 'Fuerza', 'f'), c: paleta(luz), t: d('t', 'Alcance', 't', { ayuda: 'Lo lejos que llega y lo suave que cae' }), z: d('z', 'Profundidad', 'z', { ayuda: '0: detrás de la persona, perfila su borde. 100: delante, la ilumina de frente' }), s: d('s', 'Sombras', 's', { ayuda: 'Lo que oscurecen las sombras que proyecta esta luz' }), v: d('v', 'Resplandor', 'v', { ayuda: 'La luz que se queda en el aire alrededor de la lámpara' }) };
      const barra = el('input', { type: 'checkbox', onchange: () => { luz({ barra: barra.checked }); soltar(); } }), ang = d('ang', 'Dirección', 'ang', { min: -90, max: 90 }), largo = d('largo', 'Largo', 'largo', { min: 5, inicial: 40 }), off = el('input', { type: 'checkbox', onchange: () => { luz({ apagada: !off.checked }); soltar(); } });
      const pLuz = el('div', {}, el('label', { className: 'casilla' }, off, 'Encendida'), L.f.caja, L.c.caja, L.z.caja, L.t.caja, L.s.caja, L.v.caja, el('label', { className: 'casilla' }, barra, 'Tubo de luz'), ang.caja, largo.caja, boton('Quitar esta luz', () => { const l = q().luces.filter((_, i) => i !== hojaLuz); hojaLuz = ctx.luzViva = 0; if (!l.length) hojaLuz = 'cuarto'; aplicar({ reluz: { ...q(), luces: l } }); }));
      const cf = d('cf', 'Luz de la foto', 'f', { inicial: 100, max: 150 }, (c) => parte('cuarto', c)), cc = paleta((c) => parte('cuarto', c)), af = d('af', 'Cantidad', 'f', { inicial: 100, ayuda: 'Cuánto cambia la hora de la foto. A 0 queda como era y solo actúan las luces' }, (c) => parte('am', c)), ap = d('ap', 'Luces al fondo', 'p', { inicial: 0, ayuda: 'Da vida a las ventanas, farolas y brillos del fondo' }, (c) => parte('am', c)), pCuarto = el('div', {}, el('p', { className: 'nota', textContent: 'La luz que ya había: bájala o tíñela.' }), af.caja, cf.caja, ap.caja, cc.caja);
      const ff = d('ff', 'Luz del fondo', 'f', { inicial: 0 }, (c) => parte('fondo', c)), fc = paleta((c) => parte('fondo', c)), pFondo = el('div', {}, el('p', { className: 'nota', textContent: 'Ilumina solo lo que hay detrás del sujeto.' }), ff.caja, fc.caja);
      cuerpo.append(pLuz, pCuarto, pFondo); caja.append(nota, listas, pestanas, cuerpo, lado, quitar);
      function ver(a) {
        const r = a.reluz; nota.hidden = !!r; nota.textContent = 'Elige una luz de partida o añade la tuya. Después, arrástrala sobre la foto.'; quitar.hidden = cuerpo.hidden = !r; lado.hidden = !r?.luces.length; for (const [n, b] of modos) b.setAttribute('aria-pressed', r?.modo === n);
        if (r && typeof hojaLuz === 'number' && !r.luces[hojaLuz]) hojaLuz = r.luces.length ? 0 : 'cuarto';
        const f = (t, i) => { const b = el('button', { type: 'button', className: 'opcion', textContent: t, onclick: () => ir(i) }); b.setAttribute('aria-checked', hojaLuz === i); b.setAttribute('role', 'radio'); return b; };
        const mas = boton('+ Luz', nueva); mas.disabled = r?.luces.length >= 4; pestanas.replaceChildren(...(r ? [...r.luces.map((_, i) => f(`Luz ${i + 1}`, i)), f('Ambiente', 'cuarto'), f('Fondo', 'fondo')] : []), mas); if (!r) return;
        const l = r.luces[hojaLuz]; pLuz.hidden = !l; pCuarto.hidden = hojaLuz !== 'cuarto'; pFondo.hidden = hojaLuz !== 'fondo';
        if (l) { for (const k of ['f', 'c', 't', 'z', 's']) L[k].poner(l[k] ?? LUZ[k]); L.v.poner(l.v ?? 0); L.v.caja.hidden = !r.am; off.checked = !l.apagada; barra.checked = !!l.barra; ang.poner(l.ang ?? 0); largo.poner(l.largo ?? 40); ang.caja.hidden = largo.caja.hidden = !l.barra; }
        af.caja.hidden = ap.caja.hidden = !r.am; af.poner(r.am?.f ?? 100); ap.poner(r.am?.p ?? 0);
        cf.poner(r.cuarto?.f ?? 100); cc.poner(r.cuarto?.c ?? '#ffffff'); ff.poner(r.fondo?.f ?? 0); fc.poner(r.fondo?.c ?? '#ffffff');
      }
      ctx.elegirLuz = ir; return ver;
    },
    // ---- Niveles ----
    niveles(caja) {
      const CAN = [['m', 'RGB'], ['r', 'Rojo'], ['g', 'Verde'], ['b', 'Azul']], BASE = [0, 1, 1, 0, 1]; let canal = 'm', asa = null, hist = null, claveH = '';
      const o = opciones('', CAN, (v) => { canal = v; o.poner(v); pinta(); }), c = el('canvas', { className: 'niveles' }), n = el('p', { className: 'nota numeros' }); o.poner(canal);
      c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Niveles: arrastra negro, medio y blanco');
      caja.append(o.caja, c, n, el('div', { className: 'fila' }, boton('Automático', () => { const im = ctx.imagen({ niveles: null }); aplicar({ niveles: analizarNiveles(im, canal) }); }), botonTool('Marcar negro', { tipo: 'negro' }), botonTool('Marcar blanco', { tipo: 'blanco' })), boton('Restablecer niveles', () => aplicar({ niveles: null })));
      const v = () => ajustes().niveles?.[canal] ?? BASE;
      const fijar = (x) => { const q = { ...ajustes().niveles, [canal]: x }; if (x.every((y, i) => Math.abs(y - BASE[i]) < 1e-3)) delete q[canal]; mover('niveles', Object.keys(q).length ? q : null); pinta(); };
      const medioX = ([a, g, b]) => a + (b - a) * 0.5 ** g;
      arrastre(c, {
        baja(x, y) { const q = v(); if (y > 0.80) asa = Math.abs(x - q[3]) < Math.abs(x - q[4]) ? 3 : 4; else { const d = [[0, q[0]], [1, medioX(q)], [2, q[2]]].sort((a, b) => Math.abs(a[1] - x) - Math.abs(b[1] - x)); asa = d[0][0]; } },
        mueve(x) { const q = [...v()]; x = lim(x); if (asa === 0) q[0] = Math.min(x, q[2] - 0.02); if (asa === 2) q[2] = Math.max(x, q[0] + 0.02); if (asa === 1) q[1] = lim(Math.log(lim((x - q[0]) / (q[2] - q[0]), 0.02, 0.98)) / Math.log(0.5), 0.2, 5); if (asa > 2) q[asa] = x; fijar(q.map((z) => +z.toFixed(4))); }, sube: soltar,
      });
      c.addEventListener('dblclick', () => { fijar(BASE); soltar(); });
      function pinta() {
        if (!c.clientWidth || !motor.foto) return; const [g, w, h] = hoja(c), a = ajustes(), alto = h * 0.66, k = JSON.stringify({ ...a, niveles: null });
        if (!hist || claveH !== k) { claveH = k; const im = ctx.imagen({ niveles: null }); hist = [0, 1, 2, 3].map(() => new Float32Array(128)); for (let i = 0; i < im.data.length; i += 4) { const [r, v2, b] = [im.data[i], im.data[i + 1], im.data[i + 2]]; hist[1][r >> 1]++; hist[2][v2 >> 1]++; hist[3][b >> 1]++; hist[0][Math.round(0.2126 * r + 0.7152 * v2 + 0.0722 * b) >> 1]++; } }
        g.fillStyle = '#171717'; g.fillRect(0, 0, w, alto); const q = hist[CAN.findIndex(([x]) => x === canal)], t = [...q].sort((x, y) => y - x)[4] || 1;
        g.fillStyle = { m: '#b5b5b5', r: '#e0716a', g: '#6fc27a', b: '#7ba4ff' }[canal]; g.beginPath(); g.moveTo(0, alto); q.forEach((y, i) => g.lineTo((i / 127) * w, alto - Math.min(1, y / t) * alto * 0.94)); g.lineTo(w, alto); g.fill();
        const s = v(), asaEn = (x, y, col) => { const X = lim(x, 0.012, 0.988) * w, d = 6 * dpr(); g.beginPath(); g.moveTo(X, y); g.lineTo(X + d, y + 1.7 * d); g.lineTo(X - d, y + 1.7 * d); g.closePath(); g.fillStyle = col; g.fill(); g.strokeStyle = '#ddd'; g.lineWidth = dpr(); g.stroke(); };
        g.fillStyle = 'rgba(16,16,16,.5)'; g.fillRect(0, 0, s[0] * w, alto); g.fillRect(s[2] * w, 0, w, alto); asaEn(s[0], alto + dpr(), '#111'); asaEn(medioX(s), alto + dpr(), '#888'); asaEn(s[2], alto + dpr(), '#fff');
        const y = h * 0.86, gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#000'); gr.addColorStop(1, '#fff'); g.fillStyle = gr; g.fillRect(0, y - 3 * dpr(), w, 4 * dpr()); asaEn(s[3], y, '#111'); asaEn(s[4], y, '#fff');
        n.textContent = `Entrada ${Math.round(s[0] * 255)} · ${s[1].toFixed(2).replace('.', ',')} · ${Math.round(s[2] * 255)}    Salida ${Math.round(s[3] * 255)} – ${Math.round(s[4] * 255)}`;
      }
      return () => { if (!asa) requestAnimationFrame(pinta); asa = null; };
    },
    // ---- Ruido con IA ----
    ruido(caja) {
      const n = el('p', { className: 'nota' }), modo = opciones('', [[true, 'Rápida'], [false, 'Máxima']], (v) => { ajustes().ruidoIA ? aplicar({ ruidoMedio: v }) : mover('ruidoMedio', v); if (motor.foto?.limpia && motor.foto.limpia.medio !== v) ctx.limpiarRuido(); });
      const b = boton('Limpiar ruido con IA', () => ctx.limpiarRuido()), d = deslizador({ id: 'ruidoIA', nombre: 'Cantidad de limpieza', min: 0, max: 100, inicial: 0 }, (v) => mover('ruidoIA', v), soltar); caja.append(modo.caja, b, n, d.caja);
      const ver = (a) => {
        const hay = ctx.hayRuido(), p = ctx.progresoRuido(), lista = motor.foto?.limpia, raw = motor.foto?.limpia ? motor.foto.limpia.cruda : ctx.ruidoRaw(); modo.caja.hidden = !!raw; modo.poner(a.ruidoMedio); d.poner(a.ruidoIA); d.caja.hidden = !lista; b.hidden = !!lista && p == null; b.disabled = !hay && !ctx.enPrograma; b.textContent = p == null ? 'Limpiar ruido con IA' : `Cancelar (${Math.round(p * 100)} %)`;
        const mp = motor.foto ? (motor.foto.w * motor.foto.h) / 1e6 : 0, s = raw ? 4 + mp * 0.18 : (mp * 1e6 * (a.ruidoMedio ? 0.25 : 1) * 0.29) / (224 * 224), t = s < 55 ? `unos ${Math.max(5, Math.round(s / 5) * 5)} segundos` : `alrededor de ${Math.max(1, Math.round(s / 60))} min`;
        n.textContent = !hay ? (ctx.enPrograma ? 'La primera vez hay que descargar su modelo.' : 'Necesita el programa de Windows.') : lista ? (raw ? 'Limpieza lista, hecha desde el RAW.' : a.ruidoMedio ? 'Limpieza rápida lista.' : 'Limpieza máxima lista.') : a.ruidoIA && p == null ? 'Esta foto usa limpieza con IA. Se rehace sola al exportar.' : `Tarda ${t} en esta foto. ${raw ? 'Limpia el RAW antes de revelarlo, para conservar el detalle.' : a.ruidoMedio ? 'Conserva el detalle fino del original.' : 'Trabaja punto por punto.'}`;
      };
      ctx.verRuido = () => ver(ajustes()); return ver;
    },
  };
  return huecos;
}

/** Caras del cristal, en un círculo de radio 1. Coincide con lo que dibuja el motor. */
export function facetas(corte, mesa = TALLA[corte]?.mesa) {
  if (corte === 'cuna') return [[[0, -1], [1, -1], [1, 1], [0, 1]]];
  if (corte === 'mitades') return [[[-1, -1], [0, -1], [0, 1], [-1, 1]], [[0, -1], [1, -1], [1, 1], [0, 1]]];
  const { n: N, borde, giro } = TALLA[corte], g = TAU / N, p = (r, a) => [(Math.cos(a) * r) / Math.cos(g / 2), (Math.sin(a) * r) / Math.cos(g / 2)], l = [];
  for (let k = 0; k < N; k++) { const a = k * g + giro - g / 2, z = a + g; if (N === 8) { l.push([p(mesa, a), p(0.58, a), p(0.58, z), p(mesa, z)], [p(0.58, a), p(borde, a), p(borde, z), p(0.58, z)]); } else l.push(mesa ? [p(mesa, a), p(borde, a), p(borde, z), p(mesa, z)] : [[0, 0], p(borde, a), p(borde, z)]); }
  if (mesa) l.push(Array.from({ length: N }, (_, k) => p(mesa, k * g + giro - g / 2))); return l;
}

/** El espejo central del caleidoscopio y las líneas donde cambia de cara. */
function caleido(corte, mesa = MESA_CALEIDO) {
  const { n, giro } = tallaCaleido(corte), g = TAU / n, p = (r, k) => [(Math.cos(k * g + giro - g / 2) * r) / Math.cos(g / 2), (Math.sin(k * g + giro - g / 2) * r) / Math.cos(g / 2)];
  return [...Array.from({ length: n }, (_, k) => [p(mesa, k), p(Math.max(1, mesa), k), p(Math.max(1, mesa), k + 1), p(mesa, k + 1)]), Array.from({ length: n }, (_, k) => p(mesa, k))];
}

/**
 * Asas que se arrastran sobre la foto. Coordenadas en píxeles de la foto encuadrada (m.w × m.h).
 * Cada una: { x, y, tipo, mueve(x, y) } con lo que cambia al moverla.
 */
export function asasDe(a, sub, m, { luzElegida = 0, aFotoDe, aArchivoDe }) {
  const l = [], uv = (x, y) => [+lim(x / m.w).toFixed(4), +lim(y / m.h).toFixed(4)];
  if (sub === 'lente') {
    const [u, v] = a.centroLente ?? [0.5, 0.5], X = u * m.w, Y = v * m.h, centro = { x: X, y: Y, tipo: 'rombo', mueve: (x, y) => ({ centroLente: uv(x, y) }) };
    if (a.optica === 'remolino') l.push(centro);
    if (a.optica === 'petalos') { const R = (a.radioPetalo / 100) * 0.9 * m.h; l.push({ circulo: [X, Y, R] }, { x: X + R, y: Y, tipo: 'punto', mueve: (x, y) => ({ radioPetalo: Math.round(lim(Math.hypot(x - X, y - Y) / (0.9 * m.h), 0, 0.6) * 100) }) }, centro); }
    if (a.optica === 'maqueta') {
      const t = rad(a.giroMaqueta), n = [-Math.sin(t), Math.cos(t)], d = [Math.cos(t), Math.sin(t)], k = (a.anchoMaqueta / 100) * 0.5 * m.h, L = Math.hypot(m.w, m.h);
      for (const s of [-1, 1]) l.push({ linea: [X + n[0] * k * s - d[0] * L, Y + n[1] * k * s - d[1] * L, X + n[0] * k * s + d[0] * L, Y + n[1] * k * s + d[1] * L] }, { x: X + n[0] * k * s, y: Y + n[1] * k * s, tipo: 'punto', mueve: (x, y) => ({ anchoMaqueta: Math.round(lim((Math.abs((x - X) * n[0] + (y - Y) * n[1]) * 2) / m.h, 0, 0.8) * 100) }) });
      const r = Math.min(m.w, m.h) * 0.22; l.push({ x: X + d[0] * r, y: Y + d[1] * r, tipo: 'giro', mueve: (x, y) => { let q = (Math.atan2(y - Y, x - X) * 180) / Math.PI; if (q > 90) q -= 180; if (q < -90) q += 180; return { giroMaqueta: Math.round(q) }; } }, centro);
    }
  }
  const menor = Math.min(m.w, m.h), giroEn = (X, Y, mas = 0) => (x, y) => Math.round((((Math.atan2(y - Y, x - X) * 180) / Math.PI + mas + 900) % 360) - 180);
  if (sub === 'vidrio' && a.vidrio && !esPrisma(a) && a.zonaVidrio === 'ventana') {
    const [u, v] = a.centroVidrio ?? [0.5, 0.5], X = u * m.w, Y = v * m.h, K = menor * 0.6, R = (a.tamVidrio / 100) * K;
    l.push({ circulo: [X, Y, R] }, { x: X + R, y: Y, tipo: 'cuadro', mueve: (x, y) => ({ tamVidrio: Math.round(lim(Math.hypot(x - X, y - Y) / K, 0.1, 1) * 100) }) }, { x: X, y: Y, tipo: 'rombo', mueve: (x, y) => ({ centroVidrio: uv(x, y) }), vuelve: { centroVidrio: null, giroVidrio: 0 } });
  }
  if (sub === 'prisma' && esPrisma(a)) {
    const [u, v] = a.vidrio === 'fantasma' ? [0.5, 0.5] : a.centroVidrio ?? [0.5, 0.5], X = u * m.w, Y = v * m.h, K = menor * 0.85, R = (a.tamVidrio / 100) * K, t = rad(a.giroVidrio), en = (x, y, r = R) => [X + (x * Math.cos(t) - y * Math.sin(t)) * r, Y + (x * Math.sin(t) + y * Math.cos(t)) * r];
    const cuadro = (x0, y0, k) => ({ x: x0, y: y0, tipo: 'cuadro', mueve: (x, y) => ({ tamVidrio: Math.round(lim(Math.hypot(x - X, y - Y) / k / K, 0.1, 1) * 100) }) });
    if (a.vidrio === 'anillo') l.push({ circulo: [X, Y, R * dentroAnillo(a)] }, { circulo: [X, Y, R] }, cuadro(X + R, Y, 1));
    else if (a.vidrio === 'fantasma') { const g = en(1, 0, menor * 0.44 * Math.max(0.15, a.fuerzaVidrio / 100)); l.push({ linea: [X, Y, ...g] }, { x: g[0], y: g[1], tipo: 'giro', mueve: (x, y) => ({ giroVidrio: giroEn(X, Y)(x, y), fuerzaVidrio: Math.round(lim(Math.hypot(x - X, y - Y) / menor / 0.44) * 100) }) }); }
    else if (a.vidrio === 'repite') { const L = Math.hypot(m.w, m.h), s = en(ANCHO_REPITE, 0), g = en(0, -1, menor * 0.16); for (const q of a.dosLados ? [-0.5, 0.5] : [0]) { const [dx, dy] = [en(q * ANCHO_REPITE, 0)[0] - X, en(q * ANCHO_REPITE, 0)[1] - Y], i = en(0, -1, L), f = en(0, 1, L); l.push({ linea: [i[0] + dx, i[1] + dy, f[0] + dx, f[1] + dy] }); } l.push(cuadro(s[0], s[1], ANCHO_REPITE), { x: g[0], y: g[1], tipo: 'giro', mueve: (x, y) => ({ giroVidrio: giroEn(X, Y, 90)(x, y) }) }); }
    else if (a.vidrio === 'reflejo') { const L = Math.hypot(m.w, m.h), g = en(1, 0, menor * 0.16); l.push({ linea: [...en(0, -1, L), ...en(0, 1, L)] }, { x: g[0], y: g[1], tipo: 'giro', mueve: (x, y) => ({ giroVidrio: giroEn(X, Y)(x, y) }) }); }
    else {
      if (a.vidrio === 'caleido') l.push({ poligono: caleido(a.corteVidrio, mesaDe(a)).at(-1).map(([x, y]) => en(x, y)) }); else if (a.corteVidrio === 'cuna') l.push({ linea: [...en(0, -4), ...en(0, 4)] }); else for (const p of facetas(a.corteVidrio, mesaDe(a))) l.push({ poligono: p.map(([x, y]) => en(x, y)) });
      const g = en(0, -1.12);
      l.push({ x: g[0], y: g[1], tipo: 'giro', mueve: (x, y) => ({ giroVidrio: giroEn(X, Y, 90)(x, y) }) }, cuadro(...en(0.75, 0.75), 0.75 * Math.SQRT2));
    }
    const limpio = a.centroPrisma > 0 && ['cristal', 'fantasma'].includes(a.vidrio); if (limpio) { const [cx, cy] = a.centroVidrio ?? [0.5, 0.5]; l.push({ circulo: [cx * m.w, cy * m.h, (a.centroPrisma / 100) * 0.78 * menor] }); if (a.vidrio === 'fantasma') l.push({ x: cx * m.w, y: cy * m.h, tipo: 'rombo', mueve: (x, y) => ({ centroVidrio: uv(x, y) }), vuelve: { centroVidrio: null } }); }
    if (a.vidrio !== 'fantasma') l.push({ x: X, y: Y, tipo: 'rombo', mueve: (x, y) => ({ centroVidrio: uv(x, y) }), vuelve: { centroVidrio: { reflejo: [0.68, 0.5], repite: [0.6, 0.5] }[a.vidrio] ?? null, giroVidrio: 0 } });
  }
  if (sub === 'prisma' && a.arcoiris > 0) {
    const [u, v] = a.centroArco ?? CENTRO_ARCO, X = u * m.w, Y = v * m.h, t = rad(a.giroArco), L = menor * largoArco(a.largoArco), x1 = X + Math.cos(t) * L, y1 = Y + Math.sin(t) * L;
    l.push(a.tipoArco === 'destellos' ? { circulo: [X, Y, L] } : { linea: [X, Y, x1, y1] }, { x: x1, y: y1, tipo: 'giro', mueve: (x, y) => ({ giroArco: giroEn(X, Y)(x, y), largoArco: Math.round(lim((Math.hypot(x - X, y - Y) / menor - largoArco(0)) / (largoArco(1) - largoArco(0)), 0, 100)) }) }, { x: X, y: Y, tipo: 'rombo', mueve: (x, y) => ({ centroArco: uv(x, y) }), vuelve: { centroArco: null, giroArco: -25 } });
  }
  if (sub === 'luz' && a.reluz) a.reluz.luces.forEach((q, i) => {
    const [x, y] = aFotoDe(q.x, q.y); l.push({ x, y, tipo: 'luz', color: q.c, n: i + 1, viva: i === luzElegida, apagada: q.apagada, barra: q.barra && [(q.ang ?? 0) + (a.giro ?? 0) * 90, ((q.largo ?? 40) / 100) * 0.6], luz: i, mueve: (X, Y) => { const [u, v] = aArchivoDe(X, Y); return { reluz: { ...a.reluz, luces: a.reluz.luces.map((z, k) => (k === i ? { ...z, x: +lim(u, -0.25, 1.25).toFixed(4), y: +lim(v, -0.25, 1.25).toFixed(4) } : z)) } }; } });
  });
  return l;
}
/** `P(x, y)` lleva de la foto encuadrada a la pantalla; `z` es el zoom. */
export function pintarAsas(c, l, P, z) {
  const d = dpr(), doble = (f) => { for (const [col, g] of [['rgba(0,0,0,.6)', 3.4], ['#fff', 1.5]]) { c.strokeStyle = col; c.lineWidth = g * d; f(); c.stroke(); } };
  for (const q of l) {
    if (q.circulo) { const [x, y] = P(q.circulo[0], q.circulo[1]); doble(() => { c.beginPath(); c.arc(x, y, q.circulo[2] * z, 0, TAU); }); continue; }
    if (q.linea) { const a = P(q.linea[0], q.linea[1]), b = P(q.linea[2], q.linea[3]); doble(() => { c.beginPath(); c.moveTo(...a); c.lineTo(...b); }); continue; }
    if (q.poligono) { c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = d; c.beginPath(); for (const p of q.poligono) c.lineTo(...P(...p)); c.closePath(); c.stroke(); continue; }
    const [x, y] = P(q.x, q.y), r = 6.5 * d; c.save(); c.translate(x, y); c.shadowColor = '#000a'; c.shadowBlur = 5 * d;
    if (q.tipo === 'luz') {
      if (q.barra) { const L = q.barra[1] * q.largoPx * z, t = rad(q.barra[0]); c.strokeStyle = q.color; c.lineWidth = 4 * d; c.lineCap = 'round'; c.beginPath(); c.moveTo(-Math.cos(t) * L, -Math.sin(t) * L); c.lineTo(Math.cos(t) * L, Math.sin(t) * L); c.stroke(); }
      c.globalAlpha = q.apagada ? 0.45 : 1; c.fillStyle = q.color; c.beginPath(); c.arc(0, 0, 11 * d, 0, TAU); c.fill(); c.shadowBlur = 0; c.strokeStyle = q.viva ? '#fff' : '#222'; c.lineWidth = (q.viva ? 3 : 1.5) * d; c.stroke(); c.fillStyle = '#111'; c.font = `600 ${11 * d}px "Segoe UI"`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(q.n, 0, 0.5 * d);
    } else { c.fillStyle = '#fff'; c.beginPath(); if (q.tipo === 'rombo') { c.moveTo(0, -r * 1.25); c.lineTo(r * 1.25, 0); c.lineTo(0, r * 1.25); c.lineTo(-r * 1.25, 0); c.closePath(); } else if (q.tipo === 'cuadro') c.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7); else c.arc(0, 0, r, 0, TAU); c.fill(); if (q.tipo === 'giro') { c.shadowBlur = 0; c.fillStyle = '#333'; c.beginPath(); c.arc(0, 0, r * 0.45, 0, TAU); c.fill(); } }
    c.restore();
  }
}
export { VIDRIOS };
