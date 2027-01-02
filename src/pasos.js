// Historial: pone nombre a cada paso comparando la receta de antes con la de después.
import { PESTANAS } from './controles.js';
import { AJUSTES, LENTES } from './motor/motor.js';
import { MARCOS } from './motor/marco.js';
import { PRISMAS } from './motor/prisma.js';
import { PAPELES, porId } from './motor/peliculas.js';
import { DE_FOTO, MODOS, PROPIAS, ZONAS_CAPA, listar } from './motor/capas.js';

/** Los controles de cada ajuste. Un mismo ajuste puede tener otro nombre según el efecto elegido. */
const CONTROLES = new Map(), veces = new Map();
for (const s of Object.values(PESTANAS).flat()) for (const c of [...s.controles, ...(s.finos ?? [])]) {
  if (c.hueco) continue; if (!CONTROLES.has(c.id)) CONTROLES.set(c.id, []); CONTROLES.get(c.id).push({ ...c, seccion: s.titulo, cuando: s.cuando ?? s.si });
  const n = c.nombre ?? c.casilla ?? c.boton; veces.set(n, (veces.get(n) ?? new Set()).add(`${s.titulo}|${c.id}`));
}
/** En estos apartados el nombre se entiende solo. */
const CLAROS = new Set(['Tono', 'Presencia', 'Intensidad', 'Enderezar']);
const VIDRIO = { cristal: 'Cristal', reflejo: 'Reflejo', caleido: 'Caleidoscopio', fantasma: 'Fantasma', repite: 'Repetición', anillo: 'Anillo', acanalado: 'Acanalado', esmerilado: 'Esmerilado' };
/** Ajustes que se tocan con un control propio. Con `valor`, lo que se lee al lado. */
const PROPIOS = {
  pelicula: ['Película', (v) => { const p = porId(v); return p.neutra ? 'Sin película' : p.nombre; }], optica: ['Lente', (v) => LENTES[v]?.nombre ?? ''], vidrio: ['Vidrio', (v) => VIDRIO[v] ?? 'Ninguno'], marco: ['Marco', (v) => MARCOS[v]?.corto ?? MARCOS[v]?.nombre ?? ''],
  papel: ['Papel de la copia', (v) => PAPELES.find((p) => p.id === v)?.nombre ?? 'El suyo'], curvas: ['Curvas'], niveles: ['Niveles'], ruedas: ['Ruedas de color'], mezcla: ['Mezcla por colores'], primarios: ['Primarios'], pielRef: ['Piel de referencia'], lut: ['Tabla de color', (v) => (v ? '' : 'Quitada')],
  giro: ['Girar', (v) => `${v * 90}°`], voltear: ['Voltear'], recorte: ['Recorte'], proporcion: ['Proporción', (v) => v || 'Libre'], lente: ['Perfil de la lente', (v) => (v ? 'Sí' : 'No')],
  foco: ['Distancia de enfoque'], margenFoco: ['Profundidad nítida', (v) => String(Math.round(v))], reluz: ['Reiluminar', (v) => (v ? v.modo ?? '' : 'Quitada')], corteVidrio: ['Talla del prisma'], centroVidrio: ['Mover el prisma'], centroArco: ['Mover el arcoíris'], centroLente: ['Mover el centro de la lente'],
  ruidoIA: ['Limpiar ruido con IA', (v) => String(Math.round(v))], ruidoMedio: ['Calidad de la limpieza', (v) => (v ? 'Rápida' : 'Máxima')], caras: ['Zonas de la cara'], centroSello: ['Mover los sellos'],
};
const ZONAS = { sujeto: 'Sujeto', piel: 'Piel', ojos: 'Ojos', cejas: 'Cejas', labios: 'Labios', vidrio: 'Vidrio' }, MAS = { trazos: 'Pintar una zona', manchas: 'Manchas', textos: 'Texto', zonas: 'Ajustes por zonas', pausa: 'Pausar un efecto' };
const igual = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b), de = (l, v) => l.find(([k]) => k === v)?.[1] ?? '', largo = (v) => v?.length ?? 0;

