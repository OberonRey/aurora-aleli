// La burbuja de ayuda: se le pregunta con palabras propias, contesta con los pasos y lleva al sitio.
import { PESTANAS, SUBS, el, icono } from '../controles.js';
import { RESPUESTAS, SUGERENCIAS, deControles } from './respuestas.js';
import { indice, llano } from './buscar.js';

const HOJAS = { pelicula: 'Película', luz: 'Luz', color: 'Color', zonas: 'Zonas', efectos: 'Efectos', encuadre: 'Encuadre', retrato: 'Retrato', marco: 'Marco' };
const SALAS = { biblioteca: 'biblioteca', revelar: 'revelar foto', video: 'video', referencias: 'referencias', tablero: 'tablero', publicacion: 'publicacion crear', collage: 'collage crear', mockups: 'mockups crear', libro: 'libro crear', calendario: 'calendario' };
const DUDA = 0.36, NADA = 0.17;
const visible = (e) => e.getClientRects().length > 0;
/** El control que se ve ahora con ese texto, ese título o esa indicación. */
function conTexto(t, raiz, que = 'button, summary, label, h2, h3, input, select, .opciones > span') {
  const l = [...raiz.querySelectorAll(que)].filter(visible), dice = (e) => [e.textContent.trim(), e.querySelector('b')?.textContent, e.title, e.ariaLabel, e.placeholder];
  return l.find((e) => dice(e).includes(t)) ?? l.find((e) => dice(e).some((x) => x?.startsWith(`${t} (`)));
}

