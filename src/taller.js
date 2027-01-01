// Revela fotos en segundo plano para exportar por lotes, mockups y libros, sin tocar la que está abierta.
import { Motor, cargarPeliculas } from './motor/motor.js';
import { Mascaras } from './mascaras.js';
import { analizar, capaDe } from './capa.js';
import { leerFoto } from './entrada.js';
import { completar, receta } from './almacen.js';
import * as nativo from './nativo.js';
import * as ia from './ia.js';
import { tenerLut } from './preajustes.js';

let motor, mascaras, cola = Promise.resolve(), abierta = null, reposo = 0;
async function conMotor() { if (!motor || motor.gl.isContextLost()) { motor = new Motor(new OffscreenCanvas(16, 16)); await cargarPeliculas(); mascaras = new Mascaras(motor); abierta = null; } }
/** Turno en exclusiva: `f(motor, ajustes, extras)` con la foto cargada y sus ajustes. */
export function conFoto(id, f, { final = false, ajustes, rapido = false } = {}) {
  clearTimeout(reposo); const r = cola.then(async () => {
    await conMotor();
    if (abierta?.id !== id || (abierta.rapida && !rapido)) {
      const foto = await nativo.deBiblioteca(id), l = await leerFoto(motor, foto, { completo: rapido ? 'media' : true });
      motor.cargar(l.img, l.color); l.img.close?.(); motor.perfil = l.perfil; mascaras.olvidar();
      abierta = { id, nombre: foto.name, meta: l.meta, lente: l.lente, rapida: l.rapida };
    }
    const a = ajustes ?? (await receta(id)) ?? completar({ pelicula: 'neutra', lente: abierta.lente });
    await tenerLut(motor, a); if (final && a.ruidoIA && !motor.foto.limpia) await ia.limpiar(motor, new nativo.Archivo(abierta.nombre, id), { medio: a.ruidoMedio });
    await mascaras.preparar(a); mascaras.actualizar(a);
    const info = { fecha: abierta.meta?.fecha, medir: a.textos ? analizar(motor.miniatura(a, 256)) : null };
    return f(motor, a, { ...abierta, mascaras, capa: capaDe(a, motor.salida(a), info) });
  });
  cola = r.catch(() => {});
  return r;
}
/** Como `conFoto`, pero con una imagen suelta que no está en la biblioteca. */
export function conImagen(im, ajustes, f) {
  clearTimeout(reposo); const r = cola.then(async () => { await conMotor(); motor.cargar(im); motor.perfil = null; mascaras.olvidar(); abierta = null; await tenerLut(motor, ajustes); return f(motor, ajustes); });
  cola = r.catch(() => {}); cerrarTaller(); return r;
}
/** Libera la foto al terminar un trabajo largo. El motor queda listo para el siguiente y se cierra solo a los cinco minutos sin uso. */
export const cerrarTaller = () => { clearTimeout(reposo); cola = cola.then(() => { if (!motor || motor.gl.isContextLost()) return; mascaras.olvidar(); if (motor.foto) motor.soltarFoto(); abierta = null; reposo = setTimeout(() => { cola = cola.then(() => { if (abierta) return; motor?.gl.getExtension('WEBGL_lose_context')?.loseContext(); motor = null; }); }, 300000); }).catch(() => {}); return cola; };
