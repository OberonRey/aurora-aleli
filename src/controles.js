// Controles del panel. Cada uno edita un campo de los ajustes de la foto.
import { AJUSTES, EFECTOS } from './motor/motor.js';
import { MARCOS } from './motor/marco.js';

const signo = (v, d = 0) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d).replace('.', ',')}`;
const llano = (v) => String(Math.round(v));
const pct = (id, nombre, max, extra) => ({ id, nombre, min: 0, max, paso: 1, texto: llano, ...extra });
const bi = (id, nombre, extra) => ({ id, nombre, min: -100, max: 100, paso: 1, texto: (v) => signo(v), ...extra });
const ev = (id, nombre, ayuda) => ({ id, nombre, ayuda, min: -3, max: 3, paso: 0.05, texto: (v) => signo(v, 2) });
const grados = (v) => `${signo(v, 1)}°`;
const lista = (id, nombre, opciones, extra) => ({ id, nombre, opciones, ...extra });
const hueco = (id) => ({ hueco: id });
const nombres = (o, ...claves) => Object.entries(o).filter(([k]) => !claves.length || claves.includes(k)).map(([k, v]) => [k, v.nombre]);

export const PESTANAS = {
  pelicula: [
    { titulo: 'Película', controles: [
      pct('intensidad', 'Intensidad', 100, { soloPelicula: true }),
      pct('grano', 'Grano', 200, { soloPelicula: true, ayuda: '100 es el grano natural de la película elegida' }),
      pct('halo', 'Halo de luz', 300, { soloPelicula: true, ayuda: 'Halation. 100 es el natural de la película elegida' }),
      ev('copia', 'Brillo de copia', 'Aclara u oscurece la copia sin cambiar cómo se expuso la película'),
    ], finos: [
      pct('tamGrano', 'Tamaño del grano', 250, { min: 50, soloPelicula: true }),
      pct('radioHalo', 'Extensión del halo', 200, { min: 25, soloPelicula: true }),
    ] },
    { titulo: 'Fugas de luz', controles: [
      pct('fuga', 'Cantidad', 100),
      lista('tipoFuga', 'Tipo', [['borde', 'Borde'], ['banda', 'Banda'], ['destello', 'Destello'], ['rollo', 'Fin de rollo']], { si: (a) => a.fuga > 0 }),
      { id: 'semillaFuga', boton: 'Probar otra forma', si: (a) => a.fuga > 0, cambia: (v) => (v % 997) + 1 },
    ] },
    { titulo: 'Película preexpuesta', controles: [
      pct('preexp', 'Cantidad', 100, { ayuda: 'Una luz tenue antes de la toma: levanta y tiñe las sombras' }),
      lista('tonoPre', 'Color', [['calido', 'Cálido'], ['magenta', 'Magenta'], ['frio', 'Frío'], ['neutro', 'Neutro']], { si: (a) => a.preexp > 0 }),
    ] },
  ],
  color: [
    { titulo: 'Luz', controles: [
      ev('exposicion', 'Exposición', 'Luz que recibe la película, en pasos de cámara'),
      bi('contraste', 'Contraste'), bi('luces', 'Luces'), bi('sombras', 'Sombras'),
      bi('vineta', 'Viñeta', { ayuda: 'Negativo oscurece las esquinas; positivo las aclara' }),
    ] },
    { titulo: 'Color', controles: [
      bi('temperatura', 'Temperatura', { pista: 'linear-gradient(to right, #5b83b5, #777, #c1914f)' }),
      bi('tinte', 'Tinte', { pista: 'linear-gradient(to right, #5f9a63, #777, #a866a0)' }),
      bi('saturacion', 'Saturación'),
    ] },
    { titulo: 'Curvas', controles: [hueco('curvas')] },
    { titulo: 'Ruedas de color', controles: [hueco('ruedas')] },
    { titulo: 'Mezcla por colores', controles: [hueco('mezcla')] },
    { titulo: 'Detalle', controles: [
      pct('ruidoLuz', 'Quitar grano digital', 100), pct('ruidoColor', 'Quitar manchas de color', 100), pct('nitidez', 'Nitidez', 100),
    ] },
  ],
  efectos: [
    { titulo: 'Filtros de lente', controles: [
      pct('estrella', 'Estrella', 100, { ayuda: 'Rayos en los focos de luz pequeños' }),
      lista('puntas', 'Puntas', [[2, '2'], [4, '4'], [6, '6'], [8, '8'], [16, 'Sol']], { si: (a) => a.estrella > 0 }),
      pct('largoEstrella', 'Largo de los rayos', 100, { si: (a) => a.estrella > 0 }),
      pct('giroEstrella', 'Giro', 90, { si: (a) => a.estrella > 0, texto: (v) => `${v}°` }),
      pct('niebla', 'Niebla', 100, { ayuda: 'Filtro difusor: las luces florecen y baja el contraste' }),
    ] },
    { titulo: 'Movimiento', controles: [
      pct('movimiento', 'Cantidad', 100, { ayuda: 'Exposición larga. Marca el sujeto para que quede nítido' }),
      lista('tipoMov', 'Tipo', [['lineal', 'Lineal'], ['zoom', 'Zoom'], ['giro', 'Giro']], { si: (a) => a.movimiento > 0 }),
      { id: 'anguloMov', nombre: 'Dirección', min: -90, max: 90, paso: 1, texto: (v) => `${signo(v)}°`, si: (a) => a.movimiento > 0 && a.tipoMov === 'lineal' },
    ] },
    { titulo: 'Sujeto que brilla', controles: [
      pct('resplandor', 'Cantidad', 100),
      lista('tonoResplandor', 'Luz', [['luna', 'Luna'], ['mar', 'Mar'], ['natural', 'Natural']], { si: (a) => a.resplandor > 0 }),
      hueco('sujeto'),
    ] },
    { titulo: 'Cámara antigua', controles: [
      lista('efecto', 'Aparato', nombres(EFECTOS)),
      pct('fuerzaEfecto', 'Intensidad', 100, { si: (a) => a.efecto }),
      { id: 'fechaEfecto', casilla: 'Fecha en la imagen', si: (a) => ['vhs', 'digicam'].includes(a.efecto) },
      { id: 'semillaFuga', boton: 'Cambiar defectos', si: (a) => ['vhs', 'super8'].includes(a.efecto), cambia: (v) => (v % 997) + 1 },
    ] },
  ],
  encuadre: [
    { titulo: 'Recorte', controles: [hueco('recorte')] },
    { titulo: 'Enderezar', controles: [
      { id: 'angulo', nombre: 'Ángulo', min: -45, max: 45, paso: 0.1, texto: grados, encuadra: true },
      bi('perspV', 'Perspectiva vertical', { encuadra: true }), bi('perspH', 'Perspectiva horizontal', { encuadra: true }),
    ] },
    { titulo: 'Lente', controles: [
      hueco('lente'),
      bi('distorsion', 'Distorsión', { ayuda: 'Positivo corrige líneas abombadas; negativo, hundidas', encuadra: true }),
      bi('aberracion', 'Bordes de color', { ayuda: 'Corrige el filo rojo y azul en las esquinas' }),
      bi('vinLente', 'Esquinas oscuras', { ayuda: 'Positivo aclara las esquinas que oscurece la lente' }),
    ] },
  ],
  retrato: [
    { titulo: 'Zonas', controles: [hueco('zonas')] },
    { titulo: 'Retoque', controles: [
      pct('piel', 'Limpiar piel', 100, { ayuda: 'Atenúa manchas y rojeces. Conserva poros y volumen' }),
      pct('ojos', 'Aclarar ojos', 100), pct('cejas', 'Definir cejas', 100), pct('labios', 'Color de labios', 100),
      { id: 'colorLabios', nombre: 'Tono', colores: ['#c98a84', '#b5485a', '#a11f33', '#7c2440', '#c4573f', '#8f5a4c'], si: (a) => a.labios > 0 },
    ] },
    { titulo: 'Manchas', controles: [hueco('manchas')] },
  ],
  marco: [
    { titulo: 'Marco', controles: [
      lista('marco', '', nombres(MARCOS), { columna: true }),
      pct('grosorMarco', 'Grosor', 250, { min: 30, si: (a) => ['escaneo', 'blanco', 'negro', 'sello'].includes(a.marco) }),
      { id: 'rotulo', nombre: 'Rótulo', escribe: 'Escribe en el marco', si: (a) => a.marco && a.marco !== 'escaneo' },
    ] },
    { titulo: 'Texto', controles: [hueco('textos')] },
  ],
};

const el = (tag, props = {}, ...hijos) => { const e = Object.assign(document.createElement(tag), props); e.append(...hijos.filter((h) => h != null)); return e; };
export { el, signo };

/** Un control deslizante suelto. `alMover(v)` mientras se arrastra, `alSoltar()` al terminar. */
export function deslizador(def, alMover, alSoltar) {
  const { id, min, max, paso = 1, texto = llano, inicial = AJUSTES[id] ?? 0 } = def;
  const caja = el('div', { className: `control${def.pista ? ' color' : ''}`, title: def.ayuda ?? '' });
  const rotulo = el('label', { htmlFor: `c-${id}`, textContent: def.nombre });
  const numero = el('input', { type: 'text', inputMode: 'decimal', spellcheck: false });
  numero.setAttribute('aria-label', `${def.nombre}, valor`);
  const barra = el('input', { type: 'range', id: `c-${id}`, min, max, step: paso });
  if (def.pista) barra.style.setProperty('--pista', def.pista);
  caja.append(rotulo, numero, barra);
  const poner = (v) => {
    barra.value = v;
    if (document.activeElement !== numero) numero.value = texto(v);
    barra.setAttribute('aria-valuetext', texto(v));
    const en = (x) => ((x - min) / (max - min)) * 100, cero = min < 0 ? 0 : min;
    barra.style.setProperty('--de', `${Math.min(en(v), en(cero))}%`);
    barra.style.setProperty('--a', `${Math.max(en(v), en(cero))}%`);
    caja.classList.toggle('tocado', v !== inicial);
  };
  const fijar = (v) => { poner(v); alMover(v); alSoltar(); };
  barra.addEventListener('input', () => { poner(+barra.value); alMover(+barra.value); });
  barra.addEventListener('change', alSoltar);
  for (const e of [barra, rotulo]) e.addEventListener('dblclick', (q) => { q.preventDefault(); fijar(inicial); });
  numero.addEventListener('focus', () => numero.select());
  numero.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') numero.blur();
    if (e.key === 'Escape') { numero.value = ''; numero.blur(); }
    e.stopPropagation();
  });
  numero.addEventListener('blur', () => {
    const v = parseFloat(numero.value.replace('−', '-').replace(',', '.'));
    if (Number.isFinite(v) && numero.value !== texto(+barra.value)) fijar(+(Math.round(Math.min(max, Math.max(min, v)) / paso) * paso).toFixed(2));
    else poner(+barra.value);
  });
  return { caja, poner, activar: (si) => { barra.disabled = numero.disabled = !si; caja.classList.toggle('inactivo', !si); } };
}

/** Grupo de opciones con una elegida. */
export function opciones(nombre, lista, elegir, columna) {
  const caja = el('div', { className: `opciones${columna ? ' columna' : ''}` });
  const grupo = el('div', { className: 'fichas' });
  grupo.setAttribute('role', 'radiogroup'); grupo.setAttribute('aria-label', nombre || 'Opciones');
  if (nombre) caja.append(el('span', { textContent: nombre }));
  const botones = lista.map(([v, t]) => {
    const b = el('button', { type: 'button', className: 'opcion', textContent: t, onclick: () => elegir(v) });
    b.setAttribute('role', 'radio'); grupo.append(b); return [v, b];
  });
  grupo.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
    e.preventDefault(); const i = botones.findIndex(([, b]) => b === document.activeElement), q = botones[(i + d + botones.length) % botones.length];
    q[1].focus(); elegir(q[0]);
  });
  caja.append(grupo);
  return { caja, poner: (v) => botones.forEach(([x, b], i) => { const si = x === v; b.setAttribute('aria-checked', si); b.tabIndex = si || (!i && !botones.some(([q]) => q === v)) ? 0 : -1; }) };
}

/**
 * Construye las pestañas del panel. `mover(id, v, encuadra)` cambia un valor; `soltar` cierra el cambio;
 * `huecos[nombre](caja)` rellena los controles propios de cada herramienta y puede devolver su `poner(ajustes)`.
 */
export function crearControles(raiz, { mover, soltar, huecos }) {
  const todos = [];
  const crear = (def, padre) => {
    if (def.hueco) {
      const caja = el('div', { className: 'hueco' }); padre.append(caja);
      const poner = huecos[def.hueco]?.(caja);
      return todos.push({ poner: (a) => poner?.(a) });
    }
    let c;
    const fijar = (v) => { mover(def.id, v, def.encuadra); soltar(); };
    if (def.opciones) c = opciones(def.nombre, def.opciones, fijar, def.columna);
    else if (def.boton) { let ultimo; const b = el('button', { type: 'button', className: 'boton borde', textContent: def.boton, onclick: () => fijar(def.cambia(ultimo)) }); c = { caja: b, poner: (v) => { ultimo = v; } }; }
    else if (def.casilla) { const q = el('input', { type: 'checkbox', onchange: () => fijar(q.checked) }); c = { caja: el('label', { className: 'casilla' }, q, def.casilla), poner: (v) => { q.checked = v; } }; }
    else if (def.colores) {
      const caja = el('div', { className: 'colores' }), libre = el('input', { type: 'color', title: 'Otro color', oninput: () => mover(def.id, libre.value), onchange: soltar });
      const b = def.colores.map((k) => { const x = el('button', { type: 'button', title: k, style: `background:${k}`, onclick: () => fijar(k) }); x.setAttribute('aria-label', `Tono ${k}`); return x; });
      caja.append(...b, libre); c = { caja, poner: (v) => { libre.value = v; b.forEach((x, i) => x.setAttribute('aria-pressed', def.colores[i] === v)); } };
    } else if (def.escribe) {
      const q = el('input', { type: 'text', className: 'campo', placeholder: def.escribe, maxLength: 80, oninput: () => mover(def.id, q.value), onchange: soltar });
      q.setAttribute('aria-label', def.nombre); q.addEventListener('keydown', (e) => e.stopPropagation());
      c = { caja: q, poner: (v) => { if (document.activeElement !== q) q.value = v; } };
    } else c = deslizador(def, (v) => mover(def.id, v, def.encuadra), soltar);
    padre.append(c.caja);
    todos.push({ poner(a, conPelicula) {
      c.poner(a[def.id]);
      if (def.si) c.caja.hidden = !def.si(a);
      if (def.soloPelicula) c.activar(conPelicula);
    } });
  };
  for (const [clave, secciones] of Object.entries(PESTANAS)) {
    const hoja = el('div', { className: 'hoja', id: `hoja-${clave}`, hidden: true }); hoja.setAttribute('role', 'tabpanel');
    for (const s of secciones) {
      const sec = el('section', { className: 'seccion' }, el('h3', { textContent: s.titulo }));
      s.controles.forEach((c) => crear(c, sec));
      if (s.finos) { const mas = el('details', {}, el('summary', { textContent: 'Ajuste fino' })); s.finos.forEach((c) => crear(c, mas)); sec.append(mas); }
      hoja.append(sec);
    }
    raiz.append(hoja);
  }
  return (ajustes, conPelicula) => todos.forEach((c) => c.poner(ajustes, conPelicula));
}
