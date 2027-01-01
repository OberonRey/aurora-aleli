// Capas: la primera es la foto revelada; cada una de las demás vuelve a revelar el resultado de la anterior.
// Los ajustes sueltos de la receta (`a.pelicula`, `a.vidrio`…) son siempre los de la capa elegida, `a.capa`:
// así los controles no necesitan saber de capas. Los de las demás esperan en `a.capas[i].aj`.
import { AJUSTES, activos } from './ajustes.js';

/** Cómo se junta una capa con lo de abajo. El orden es el del programa de la tarjeta gráfica. */
export const MODOS = [['normal', 'Normal'], ['aclarar', 'Aclarar'], ['oscurecer', 'Oscurecer'], ['trama', 'Trama (suma luz)'], ['multiplicar', 'Multiplicar'], ['superponer', 'Superponer'], ['suave', 'Luz suave'], ['color', 'Solo el color'], ['luz', 'Solo la luz']];
export const ZONAS_CAPA = [['todo', 'Toda la foto'], ['sujeto', 'Solo el sujeto'], ['fondo', 'Solo el fondo']];
export const MAX_CAPAS = 8;

/** Pertenece a la foto, no a una capa: el encuadre, los arreglos del archivo, las máscaras y lo que va encima. */
export const DE_FOTO = ['giro', 'voltear', 'angulo', 'perspV', 'perspH', 'aspecto', 'recorte', 'proporcion', 'lente', 'distorsion', 'aberracion', 'vinLente',
  'ruidoLuz', 'ruidoColor', 'ruidoIA', 'ruidoMedio', 'nitidez', 'radioNitidez', 'lisasNitidez', 'zonas',
  'piel', 'ojos', 'cejas', 'labios', 'colorLabios', 'caras', 'trazos', 'manchas',
  'marco', 'grosorMarco', 'rotulo', 'textos', 'formaSello', 'numSellos', 'tamSello', 'papelSello', 'centroSello', 'capas', 'capa'];
const ENCIMA = ['marco', 'grosorMarco', 'rotulo', 'textos', 'formaSello', 'numSellos', 'tamSello', 'papelSello', 'centroSello', 'trazos', 'capas', 'capa', 'proporcion', 'pausa'];
/** Lo que cada capa tiene por su cuenta. */
export const PROPIAS = Object.keys(AJUSTES).filter((k) => !DE_FOTO.includes(k));
const de = (l, a) => Object.fromEntries(l.map((k) => [k, a[k]]));
/** Una capa nueva no hace nada hasta que se le añade algo; tampoco trae grano al elegir película. */
const INICIO = [de(PROPIAS, AJUSTES), { ...de(PROPIAS, AJUSTES), pelicula: 'neutra', grano: 0 }];
/** En las capas de encima el archivo ya está encuadrado y arreglado. */
const YA_HECHO = de(DE_FOTO.slice(0, DE_FOTO.indexOf('marco')).filter((k) => k !== 'trazos'), AJUSTES);

export const inicio = (i) => INICIO[i ? 1 : 0];
const igual = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const suyos = (a, i) => Object.fromEntries(PROPIAS.filter((k) => a[k] !== undefined && !igual(a[k], inicio(i)[k])).map((k) => [k, a[k]]));
export const elegida = (a) => (a.capas?.length ? Math.min(Math.max(0, a.capa | 0), a.capas.length - 1) : 0);
/** Ajustes de la capa `i`, tal como los vería el motor sin lo de las demás. */
const ajustesDe = (a, i) => (i === elegida(a) ? a : { ...a, ...inicio(i), ...a.capas[i].aj });

