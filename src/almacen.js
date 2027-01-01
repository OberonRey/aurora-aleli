// Lo que la app recuerda: revelados, estrellas y proyectos. Se guarda solo, poco después de cada cambio.
import * as nativo from './nativo.js';
import { AJUSTES } from './motor/motor.js';

const datos = {}, relojes = {}; let quejarse = () => {}, quieto = false;
/** Deja de guardar: al recuperar una copia, lo que hay en memoria ya no vale. */
export const congelar = () => { quieto = true; };
export const alFallar = (f) => { quejarse = f; };
export async function cargar(nombre, defecto) { if (!(nombre in datos)) datos[nombre] = (await nativo.leerDatos(nombre)) ?? defecto; return datos[nombre]; }
const escribir = async (n) => { clearTimeout(relojes[n]); delete relojes[n]; if (quieto) return; try { await nativo.guardarDatos(n, datos[n]); } catch (e) { console.error(e); quejarse(`No se pudieron guardar los cambios. ${e?.message ?? e}`); } };
export function guardar(nombre) { clearTimeout(relojes[nombre]); relojes[nombre] = setTimeout(escribir, 350, nombre); }
export const vaciar = () => Promise.all(Object.keys(relojes).map(escribir));
addEventListener('pagehide', vaciar);
addEventListener('visibilitychange', () => document.hidden && vaciar());

const iguales = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** Solo se guarda lo que cambia respecto a una foto sin tocar. */
export const resumir = (a) => Object.fromEntries(Object.entries(a).filter(([k, v]) => k in AJUSTES && (k === 'pelicula' || !iguales(v, AJUSTES[k]))));
export const completar = (r) => {
  const a = { ...AJUSTES, ...r };
  if (a.tonoResplandor === 'silueta') { a.tonoResplandor = 'luna'; a.figuraLuz = 'luz'; }      // así se guardaba hasta la 0.5.0
  return a;
};
export const recetas = () => cargar('recetas', {});
export async function receta(id) { const r = (await recetas())[id]; return r ? completar(r) : null; }
export async function ponerReceta(id, a) { const r = await recetas(); if (a) r[id] = resumir(a); else delete r[id]; guardar('recetas'); }
