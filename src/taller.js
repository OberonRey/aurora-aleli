// Revela fotos en segundo plano para exportar por lotes, mockups y libros, sin tocar la que está abierta.
import { Motor, cargarPeliculas } from './motor/motor.js';
import { Mascaras } from './mascaras.js';
import { analizar, capaDe } from './capa.js';
import { leerFoto } from './entrada.js';
import { completar, receta } from './almacen.js';
import * as nativo from './nativo.js';

let motor, mascaras, cola = Promise.resolve(), abierta = null;
/** Turno en exclusiva: `f(motor, ajustes, extras)` con la foto cargada y sus ajustes. */
export function conFoto(id, f) {
  const r = cola.then(async () => {
    if (!motor || motor.gl.isContextLost()) { motor = new Motor(new OffscreenCanvas(16, 16)); await cargarPeliculas(); mascaras = new Mascaras(motor); abierta = null; }
    if (abierta?.id !== id) {
      const foto = await nativo.deBiblioteca(id), l = await leerFoto(motor, foto, { completo: true });
      motor.cargar(l.img, l.color); l.img.close?.(); motor.perfil = l.perfil; mascaras.olvidar();
      abierta = { id, nombre: foto.name, meta: l.meta, lente: l.lente };
    }
    const a = (await receta(id)) ?? completar({ pelicula: 'neutra', lente: abierta.lente });
    mascaras.actualizar(a);
    const info = { fecha: abierta.meta?.fecha, medir: a.textos ? analizar(motor.miniatura(a, 256)) : null };
    return f(motor, a, { ...abierta, capa: capaDe(a, motor.salida(a), info) });
  });
  cola = r.catch(() => {});
  return r;
}
/** Libera la memoria de la tarjeta gráfica al terminar un trabajo largo. */
export const cerrarTaller = () => { cola = cola.then(() => { motor?.gl.getExtension('WEBGL_lose_context')?.loseContext(); motor = abierta = null; }); return cola; };
