// Ambientes de luz de «Reiluminar»: puntos de partida que después se retocan lámpara a lámpara.
//
//  am      el ambiente, la misma foto a otra hora: f cantidad, e exposición en pasos, h cuánto bajan las zonas que estaban al sol,
//          d cuánto color se pierde, s color de las sombras, l color de lo que recibía luz, p luces encendidas al fondo y pc su color
//  cuarto  brillo y tinte de la luz que ya había; fondo: luz solo detrás de la figura
//  luces   x, y en la foto; z de 0 (detrás) a 100 (delante); f fuerza; t alcance; s sombras; v resplandor en el aire
//  Las posiciones están pensadas para una cara en [0.5, 0.3] y luz desde la izquierda; `colocar` las lleva a cada foto.

const BLANCO = '#ffffff', NADA = { f: 0, c: BLANCO };
const luz = (x, y, z, f, c, mas) => ({ x, y, z, t: 60, f, s: 45, c, ...mas });
const tubo = (x, y, z, f, c, ang, largo, mas) => luz(x, y, z, f, c, { barra: true, ang, largo, ...mas });
const ambiente = (e, h, d, s, l, mas) => ({ f: 100, e, h, d, s, l, p: 0, ...mas });
const modo = (nombre, nota, am, luces, mas) => ({ nombre, nota, r: { cuarto: { f: 100, c: BLANCO }, fondo: NADA, ...(am && { am }), luces, ...mas } });

export const AMBIENTES = [
  ['Día', [
    modo('Amanecer', 'Luz baja y rosada, con aire fresco en las sombras', ambiente(-0.30, 12, 22, '#aebfe6', '#ffcdb8'), [luz(-0.10, 0.10, 14, 44, '#ffb59a', { t: 92, s: 25, v: 46 }), luz(0.30, 0.10, 88, 24, '#ffe4da', { t: 80, s: 20 })]),
    modo('Hora dorada', 'Sol bajo desde atrás: borde encendido en el pelo y sombras todavía frías', ambiente(-0.40, 16, 24, '#a9bbdc', '#ffc885'), [luz(-0.08, 0.06, 10, 62, '#ffac58', { t: 96, s: 25, v: 42 }), luz(0.34, 0.12, 90, 30, '#ffe2bd', { t: 80, s: 20 })]),
    modo('Atardecer', 'El último sol, naranja y de lado, mientras la sombra ya azulea', ambiente(-1.15, 24, 34, '#9fb0da', '#ffa468'), [luz(-0.10, 0.16, 14, 62, '#ff8636', { t: 96, s: 30, v: 40 }), luz(0.14, 0.18, 76, 42, '#ffa869', { t: 74, s: 45 })]),
    modo('Ventana', 'Luz grande y suave de un lado, con caída lenta', ambiente(-1.15, 18, 6, '#c6d3ec', '#f2f3f5'), [tubo(-0.06, 0.28, 62, 70, '#fff3e2', 90, 50, { t: 66, s: 60, v: 8 })]),
    modo('Nublado', 'Cielo cubierto: luz blanda desde arriba, sin sombras marcadas', ambiente(0.0, 26, 16, '#dbe5f3', '#e2e9f2'), [tubo(0.5, -0.12, 78, 30, '#eef4ff', 0, 90, { t: 95, s: 15 })]),
  ]],
  ['Noche', [
    modo('Noche de luna', 'Oscuridad azulada y un filo de luna en el contorno', ambiente(-2.9, 46, 66, '#7f9fe0', '#9db8ec'), [luz(0.10, -0.10, 12, 56, '#b9d0ff', { t: 92, s: 25, v: 10 }), luz(0.26, 0.02, 84, 38, '#a9c4f8', { t: 60, s: 50 })]),
    modo('Farola', 'Calle de noche bajo una luz cálida desde arriba', ambiente(-3.1, 48, 64, '#7e97cf', '#9aa9cf', { p: 22 }), [luz(0.34, -0.06, 78, 66, '#ffb765', { t: 46, s: 60, v: 12 }), luz(0.88, 0.02, 8, 46, '#ff9d4a', { t: 60, s: 20, v: 10 })]),
    modo('Ciudad', 'Luces de la calle al fondo, cálidas a un lado y frías al otro', ambiente(-2.8, 42, 56, '#7d93d6', '#a5b0da', { p: 60 }), [luz(0.16, 0.16, 78, 58, '#ffc283', { t: 48, s: 45 }), luz(1.02, 0.14, 14, 58, '#5fb4ff', { t: 64, s: 20, v: 12 })]),
    modo('Hora azul', 'Recién puesto el sol: todo azul y una luz cálida en la cara', ambiente(-1.55, 30, 42, '#86a4e6', '#a9bff0', { p: 30 }), [luz(0.22, 0.12, 84, 48, '#ffcb94', { t: 50, s: 40 })]),
    modo('Flash de noche', 'Golpe de flash junto a la cámara y el fondo a oscuras', ambiente(-3.4, 46, 50, '#8c9ccb', '#a3adc8', { p: 25 }), [luz(0.44, 0.22, 100, 100, '#f6f8ff', { t: 66, s: 45 })]),
    modo('Hoguera', 'Fuego bajo y cercano, con la noche alrededor', ambiente(-3.3, 48, 60, '#6f86c4', '#8d9ac4'), [luz(0.30, 0.86, 82, 70, '#ff7e2e', { t: 58, s: 45, v: 9 }), luz(0.72, 0.92, 78, 56, '#ff9a48', { t: 52, s: 40, v: 4 })]),
  ]],
  ['Estudio', [
    modo('Retrato', 'Una luz grande a 45 grados, la de siempre', ambiente(-1.15, 16, 4, '#dfe6f4', '#ffffff'), [luz(0.24, 0.02, 86, 62, '#fff4e6', { t: 58, s: 45 }), luz(0.92, 0.08, 10, 44, '#ffffff', { t: 60, s: 15 })]),
    modo('Rembrandt', 'Lateral y alta: media cara en sombra, con carácter', ambiente(-2.3, 28, 20, '#c9d3ea', '#e9ecf2'), [luz(0.10, -0.02, 68, 80, '#ffeacb', { t: 50, s: 75 })]),
    modo('Belleza', 'De frente y desde arriba: piel limpia y pómulos marcados', ambiente(-0.95, 18, 4, '#e8edf7', '#ffffff'), [luz(0.50, -0.02, 96, 56, '#fffaf2', { t: 56, s: 40 }), luz(0.50, 0.75, 92, 30, '#ffffff', { t: 48, s: 10 })]),
    modo('Contraluz', 'Dos luces detrás dibujan la silueta', ambiente(-1.7, 24, 16, '#c5d2ee', '#e6ebf5'), [luz(0.10, 0.04, 8, 66, '#ffffff', { t: 66, s: 15, v: 14 }), luz(0.90, 0.04, 8, 62, '#eaf1ff', { t: 66, s: 15, v: 10 }), luz(0.46, 0.10, 92, 34, '#fff4e6', { t: 56, s: 25 })]),
  ]],
  ['Color', [
    modo('Neón', 'Rosa a un lado y azul al otro', ambiente(-2.7, 40, 60, '#8a90d8', '#a49fd6'), [tubo(-0.02, 0.30, 52, 64, '#ff4fa8', 90, 45, { t: 52, s: 35, v: 14 }), tubo(1.02, 0.30, 52, 62, '#3d86ff', 90, 45, { t: 52, s: 35, v: 12 })]),
    modo('Cine', 'Sombras azul verdosas y luz cálida sobre la persona', ambiente(-1.75, 28, 32, '#7fb3c4', '#c2cfd0'), [luz(0.16, 0.10, 76, 60, '#ffc48a', { t: 52, s: 55 }), luz(0.98, 0.12, 10, 52, '#6fc3d6', { t: 62, s: 15, v: 8 })]),
    modo('Escenario', 'Focos de concierto desde atrás y humo en el aire', ambiente(-3.1, 46, 62, '#7a78c8', '#9a94c6'), [luz(0.14, -0.06, 8, 66, '#a452ff', { t: 62, s: 15, v: 15 }), luz(0.88, -0.06, 8, 64, '#ff4d6d', { t: 62, s: 15, v: 13 }), luz(0.46, 0.10, 92, 46, '#ffe0c4', { t: 46, s: 40 })]),
    modo('Fondo teñido', 'La persona queda igual y el fondo toma color', null, [], { cuarto: { f: 82, c: BLANCO }, fondo: { f: 40, c: '#ff4a3a' } }),
  ]],
];
export const MODOS_LUZ = AMBIENTES.flatMap(([, l]) => l);

