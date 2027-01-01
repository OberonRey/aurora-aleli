// Nombre de los archivos exportados a partir de un patrón como «{original} - {película}».
export const CLAVES = [['original', 'Nombre original'], ['película', 'Película'], ['fecha', 'Fecha de la foto'], ['número', 'Número en la tanda'], ['autoría', 'Autoría']];
export const PATRON = '{original} - {película}';
/** Cambia cada clave por su valor. Si una está vacía, se va con el separador que la acompaña. */
export function nombrar(patron, { original = 'foto', pelicula = '', fecha = '', numero = 1, total = 1, autor = '' } = {}) {
  const v = { original, 'película': pelicula, pelicula, fecha: fecha.slice(0, 10), 'número': String(numero).padStart(Math.max(3, String(total).length), '0'), 'autoría': autor };
  v.numero = v['número']; v.autoria = autor; let s = '', hueco = '';
  for (const t of (patron || PATRON).split(/(\{[^{}]*\})/)) {
    const k = /^\{(.*)\}$/.exec(t)?.[1]?.trim().toLowerCase();
    if (k === undefined) { hueco = hueco === null ? '' : t; continue; }
    const x = k in v ? v[k] : t; if (!x) { if (!s) hueco = null; continue; } s += (hueco ?? '') + x; hueco = '';
  }
  s = (s + (hueco ?? '')).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').replace(/^[\s.-]+|[\s.-]+$/g, '').slice(0, 150);
  return s || original;
}
