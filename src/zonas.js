// Panel de zonas: crear, elegir y ajustar partes de la foto, y los tiradores que se mueven sobre ella.
import { AJUSTES_ZONA, MAX_ZONAS, TIPOS_ZONA } from './motor/locales.js';
import { deslizador, el, icono, opciones, signo } from './controles.js';

const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), r4 = (v) => +v.toFixed(4);
const ICONOS = {
  pincel: 'M13.500 3.500c1.200-1.200 3-.2 3 1.200 0 .7-.3 1.200-.8 1.700L9.500 12 7.500 10zM7 10.700 9 12.700c0 2.500-2 3.800-5.500 3.800 1-1 .8-2.100 1-3.300.2-1.300 1.200-2.300 2.500-2.500',
  degradado: 'M3 4h14M3 7.500h14M3 11h14M3 14h9M3 16.500h4', circulo: 'M10 4.500c4 0 7 2.500 7 5.500s-3 5.500-7 5.500-7-2.500-7-5.500 3-5.500 7-5.500M10 8v4M8 10h4',
  sujeto: 'M10 9.500a3 3 0 1 0 0-6 3 3 0 0 0 0 6M4 16.500c.6-3.300 3-5 6-5s5.400 1.700 6 5z', fondo: 'M3 3.500h14v13H3zM10 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4M6.500 16.500c.3-2.600 1.600-4 3.500-4s3.200 1.400 3.500 4',
  cielo: 'M6 14.500a3.200 3.200 0 0 1-.3-6.400 4.400 4.400 0 0 1 8.500-.6 3.500 3.500 0 0 1-.2 7z', objeto: 'M3 6V3h3M14 3h3v3M17 14v3h-3M6 17H3v-3M10 6.500v7M6.500 10h7',
  luz: 'M10 6.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M10 1.800v1.700M10 16.500v1.700M18.200 10h-1.700M3.500 10H1.800M15.800 4.200l-1.200 1.200M5.400 14.600l-1.200 1.200M15.800 15.800l-1.200-1.200M5.400 5.400 4.200 4.200',
  color: 'M10 2.500S4.800 8.300 4.800 12.200a5.200 5.200 0 0 0 10.400 0C15.200 8.300 10 2.500 10 2.500',
};
const AYUDA = {
  pincel: 'Pinta a mano la parte que quieras', degradado: 'De más a menos en línea recta: cielos, suelos, laterales', circulo: 'Un óvalo de bordes suaves: una cara, una esquina',
  sujeto: 'La persona o lo principal de la foto', fondo: 'Todo menos el sujeto', cielo: 'El cielo, si lo hay', objeto: 'Lo que toques con un clic', luz: 'Solo lo claro, lo medio o lo oscuro', color: 'Lo que tenga el color que toques',
};
const CON_AJUSTE = [
  ['exp', 'Exposición', { min: -4, max: 4, paso: 0.05, texto: (v) => signo(v, 2) }], ['con', 'Contraste'], ['luc', 'Luces'], ['som', 'Sombras'],
  ['tem', 'Temperatura', { pista: 'linear-gradient(to right, #5b83b5, #777, #c1914f)' }], ['tin', 'Tinte', { pista: 'linear-gradient(to right, #5f9a63, #777, #a866a0)' }], ['sat', 'Saturación'],
  ['nit', 'Nitidez', { ayuda: 'Se suma a la nitidez de toda la foto. Negativo la quita en esta zona' }], ['tex', 'Textura'], ['cla', 'Claridad'], ['neb', 'Quitar neblina'],
];
export const trazosDe = (id) => `z:${id}`;
/** Quita la zona `id` y lo que se pintó en ella. */
export const sinZona = (a, id) => { const z = (a.zonas ?? []).filter((q) => q.id !== id), t = (a.trazos ?? []).filter((q) => q.z !== trazosDe(id)); return { zonas: z.length ? z : null, trazos: t.length ? t : null }; };
const aMano = (z) => ['pincel', 'objeto'].includes(z.tipo);
/** Al pegar un revelado: lo pintado a mano es de cada foto y se queda donde está; lo demás viene de la copiada. */
export const juntarZonas = (suyas, copiadas) => { const l = [...(suyas ?? []).filter(aMano), ...(copiadas ?? []).filter((z) => !aMano(z))].slice(0, MAX_ZONAS); return l.length ? l : null; };
/** Nombre de cada zona; las que se repiten llevan número. */
export const nombresDe = (l) => l.map((z, i) => { const n = TIPOS_ZONA[z.tipo]?.nombre ?? 'Zona', iguales = l.filter((q) => q.tipo === z.tipo); return iguales.length > 1 ? `${n} ${iguales.indexOf(l[i]) + 1}` : n; });
/** Óvalo con el mismo aspecto en pantalla sea cual sea la forma de la foto: los radios van en partes del lado largo. */
export function nueva(tipo, id, { w, h }, giro = 0) {
  const z = { id, tipo, v: {} }, L = Math.max(w, h);
  // «Arriba» según se ve la foto, no según la guardó la cámara.
  if (tipo === 'degradado') z.g = [[0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 1, 0.5, 0.5], [1, 0.5, 0.5, 0.5]][giro % 4];
  if (tipo === 'circulo') { const r = 0.22 * (Math.min(w, h) / L) * 1.2; z.g = [0.5, 0.5, r4(r), r4(r), 0]; z.borde = 60; }
  if (tipo === 'luz') z.rango = [60, 100, 30];
  if (tipo === 'color') z.tol = 35;
  return z;
}

