// Miniaturas por orden de utilidad: primero las que se ven, y las que ya salieron de la pantalla no se piden.
const JUNTAS = 6, cola = new Map(); let vuelo = 0, aviso = 0;
/** Pone en `img` la imagen de `url` cuando le toque. */
export function mini(img, url) { cola.set(img, url); aviso ||= setTimeout(surtir, 0); return img; }
function surtir() {
  aviso = 0; for (const i of cola.keys()) if (!i.isConnected) cola.delete(i);
  while (vuelo < JUNTAS && cola.size) {
    let q = null; for (const i of cola.keys()) { q ??= i; const r = i.parentElement.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) { q = i; break; } }
    const url = cola.get(q); cola.delete(q); vuelo++;
    const fin = () => { q.removeEventListener('load', fin); q.removeEventListener('error', fin); vuelo--; aviso ||= setTimeout(surtir, 0); };
    q.addEventListener('load', fin); q.addEventListener('error', fin); q.src = url;
  }
}