/** `ir(sala)`, `sala()`, `llevarA(hoja, sub, seccion)`, `preferencias(apartado)` y `avisar`. */
export function crearAyuda(boton, { ir, sala, llevarA, preferencias, avisar }) {
  const todas = [...RESPUESTAS, ...deControles(PESTANAS, HOJAS, Object.fromEntries(Object.entries(SUBS.efectos).map(([k, [n]]) => [k, n])))], busca = indice(todas, SALAS), de = (t) => RESPUESTAS.find((r) => r.pregunta === t);
  const b = (t, f, x = {}) => el('button', { type: 'button', className: 'boton borde', textContent: t, onclick: f, ...x });
  const charla = el('div', { className: 'charla' }), escribe = el('input', { className: 'campo', maxLength: 200, placeholder: 'Por ejemplo: ¿cómo quito el ruido?', autocomplete: 'off', spellcheck: false }), cabeza = el('header', {}, el('h2', { textContent: 'Ayuda' }), b('Empezar de nuevo', () => limpia(), { className: 'boton' }), b('', () => cierra(), { className: 'boton icono', title: 'Cerrar (Esc)', ariaLabel: 'Cerrar la ayuda' }));
  cabeza.lastChild.append(icono('M5 5l10 10M15 5 5 15')); charla.setAttribute('role', 'log'); escribe.setAttribute('aria-label', 'Tu pregunta');
  const forma = el('form', { onsubmit: (e) => { e.preventDefault(); const t = escribe.value.trim(); if (t) { escribe.value = ''; pregunta(t); } } }, escribe, el('button', { type: 'submit', className: 'boton principal', textContent: 'Preguntar' })), caja = el('section', { className: 'burbuja', hidden: true }, cabeza, charla, forma);
  caja.setAttribute('role', 'dialog'); caja.setAttribute('aria-label', 'Ayuda'); document.body.append(caja); let previa = '';

  const dice = (quien, ...x) => { const m = el('div', { className: `mensaje ${quien}` }, ...x); charla.append(m); charla.scrollTop = quien === 'mio' ? charla.scrollHeight : Math.max(0, m.offsetTop - 44); return m; };
  const ofrece = (titulo, l) => (l.length ? el('div', { className: 'otras' }, el('p', { textContent: titulo }), ...l.map((r) => b(r.pregunta, () => { dice('mio', r.pregunta); responde(r); }))) : null);
  function responde(r, otras = []) {
    previa = r.pregunta; const ve = r.ve && (r.ve.pref || r.ve.mira || r.ve.hoja || (r.ve.sala && r.ve.sala !== sala()));
    dice('suyo', el('h3', { textContent: r.pregunta }), r.pasos.length > 1 ? el('ol', {}, ...r.pasos.map((t) => el('li', { textContent: t }))) : el('p', { textContent: r.pasos[0] }), r.nota ? el('p', { className: 'nota', textContent: r.nota }) : null, ve ? b('Llévame ahí', () => lleva(r.ve).catch((e) => avisar(String(e?.message ?? e)))) : null, ofrece('También puede servirte', otras));
  }
  function pregunta(t) {
    dice('mio', t); const n = llano(t);
    if (/^(hola|buenas|buenos dias|hey)( \w+)?$/.test(n)) return dice('suyo', el('p', { textContent: 'Hola. Dime qué quieres hacer y te explico dónde está.' })); if (/^(muchas )?gracias\b/.test(n)) return dice('suyo', el('p', { textContent: 'De nada.' }));
    const l = busca(t, { sala: sala(), previa }), [x] = l;
    if (!x || x.nota < NADA) return dice('suyo', el('p', { textContent: 'No sé responder a eso. Prueba con otras palabras, o con una de estas preguntas.' }), ofrece('En esta sala', deSala()));
    if (x.nota < DUDA) return dice('suyo', el('p', { textContent: 'No sé si te he entendido bien. ¿Es alguna de estas?' }), ofrece('', l.slice(0, 4).map((q) => q.r)));
    responde(x.r, l.slice(1).filter((q) => q.nota > x.nota * 0.72).slice(0, 3).map((q) => q.r));
  }
  const deSala = () => (SUGERENCIAS[sala()] ?? SUGERENCIAS.revelar).map(de).filter(Boolean);
  function limpia() { previa = ''; charla.replaceChildren(); dice('suyo', el('p', { textContent: '¿Qué quieres hacer? Escríbelo con tus palabras.' }), ofrece('Por ejemplo', deSala())); if (!caja.hidden) escribe.focus(); }

  // ---- Llevar al sitio ----
  let reloj;
  const espera = async (f) => { for (let i = 0; i < 25; i++) { const e = f(); if (e) return e; await new Promise((s) => setTimeout(s, 80)); } return null; };
  async function lleva(ve) {
    if (ve.pref) return preferencias(ve.pref); if (ve.sala) await ir(ve.sala);
    if (ve.sala === 'revelar' && !ve.libre && document.body.classList.contains('vacia')) { avisar('Abre antes una foto y vuelve a pulsar «Llévame ahí».'); ve = { sala: 'revelar', mira: 'Abrir foto' }; }
    if (ve.hoja) llevarA(ve.hoja, ve.sub, ve.seccion); if (ve.exporta && document.getElementById('salida').hidden) document.getElementById('exportar').click();
    for (const t of ve.abre ?? []) { const e = await espera(() => conTexto(t, document.body, `#sala-${ve.sala} :is(button, summary), #salida summary`)); if (e?.tagName === 'SUMMARY') e.parentNode.open = true; else e?.click(); }
    if (!ve.mira) return; const zona = () => (ve.exporta ? document.getElementById('salida') : ve.hoja && !ve.abre ? document.getElementById(`hoja-${ve.hoja}`) : document.body), busco = (t) => t && [zona(), document.body].map((z) => conTexto(t, z)).find((e) => e && !caja.contains(e));
    const e = await espera(() => busco(ve.mira) ?? busco(ve.mira2)); if (!e) return avisar(ve.falta ?? 'Ese control aparece cuando hay algo elegido en esta sala.'); const q = e.closest('.control, .casilla') ?? (e.parentNode.classList.contains('opciones') ? e.parentNode : e);
    q.scrollIntoView({ block: 'center' }); aparta(q.getBoundingClientRect()); document.querySelector('.senalado')?.classList.remove('senalado'); q.classList.add('senalado'); clearTimeout(reloj); reloj = setTimeout(() => q.classList.remove('senalado'), 4200);
  }
  /** Si la burbuja tapa lo que señala, se pasa al otro lado. */
  function aparta(r) { const c = caja.getBoundingClientRect(); if (r.right < c.left - 12 || r.left > c.right + 12 || r.bottom < c.top - 12 || r.top > c.bottom + 12) return; const libre = r.left + r.width / 2 > innerWidth / 2; pon(libre ? 16 : innerWidth - c.width - 16, c.top); }
  function pon(x, y) { caja.classList.add('movida'); caja.style.left = `${Math.max(8, Math.min(innerWidth - caja.offsetWidth - 8, x))}px`; caja.style.top = `${Math.max(8, Math.min(innerHeight - 60, y))}px`; caja.style.right = 'auto'; }
  let g = null; cabeza.addEventListener('pointerdown', (e) => { if (e.button || e.target.closest('button')) return; const c = caja.getBoundingClientRect(); g = [e.clientX - c.left, e.clientY - c.top]; cabeza.setPointerCapture(e.pointerId); }); cabeza.addEventListener('pointermove', (e) => { if (g) pon(e.clientX - g[0], e.clientY - g[1]); }); cabeza.addEventListener('lostpointercapture', () => { g = null; });
  addEventListener('resize', () => { if (caja.classList.contains('movida') && !caja.hidden) pon(caja.offsetLeft, caja.offsetTop); });

  // Mientras se escribe aquí, las teclas no mandan en la sala, y pulsar la burbuja no cierra el menú Exportar.
  caja.addEventListener('keydown', (e) => { if (e.key === 'F1' || (e.altKey && /^[1-7]$/.test(e.key))) return; e.stopPropagation(); if (e.key === 'Escape') cierra(); }); caja.addEventListener('pointerdown', (e) => e.stopPropagation());
  function cierra() { caja.hidden = true; boton.setAttribute('aria-expanded', false); caja.classList.remove('movida'); caja.removeAttribute('style'); boton.focus(); }
  function abre() { caja.hidden = false; boton.setAttribute('aria-expanded', true); if (charla.children.length < 2) limpia(); escribe.focus(); }
  return { alternar: () => (caja.hidden ? abre() : cierra()), medicion: { pregunta, lleva, busca, todas, caja } };
}