/** Tiradores de la zona elegida, en píxeles de la foto encuadrada. */
export function asasZona(a, id, { aFotoDe, aArchivoDe, tam: { w, h } }) {
  const z = (a.zonas ?? []).find((q) => q.id === id); if (!z?.g || z.oculta) return [];
  const con = (g) => ({ zonas: a.zonas.map((q) => (q === z ? { ...z, g: g.map(r4) } : q)) }), g = z.g, L = Math.max(w, h);
  if (z.tipo === 'degradado') {
    const A = aFotoDe(g[0], g[1]), B = aFotoDe(g[2], g[3]), M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], d = [B[0] - A[0], B[1] - A[1]], k = 1e4 / Math.max(1, Math.hypot(...d)), n = [-d[1] * k, d[0] * k];
    const raya = (p) => ({ linea: [p[0] - n[0], p[1] - n[1], p[0] + n[0], p[1] + n[1]] });
    return [raya(A), raya(B), { linea: [...A, ...B] },
      { x: A[0], y: A[1], tipo: 'cuadro', mueve: (x, y) => con([...aArchivoDe(x, y), g[2], g[3]]) }, { x: B[0], y: B[1], tipo: 'punto', mueve: (x, y) => con([g[0], g[1], ...aArchivoDe(x, y)]) },
      { x: M[0], y: M[1], tipo: 'rombo', mueve: (x, y) => { const p = aArchivoDe(A[0] + x - M[0], A[1] + y - M[1]), q = aArchivoDe(B[0] + x - M[0], B[1] + y - M[1]); return con([...p, ...q]); } }];
  }
  if (z.tipo === 'circulo') {
    const t = ((g[4] ?? 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), en = (x, y) => aFotoDe(g[0] + ((x * c - y * s) * L) / w, g[1] + ((x * s + y * c) * L) / h);
    const lejos = (x, y) => { const [u, v] = aArchivoDe(x, y), X = ((u - g[0]) * w) / L, Y = ((v - g[1]) * h) / L; return [X * c + Y * s, Y * c - X * s, X, Y]; };
    const C = en(0, 0), D = en(g[2], 0), A = en(0, -g[3]), G = en(0, -g[3] * 1.18 - 0.02), anillo = (k) => ({ poligono: Array.from({ length: 64 }, (_, i) => en(Math.cos(i * 0.09817) * g[2] * k, Math.sin(i * 0.09817) * g[3] * k)) });
    return [anillo(1), anillo(1 - (z.borde ?? 60) / 100), { linea: [...A, ...G] },
      { x: G[0], y: G[1], tipo: 'giro', mueve: (x, y) => { const q = lejos(x, y); return con([g[0], g[1], g[2], g[3], ((((Math.atan2(q[3], q[2]) * 180) / Math.PI + 90 + 540) % 360) - 180)]); } },
      { x: D[0], y: D[1], tipo: 'punto', mueve: (x, y) => con([g[0], g[1], lim(Math.abs(lejos(x, y)[0]), 0.01, 2), g[3], g[4] ?? 0]) }, { x: A[0], y: A[1], tipo: 'punto', mueve: (x, y) => con([g[0], g[1], g[2], lim(Math.abs(lejos(x, y)[1]), 0.01, 2), g[4] ?? 0]) },
      { x: C[0], y: C[1], tipo: 'rombo', mueve: (x, y) => con([...aArchivoDe(x, y), g[2], g[3], g[4] ?? 0]) }];
  }
  return [];
}

