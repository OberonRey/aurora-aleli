// Cuentas pequeñas de la comparación, sin nada de pantalla.
/** Recorta el centro para que la foto no se aleje del hueco. `c` y el resultado van de 0 a 1. */
export const centrar = (c, foto, hueco) => (foto <= hueco ? 0.5 : Math.min(1 - hueco / foto / 2, Math.max(hueco / foto / 2, c)));
/** Siguiente foto de la lista que no está ya en otro hueco. */
export function vecina(orden, actual, puestas, d) { for (let i = orden.indexOf(actual) + d; i >= 0 && i < orden.length; i += d) if (!puestas.includes(orden[i])) return orden[i]; return null; }
/** Tecla de clasificar -> marca, igual en toda la app. Devuelve null si no es una de ellas. */
export const teclaMarca = (k) => ({ p: 1, x: -1, u: 0 }[k] ?? null);
