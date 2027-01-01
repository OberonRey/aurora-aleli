// Fotos que llegan de Lightroom Classic: una cola que se revela foto a foto y vuelve al catálogo.
import * as nativo from './nativo.js';
import * as revelar from './revelar.js';
import { avisar } from './avisos.js';
import { el } from './controles.js';

/** La siguiente por hacer después de `i`, dando la vuelta; -1 si no queda ninguna. */
export const siguiente = (cola, i) => { for (let k = 1; k <= cola.length; k++) { const j = (i + k) % cola.length; if (!cola[j].hecha) return j; } return -1; };
/** Junta lo que llega con lo que ya había. Una foto repetida vuelve a estar por hacer. Si no queda nada pendiente, empieza de cero. */
export const sumar = (cola, nuevas) => { const c = cola.some((q) => !q.hecha) ? cola : []; return [...c.filter((q) => !nuevas.some((n) => n.id === q.id)), ...nuevas.filter((n, i) => nuevas.findLastIndex((x) => x.id === n.id) === i)]; };

export function crearVuelta({ ir }) {
  const b = (t, f, x = {}) => el('button', { type: 'button', className: 'boton borde', textContent: t, onclick: f, ...x });
  const titulo = el('b'), nota = el('span', { className: 'nota' }), igual = b('Como la anterior', () => revelar.comoLa(ultima), { title: 'Aplica a esta foto el revelado de la última que guardaste' });
  const omitir = b('Omitir', () => pasar(false), { title: 'Deja esta foto como estaba y pasa a la siguiente' }), guarda = b('', () => devolver(), { className: 'boton principal', title: 'Guardar en Lightroom (Ctrl+S)' });
  const tal = b('Usar la ya revelada', () => { const q = cola[aqui()]; if (!q?.guardada || ocupada) return; cola[aqui()] = { ...q, ...q.guardada, guardada: null, acabada: true }; revelar.deNuevo(q.guardada.id); abrir(cola.find((x) => x.id === q.guardada.id)); }, { title: 'Abre la foto con el revelado ya puesto y empieza a editar encima' });
  const barra = el('div', { className: 'vuelta', role: 'region', ariaLabel: 'Fotos de Lightroom', hidden: true }, titulo, nota, el('span', { className: 'hueco-flexible' }), tal, igual, omitir, guarda);
  document.querySelector('.barra').after(barra);
  let cola = [], abierta = null, sala = '', ocupada = false, confirma = false, ultima = null;
  const aqui = () => cola.findIndex((q) => q.id === abierta);
  function pintar() {
    const i = aqui(), q = cola[i], si = !!q && sala === 'revelar'; barra.hidden = !si; document.body.classList.toggle('con-vuelta', si); if (!si) return;
    const quedan = cola.filter((x) => !x.hecha).length;
    titulo.textContent = cola.length > 1 ? `Foto ${i + 1} de ${cola.length} de Lightroom` : 'Foto de Lightroom';
    nota.textContent = confirma ? 'Este archivo ya existía: se sustituirá por la foto revelada.' : q.omitida ? 'Omitida: sigue como estaba en Lightroom.' : q.hecha ? 'Guardada. Si cambias algo, puedes volver a guardarla.' : q.guardada ? 'Sigues desde la foto de partida, con tus ajustes y tus capas. Lo que cambiaras después en Lightroom no se ve aquí.' : q.sobre ? 'Se guarda en la copia que hizo Lightroom.' : 'El original no se toca: se añade una foto nueva a su lado.';
    tal.hidden = !q.guardada || q.hecha; igual.hidden = !ultima || q.hecha; omitir.hidden = q.hecha || quedan < 2 && cola.length < 2; for (const x of [tal, igual, omitir, guarda]) x.disabled = ocupada;
    if (!ocupada) guarda.textContent = confirma ? 'Sustituir el archivo' : q.hecha && !q.omitida ? 'Guardar otra vez' : 'Guardar en Lightroom';
  }
  async function abrir(q) { confirma = false; await ir('revelar'); await revelar.abrir(q.archivo, q.acabada && { pelicula: 'neutra' }); pintar(); }
  async function pasar(guardada) {
    const i = aqui(), q = cola[i]; if (!q) return; if (!guardada) nativo.lightroom.omitir(q.id); q.hecha = true; q.omitida = !guardada;
    const s = siguiente(cola, i); if (s >= 0) return abrir(cola[s]);
    pintar(); avisar(guardada ? 'Guardada. Ya está en Lightroom.' : 'No quedan más fotos de Lightroom.'); if (guardada) nativo.lightroom.ver().catch(() => {});
  }
  async function devolver() {
    const q = cola[aqui()]; if (!q || ocupada || barra.hidden) return; const otraVez = q.hecha, a = revelar.ajustesActuales(); ocupada = true; guarda.textContent = 'Guardando…'; pintar();
    try {
      const ok = await revelar.devolver(q, { confirmado: confirma || otraVez, avance: (v) => { guarda.textContent = `Guardando ${Math.round(v * 100)} %`; } });
      ocupada = false; confirma = false; if (!ok) { avisar('Espera a que termine la exportación.'); return pintar(); }
      ultima = a; q.omitida = false; if (otraVez) { pintar(); avisar('Guardada otra vez.'); } else await pasar(true);
    } catch (e) { ocupada = false; const t = String(e?.message ?? e); if (t === 'confirmar') confirma = true; else { console.error(e); avisar(`No se pudo guardar en Lightroom. ${t}`); } pintar(); }
  }
  revelar.eventos.addEventListener('abierta', (e) => { abierta = e.detail?.id ?? null; confirma = false; pintar(); });
  return {
    guardar: () => { if (barra.hidden) return false; devolver(); return true; },
    sala: (s) => { sala = s; pintar(); },
    /** Recoge lo que haya llegado. Si hay una foto de Lightroom a medias, las nuevas esperan su turno. */
    async recoger() {
      const l = await nativo.recibidas(); if (!l.length) return false; const lr = l.filter((q) => q.lightroom);
      if (!lr.length) { await ir('revelar'); return revelar.abrir(l[0].archivo, l[0].acabada && { pelicula: 'neutra' }); }
      const medias = cola[aqui()] && !cola[aqui()].hecha && !lr.some((q) => q.id === abierta); for (const q of lr) revelar.deNuevo(q.id); cola = sumar(cola, lr);
      if (medias) { avisar(lr.length === 1 ? 'Ha llegado otra foto de Lightroom.' : `Han llegado ${lr.length} fotos más de Lightroom.`); return pintar(); }
      await abrir(lr[0]);
    },
    medicion: { cola: () => cola, devolver, pasar },
  };
}