/** `ctx`: { ajustes, mover, soltar, aplicar, cambiar, tomar, herramienta, boton, pincelTam, motor, pedir, avisar, puede } */
export function panelZonas(caja, ctx) {
  const { ajustes, mover, soltar, aplicar, boton, motor } = ctx, zonas = () => ajustes().zonas ?? [], z = () => zonas().find((q) => q.id === ctx.elegida);
  const cambia = (c) => mover('zonas', zonas().map((q) => (q.id === ctx.elegida ? { ...q, ...c } : q)));
  const pon = (k, v) => { if (ctx.viendo()) ctx.ver(false); const q = { ...z()?.v, [k]: v }; if (!v) delete q[k]; cambia({ v: q }); };
  const herra = (borra) => ({ tipo: z()?.tipo === 'objeto' ? 'objeto' : 'pincel', zona: trazosDe(ctx.elegida), borra });

  const reja = el('div', { className: 'reja-zonas' }), lista = el('div', { className: 'lista-zonas' }), nada = el('p', { className: 'nota', textContent: 'Elige qué parte de la foto quieres cambiar. Lo demás no se toca.' });
  const nuevas = Object.entries(TIPOS_ZONA).map(([tipo, t]) => { const b = el('button', { type: 'button', title: AYUDA[tipo], onclick: () => anadir(tipo) }, icono(ICONOS[tipo]), t.nombre); reja.append(b); return [tipo, b]; });
  function anadir(tipo) {
    if (!motor.foto) return; if (zonas().length >= MAX_ZONAS) return ctx.avisar(`Puedes tener hasta ${MAX_ZONAS} zonas en una foto.`);
    const id = Math.random().toString(36).slice(2, 7), q = nueva(tipo, id, motor.foto, ajustes().giro); ctx.elegida = id; ctx.tomar(null); ctx.ver(true); aplicar({ zonas: [...zonas(), q] });
    if (tipo === 'pincel' || tipo === 'objeto') ctx.tomar(herra(false)); if (tipo === 'color') ctx.tomar({ tipo: 'zona-punto' }); ctx.trasAnadir?.(tipo);
  }
  const elegir = (id) => { ctx.elegida = ctx.elegida === id ? '' : id; ctx.tomar(null); ctx.refrescar(); };
  const ojo = icono.bind(null, 'M2.500 10S5.200 5 10 5s7.500 5 7.500 5-2.700 5-7.500 5-7.500-5-7.500-5M10 12.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400');

  // ---- La zona elegida ----
  const uno = el('div', { className: 'zona-elegida' }), forma = el('div', { className: 'hueco' });
  const pinta = el('div', { className: 'fila' }), bMas = boton('Añadir pintando', () => ctx.tomar(herra(false))), bMenos = boton('Quitar pintando', () => ctx.tomar(herra(true))); pinta.append(bMas, bMenos);
  const tam = ctx.pincelTam(), toma = boton('Tomar de la foto', () => ctx.tomar({ tipo: 'zona-punto' })), muestra = el('span', { className: 'muestra-zona' }), filaToma = el('div', { className: 'fila' }, toma, muestra);
  const sl = (id, nombre, x, f) => deslizador({ id: `zona-${id}`, nombre, min: 0, max: 100, ...x }, f, soltar);
  const rango = (i, v) => { const r = [...(z()?.rango ?? [0, 100, 30])]; r[i] = v; if (i === 0) r[1] = Math.max(r[1], v); if (i === 1) r[0] = Math.min(r[0], v); cambia({ rango: r }); };
  const tol = sl('tol', 'Parecido', { inicial: 35, ayuda: 'Hacia la derecha entran más tonos' }, (v) => cambia({ tol: v })), borde = sl('borde', 'Borde suave', { inicial: 60 }, (v) => cambia({ borde: v }));
  const desde = sl('desde', 'Desde', { ayuda: '0 es negro' }, (v) => rango(0, v)), hasta = sl('hasta', 'Hasta', { inicial: 100, ayuda: '100 es blanco' }, (v) => rango(1, v)), paso = sl('paso', 'Transición', { inicial: 30, min: 1 }, (v) => rango(2, v));
  const limita = el('input', { type: 'checkbox', onchange: () => { cambia({ rango: limita.checked ? [0, 50, 30] : undefined }); soltar(); } }), filaLimita = el('label', { className: 'casilla', title: 'Dentro de la zona, cambia solo lo claro o lo oscuro' }, limita, 'Limitar por luz');
  const reves = el('input', { type: 'checkbox', onchange: () => { cambia({ reves: reves.checked || undefined }); soltar(); } }), ver = el('input', { type: 'checkbox', checked: true, onchange: () => ctx.ver(ver.checked) });
  const casillas = el('div', { className: 'fila' }, el('label', { className: 'casilla' }, ver, 'Ver la zona (O)'), el('label', { className: 'casilla' }, reves, 'Al revés'));
  forma.append(casillas, pinta, tam.caja, filaToma, tol.caja, borde.caja, filaLimita, desde.caja, hasta.caja, paso.caja);
  const barras = CON_AJUSTE.map(([k, n, x]) => { const d = deslizador({ id: `zona-${k}`, nombre: n, min: -100, max: 100, texto: (v) => signo(v), ...x }, (v) => pon(k, v), soltar); return [k, d]; });
  const fuerza = sl('fuerza', 'Cantidad', { inicial: 100, ayuda: 'Sube o baja todos los cambios de esta zona a la vez' }, (v) => cambia({ fuerza: v }));
  uno.append(forma, el('h4', { textContent: 'Cambios en esta zona' }), ...barras.map(([, d]) => d.caja), fuerza.caja, el('div', { className: 'fila' }, boton('Duplicar', () => {
    const q = z(); if (!q) return; if (zonas().length >= MAX_ZONAS) return ctx.avisar(`Puedes tener hasta ${MAX_ZONAS} zonas en una foto.`); const id = Math.random().toString(36).slice(2, 7), t = (ajustes().trazos ?? []).filter((x) => x.z === trazosDe(q.id)).map((x) => ({ ...x, z: trazosDe(id) }));
    ctx.elegida = id; ctx.tomar(null); aplicar({ zonas: [...zonas(), { ...structuredClone(q), id }], ...(t.length ? { trazos: [...ajustes().trazos, ...t] } : {}) });
  }), boton('Quitar cambios', () => aplicar({ zonas: zonas().map((q) => (q.id === ctx.elegida ? { ...q, v: {}, fuerza: undefined } : q)) }))));
  caja.append(reja, nada, lista, uno);

  let clave = '';
  return (a) => {
    const l = a.zonas ?? [], q = l.find((x) => x.id === ctx.elegida), h = ctx.herramienta(), tope = l.length >= MAX_ZONAS;
    for (const [tipo, b] of nuevas) { b.hidden = tipo === 'objeto' && !ctx.puede('objeto'); b.disabled = tope; }
    nada.hidden = !!l.length; uno.hidden = !q;
    const k = JSON.stringify([l.map((x) => [x.id, x.tipo, x.oculta, Object.keys(x.v ?? {}).length]), ctx.elegida]);
    if (k !== clave) {
      clave = k; const foco = lista.contains(document.activeElement) ? document.activeElement.dataset.clave : null, nombres = nombresDe(l);
      lista.replaceChildren(...l.map((x, i) => {
        const b = el('button', { type: 'button', className: 'nombre-zona', onclick: () => elegir(x.id) }, icono(ICONOS[x.tipo] ?? ICONOS.pincel), el('span', { textContent: nombres[i] }), el('small', { textContent: Object.keys(x.v ?? {}).length ? '' : 'sin cambios' })); b.setAttribute('aria-pressed', x.id === ctx.elegida); b.dataset.clave = `n${x.id}`;
        const o = el('button', { type: 'button', className: 'accion-zona', title: x.oculta ? `Mostrar ${nombres[i]}` : `Ocultar ${nombres[i]}`, onclick: () => aplicar({ zonas: zonas().map((y) => (y.id === x.id ? { ...y, oculta: x.oculta ? undefined : 1 } : y)) }) }, ojo()); o.setAttribute('aria-pressed', !x.oculta); o.setAttribute('aria-label', o.title); o.dataset.clave = `o${x.id}`;
        const f = el('button', { type: 'button', className: 'accion-zona', title: `Eliminar ${nombres[i]}`, textContent: '×', onclick: () => { if (ctx.elegida === x.id) { ctx.elegida = ''; ctx.tomar(null); } aplicar(sinZona(ajustes(), x.id)); } }); f.setAttribute('aria-label', f.title);
        return el('div', { className: `fila-zona${x.oculta ? ' oculta-zona' : ''}` }, b, o, f);
      }));
      if (foco) lista.querySelector(`[data-clave="${foco}"]`)?.focus();
    }
    if (!q) return;
    const de = (t) => q.tipo === t, rg = de('luz') || !!q.rango;
    bMas.textContent = de('objeto') ? 'Añadir con un clic' : 'Añadir pintando'; bMenos.textContent = de('objeto') ? 'Quitar con un clic' : 'Quitar pintando';
    for (const [b, borra] of [[bMas, false], [bMenos, true]]) b.setAttribute('aria-pressed', h?.zona === trazosDe(q.id) && !!h.borra === borra);
    toma.setAttribute('aria-pressed', h?.tipo === 'zona-punto'); tam.caja.hidden = de('objeto') || h?.tipo !== 'pincel'; filaToma.hidden = !(de('luz') || de('color')); tol.caja.hidden = !de('color'); borde.caja.hidden = !de('circulo');
    muestra.hidden = !de('color') || !q.ref; if (q.ref) muestra.style.background = `oklab(0.7 ${q.ref[0]} ${q.ref[1]})`;
    filaLimita.hidden = de('luz') || de('color'); limita.checked = !!q.rango; for (const d of [desde, hasta, paso]) d.caja.hidden = !rg || de('color');
    const r = q.rango ?? [0, 100, 30]; desde.poner(r[0]); hasta.poner(r[1]); paso.poner(r[2]); tol.poner(q.tol ?? 35); borde.poner(q.borde ?? 60); reves.checked = !!q.reves; ver.checked = ctx.viendo(); tam.poner(ctx.tam());
    for (const [x, d] of barras) d.poner(q.v?.[x] ?? AJUSTES_ZONA[x]); fuerza.poner(q.fuerza ?? 100);
  };
}