/** Capas que se ven, de abajo arriba: { id, a, op, modo, zona, clave }. Siempre hay al menos una, la foto. */
export function pila(a) {
  if (!a.capas?.length) return [{ id: 'foto', a: activos(a), op: 100, modo: 'normal', zona: 'todo', clave: '' }];
  const l = [];
  a.capas.forEach((c, i) => {
    if (i && (c.oculta || !(c.op ?? 100))) return;
    const q = activos(ajustesDe(a, i)); if (i && vacia(q, c)) return;
    const s = { ...q, ...(i && YA_HECHO) }, op = c.op ?? 100, modo = c.modo ?? 'normal', zona = c.zona ?? 'todo';
    l.push({ id: c.id, a: s, op, modo, zona, clave: JSON.stringify([i ? [op, modo, zona] : 0, Object.entries(s).filter(([k]) => !ENCIMA.includes(k))]) });
  });
  return l;
}
/** Si no cambia nada, ni por sus ajustes ni por su forma de mezclarse. */
const vacia = (q, c) => ['normal', 'color', 'luz', 'aclarar', 'oscurecer'].includes(c.modo ?? 'normal') && !PROPIAS.some((k) => k !== 'pausa' && !igual(q[k], INICIO[1][k]));

/** Lista para enseñar: { id, nombre, op, modo, zona, oculta, a }. */
export const listar = (a) => (a.capas?.length ? a.capas.map((c, i) => ({ op: 100, modo: 'normal', zona: 'todo', ...c, aj: null, a: ajustesDe(a, i) })) : [{ id: 'foto', nombre: 'Foto', op: 100, modo: 'normal', zona: 'todo', a }]);
/** La película de la foto, que es la que da nombre al marco y al archivo. */
export const peliculaDe = (a) => ajustesDe(a, 0).pelicula;

const conActual = (a) => { const k = elegida(a); return (a.capas?.length ? a.capas : [{ id: 'foto', nombre: 'Foto' }]).map((c, i) => (i === k ? { ...c, aj: suyos(a, i) } : c)); };
/** Pone los controles en la capa `i`. */
function ir(a, l, i) { const c = l[i]; return { ...a, ...inicio(i), ...c.aj, capas: l.length > 1 ? l.map((x, k) => (k === i ? { ...x, aj: null } : x)) : null, capa: l.length > 1 ? i : 0 }; }
export const elegir = (a, i) => (a.capas?.length && i !== elegida(a) && a.capas[i] ? ir(a, conActual(a), i) : a);
const nuevoId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}-`;
const nombreLibre = (l, n = 'Capa') => { let i = 1; while (l.some((c) => c.nombre === `${n} ${i}`)) i++; return `${n} ${i}`; };
/** Añade una capa encima de la elegida y la elige. */
export function anadir(a, c = {}) {
  const l = conActual(a); if (l.length >= MAX_CAPAS) return a; const i = elegida(a) + 1;
  l.splice(i, 0, { id: nuevoId(), nombre: nombreLibre(l), ...c, aj: c.aj ?? {} }); return ir(a, l, i);
}
export function duplicar(a, i) {
  const l = conActual(a); if (l.length >= MAX_CAPAS || !l[i]) return a;
  const aj = i ? l[i].aj : Object.fromEntries(Object.entries({ ...INICIO[0], ...l[0].aj }).filter(([k, v]) => !igual(v, INICIO[1][k])));
  l.splice(i + 1, 0, { ...l[i], id: nuevoId(), nombre: i ? nombreLibre(l, l[i].nombre.replace(/ \d+$/, '')) : nombreLibre(l), aj }); return ir(a, l, i + 1);
}
export function quitar(a, i) { const l = conActual(a); if (!i || !l[i]) return a; const k = elegida(a); l.splice(i, 1); return ir(a, l, k >= i ? k - 1 : k); }
/** Cambia de sitio una capa. La foto se queda siempre abajo. */
export function mover(a, i, j) {
  const l = conActual(a); if (!i || !l[i]) return a; j = Math.min(l.length - 1, Math.max(1, j)); if (j === i) return a;
  const sel = l[elegida(a)].id, [c] = l.splice(i, 1); l.splice(j, 0, c); return ir(a, l, l.findIndex((x) => x.id === sel));
}
/** Cambia el nombre, la opacidad, el modo, la zona o si se ve. */
export const retocar = (a, i, c) => (a.capas?.[i] ? { ...a, capas: a.capas.map((x, k) => (k === i ? { ...x, ...c } : x)) } : a);