/** Lleva un ambiente a la foto: las lámparas siguen a la cara y entran por el lado del que ya venía la luz. */
export function colocar(r, { centro, derecha } = {}) {
  const q = structuredClone(r), [cx, cy] = centro ?? [0.5, 0.3], corre = (v, d, k) => +(v + d * k).toFixed(4);
  for (const l of q.luces) {
    if (derecha) { l.x = 1 - l.x; if (l.ang && Math.abs(l.ang) !== 90) l.ang = -l.ang; }
    l.x = corre(l.x, Math.min(0.28, Math.max(-0.28, cx - 0.5)), 0.85); l.y = corre(l.y, Math.min(0.3, Math.max(-0.2, cy - 0.3)), 0.8);
  }
  return q;
}
/** Las mismas luces, entrando por el lado contrario. */
export const alOtroLado = (r) => ({ ...r, luces: r.luces.map((l) => ({ ...l, x: +(1 - l.x).toFixed(4), ...(l.ang && Math.abs(l.ang) !== 90 && { ang: -l.ang }) })) });
/** ¿De qué lado venía la luz? `im` es una miniatura y `peso(x, y)` cuánto cuenta cada punto y `medio` dónde está la cara. */
export function vieneDeLaDerecha(im, peso = () => 1, medio = 0.5) {
  let a = 0, b = 0, na = 0, nb = 0;
  for (let y = 0; y < im.height; y += 2) for (let x = 0; x < im.width; x += 2) {
    const i = (y * im.width + x) * 4, l = 0.2126 * im.data[i] + 0.7152 * im.data[i + 1] + 0.0722 * im.data[i + 2], u = x / (im.width - 1), w = peso(u, y / (im.height - 1)) * Math.min(1, Math.abs(u - medio) * 6);
    if (u < medio) { a += l * w; na += w; } else { b += l * w; nb += w; }
  }
  return b / (nb || 1) > (a / (na || 1)) * 1.04;
}
