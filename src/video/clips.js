// El tiempo dentro de un clip de vídeo: recorte, velocidad e imagen congelada.
const lim = (v, a, b) => Math.min(b, Math.max(a, v));
export const VELOCIDADES = [[0.25, '¼'], [0.5, '½'], [1, '1×'], [2, '2×'], [4, '4×']];
/** Cuántos segundos del archivo pasan por cada segundo del montaje. */
export const paso = (q) => (q.quieto ? 0 : q.vel ?? 1);
/** Segundo del archivo que se ve `t` segundos después de empezar el clip. Sigue un poco más allá del final, para las transiciones. */
export const momento = (q, t) => (q.ini ?? 0) + lim(t, 0, q.dur + 1.5) * paso(q);
/** Lo que puede durar como mucho. */
export const cupo = (q) => (q.tipo !== 'video' || q.quieto ? 30 : Math.max(0.1, (q.largo - (q.ini ?? 0)) / paso(q)));
/** Mueve el principio del clip `dt` segundos del montaje sin mover su final. */
export function recortaInicio(q, dt) {
  const v = paso(q) || 1, d = q.quieto ? lim(dt, q.dur - 30, q.dur - 0.1) : lim(dt, -(q.ini ?? 0) / v, q.dur - 0.1);
  return { ini: q.quieto ? q.ini : +((q.ini ?? 0) + d * v).toFixed(3), dur: +(q.dur - d).toFixed(3) };
}
/** Cambia la velocidad y conserva el trozo de vídeo que se ve. */
export function aVelocidad(q, vel) { const largo = q.dur * paso(q); return { vel, dur: +lim(largo / vel, 0.1, 180).toFixed(3) }; }
/** Clips que salen al congelar la imagen `t` segundos después del principio: antes, quieto y después. */
export function congela(q, t, clave, dura = 1.5) {
  const en = +momento(q, t).toFixed(3), antes = { ...q, dur: +t.toFixed(3) }, quieto = { ...structuredClone(q), k: clave(), ini: en, dur: dura, quieto: true, corte: 'corte' }, despues = { ...structuredClone(q), k: clave(), ini: en, dur: +(q.dur - t).toFixed(3), corte: 'corte' };
  return [t >= 0.1 && antes, quieto, q.dur - t >= 0.1 && despues].filter(Boolean);
}