/** Nombre y valor de un ajuste cambiado, con el control que se ve en ese momento. */
function deAjuste(k, antes, a) {
  const v = a[k], u = antes[k];
  if (k === 'vidrio' && (PRISMAS.includes(v) || (!v && PRISMAS.includes(u)))) return ['Prisma', VIDRIO[v] ?? 'Ninguno'];
  if (PROPIOS[k]) return [PROPIOS[k][0], PROPIOS[k][1]?.(v) ?? ''];
  if (k === 'manchas') return [largo(v) > largo(u) ? 'Quitar mancha' : 'Recuperar mancha', ''];
  if (k === 'trazos') { const mas = largo(v) > largo(u), t = (mas ? v : u)?.at(-1), z = ZONAS[t?.z] ?? 'Zona'; return [`${z}: ${!mas ? 'borrar' : t.auto ? 'detectar' : t.o ? (t.b ? 'quitar con un clic' : 'añadir con un clic') : t.b ? 'quitar con el pincel' : 'pintar'}`, '']; }
  if (k === 'zonas') return [largo(v) > largo(u) ? 'Añadir zona' : largo(v) < largo(u) ? 'Quitar zona' : 'Ajuste por zonas', ''];
  if (k === 'pausa') return [largo(v) > largo(u) ? 'Pausar efecto' : 'Reanudar efecto', ''];
  if (MAS[k]) return [MAS[k], ''];
  const l = CONTROLES.get(k); if (!l) return ['Ajuste', ''];
  const ve = (c, x) => (!c.si || c.si(x)) && (!c.cuando || c.cuando(x)), c = l.find((q) => ve(q, a)) ?? l.find((q) => ve(q, antes)) ?? l[0];
  const n = c.nombre ?? c.casilla ?? c.boton, texto = !n || (n === 'Cantidad' && c.seccion) ? c.seccion : (veces.get(n)?.size ?? 0) > 1 && c.seccion && !CLAROS.has(c.seccion) ? `${c.seccion}: ${n.toLowerCase()}` : n;
  return [texto, c.opciones ? de(c.opciones, c.como ? c.como(v) : v) : c.casilla ? (v ? 'Sí' : 'No') : c.texto ? c.texto(v) : ''];
}
/** Cuando un gesto cambia varios ajustes, el primero de estos es el que manda. */
const MANDAN = ['lut', 'pelicula', 'optica', 'vidrio', 'marco', 'giro', 'voltear', 'proporcion', 'angulo', 'perspV', 'perspH', 'aspecto', 'distorsion', 'arcoiris', 'temperatura'], ACOMPANAN = new Set(['recorte', 'tinte', 'perspV', 'perspH', 'angulo', 'aspecto', 'voltear', 'proporcion', 'pielIgual', 'pausa']);

function deClaves(l, antes, a) {
  if (!l.length) return null;
  l.sort((x, y) => (MANDAN.indexOf(x) + 1 || 99) - (MANDAN.indexOf(y) + 1 || 99));
  const [texto, valor] = deAjuste(l[0], antes, a), resto = l.slice(1).filter((k) => !ACOMPANAN.has(k)).length;
  if (l[0] === 'temperatura' && l[1] === 'tinte') return { texto: 'Balance de blancos', valor: '' };
  return resto > 3 ? { texto: 'Varios ajustes', valor: String(l.length) } : { texto, valor };
}
/** Qué cambió entre dos recetas: { texto, valor, capa }. `capa` solo si hay más de una. */
export function nombrarPaso(antes, a) {
  const u = listar(antes), v = listar(a), capa = (c) => (v.length > 1 ? c.nombre : '');
  const foto = DE_FOTO.filter((k) => k !== 'capas' && k !== 'capa' && !igual(antes[k] ?? AJUSTES[k], a[k] ?? AJUSTES[k]));
  if (v.length > u.length) { const c = v.find((x) => !u.some((y) => y.id === x.id)); return { texto: 'Añadir capa', valor: c?.nombre ?? '', capa: '' }; }
  if (v.length < u.length) { const q = u.filter((x) => !v.some((y) => y.id === x.id)); return { texto: q.length > 1 ? 'Quitar capas' : 'Quitar capa', valor: q.length > 1 ? '' : q[0]?.nombre ?? '', capa: '' }; }
  for (const [i, c] of v.entries()) {
    const b = u.find((x) => x.id === c.id); if (!b) return { texto: 'Cambiar las capas', valor: '', capa: '' };
    if (c.nombre !== b.nombre) return { texto: 'Cambiar nombre de capa', valor: c.nombre, capa: '' };
    if (!!c.oculta !== !!b.oculta) return { texto: c.oculta ? 'Ocultar capa' : 'Mostrar capa', valor: '', capa: c.nombre };
    if (c.op !== b.op) return { texto: 'Opacidad de la capa', valor: `${c.op} %`, capa: c.nombre };
    if (c.modo !== b.modo) return { texto: 'Mezcla de la capa', valor: de(MODOS, c.modo), capa: c.nombre };
    if (c.zona !== b.zona) return { texto: 'Dónde se ve la capa', valor: de(ZONAS_CAPA, c.zona), capa: c.nombre };
    const l = PROPIAS.filter((k) => !igual(c.a[k], b.a[k])); if (!i && foto.length) l.push(...foto);
    const r = deClaves(l, b.a, c.a); if (r) return { ...r, capa: l.every((k) => DE_FOTO.includes(k)) ? '' : capa(c) };
  }
  return { texto: u.some((x, i) => x.id !== v[i].id) ? 'Ordenar capas' : 'Ajuste', valor: '', capa: '' };
}
