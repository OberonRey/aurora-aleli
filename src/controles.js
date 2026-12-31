import { AJUSTES } from './motor/motor.js';

const signo = (v, d = 0) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d).replace('.', ',')}`;
const llano = (v) => String(Math.round(v));
const pct = (id, nombre, max, extra) => ({ id, nombre, min: 0, max, paso: 1, texto: llano, ...extra });
const bi = (id, nombre, extra) => ({ id, nombre, min: -100, max: 100, paso: 1, texto: (v) => signo(v), ...extra });
const ev = (id, nombre, ayuda) => ({ id, nombre, ayuda, min: -3, max: 3, paso: 0.05, texto: (v) => signo(v, 2) });

const SECCIONES = [
  { titulo: 'Luz', controles: [
    ev('exposicion', 'Exposición', 'Luz que recibe la película, en pasos de cámara'),
    bi('contraste', 'Contraste'),
    ev('copia', 'Brillo de copia', 'Aclara u oscurece la copia sin cambiar cómo se expuso la película'),
  ] },
  { titulo: 'Color', controles: [
    bi('temperatura', 'Temperatura', { pista: 'linear-gradient(to right, #5b83b5, #777, #c1914f)' }),
    bi('tinte', 'Tinte', { pista: 'linear-gradient(to right, #5f9a63, #777, #a866a0)' }),
    bi('saturacion', 'Saturación'),
  ] },
  { titulo: 'Película', controles: [
    pct('intensidad', 'Intensidad', 100, { soloPelicula: true }),
    pct('grano', 'Grano', 200, { soloPelicula: true, ayuda: '100 es el grano natural de la película elegida' }),
    pct('halo', 'Halo de luz', 300, { soloPelicula: true, ayuda: 'Halation. 100 es el natural de la película elegida' }),
  ], finos: [
    pct('tamGrano', 'Tamaño del grano', 250, { min: 50, soloPelicula: true }),
    pct('radioHalo', 'Extensión del halo', 200, { min: 25, soloPelicula: true }),
  ] },
];

/** Construye los controles. `mover` se llama al arrastrar; `soltar`, al terminar el cambio. */
export function crearControles(raiz, { mover, soltar }) {
  const lista = [];

  function crear(def, padre) {
    const { id, min, max, paso, texto } = def, inicial = AJUSTES[id];
    const caja = document.createElement('div');
    caja.className = `control${def.pista ? ' color' : ''}`;
    if (def.ayuda) caja.title = def.ayuda;
    const rotulo = Object.assign(document.createElement('label'), { htmlFor: `c-${id}`, textContent: def.nombre });
    const numero = Object.assign(document.createElement('input'), { type: 'text', inputMode: 'decimal', spellcheck: false });
    numero.setAttribute('aria-label', `${def.nombre}, valor`);
    const barra = Object.assign(document.createElement('input'), { type: 'range', id: `c-${id}`, min, max, step: paso });
    if (def.pista) barra.style.setProperty('--pista', def.pista);
    caja.append(rotulo, numero, barra);
    padre.append(caja);

    const poner = (v) => {
      barra.value = v;
      if (document.activeElement !== numero) numero.value = texto(v);
      barra.setAttribute('aria-valuetext', texto(v));
      const en = (x) => ((x - min) / (max - min)) * 100;
      const cero = min < 0 ? 0 : min;
      barra.style.setProperty('--de', `${Math.min(en(v), en(cero))}%`);
      barra.style.setProperty('--a', `${Math.max(en(v), en(cero))}%`);
      caja.classList.toggle('tocado', v !== inicial);
    };
    const fijar = (v) => { poner(v); mover(id, v); soltar(); };

    barra.addEventListener('input', () => { poner(+barra.value); mover(id, +barra.value); });
    barra.addEventListener('change', soltar);
    for (const el of [barra, rotulo]) el.addEventListener('dblclick', (e) => { e.preventDefault(); fijar(inicial); });
    numero.addEventListener('focus', () => numero.select());
    numero.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') numero.blur();
      if (e.key === 'Escape') { numero.value = ''; numero.blur(); }
      e.stopPropagation();
    });
    numero.addEventListener('blur', () => {
      const v = parseFloat(numero.value.replace('−', '-').replace(',', '.'));
      if (Number.isFinite(v) && numero.value !== texto(+barra.value)) {
        fijar(+(Math.round(Math.min(max, Math.max(min, v)) / paso) * paso).toFixed(2));
      } else poner(+barra.value);
    });
    lista.push({ id, poner, activar(si) {
      if (!def.soloPelicula) return;
      barra.disabled = numero.disabled = !si;
      caja.classList.toggle('inactivo', !si);
    } });
  }

  for (const s of SECCIONES) {
    const sec = Object.assign(document.createElement('section'), { className: 'seccion' });
    sec.append(Object.assign(document.createElement('h3'), { textContent: s.titulo }));
    s.controles.forEach((c) => crear(c, sec));
    if (s.finos) {
      const mas = document.createElement('details');
      mas.append(Object.assign(document.createElement('summary'), { textContent: 'Ajuste fino' }));
      s.finos.forEach((c) => crear(c, mas));
      sec.append(mas);
    }
    raiz.append(sec);
  }
  return (ajustes, conPelicula) => lista.forEach((c) => { c.poner(ajustes[c.id]); c.activar(conPelicula); });
}
