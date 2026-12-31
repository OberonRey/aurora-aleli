// Grano, halo y fugas de luz sobre cada cuadro del vídeo.
import { azar } from '../capa.js';
import { lim } from './cortes.js';

let ruido; const hoja = (w, h) => new OffscreenCanvas(w, h);
function trama() { if (ruido) return ruido; ruido = hoja(512, 512); const g = ruido.getContext('2d'), d = g.createImageData(512, 512), r = azar(77); for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (r() + r() + r() + r() - 2) * 105; d.data[i] = v + (r() - 0.5) * 22; d.data[i + 1] = v; d.data[i + 2] = v + (r() - 0.5) * 26; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); return ruido; }
let peq, peq2;
/** `f`: { grano, halo, fuga } de 0 a 100. Se aplica sobre lo ya pintado. */
export function pelicula(c, W, H, t, f = {}) {
  if (f.halo) {
    // Solo las luces fuertes, teñidas de rojo y difuminadas al ampliarlas.
    const w = 160, h = Math.max(2, Math.round((160 * H) / W)); if (!peq || peq.height !== h) { peq = hoja(w, h); peq2 = hoja(w, h); } const g = peq.getContext('2d'), g2 = peq2.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.filter = 'none'; g.imageSmoothingQuality = 'high'; g.drawImage(c.canvas, 0, 0, w, h); g.globalCompositeOperation = 'multiply'; g2.globalCompositeOperation = 'copy'; for (let i = 0; i < 2; i++) { g2.filter = 'none'; g2.drawImage(peq, 0, 0); g.drawImage(peq2, 0, 0); } g.fillStyle = '#ff6a34'; g.fillRect(0, 0, w, h); g2.filter = 'blur(3.5px)'; g2.drawImage(peq, 0, 0);
    c.save(); c.globalCompositeOperation = 'screen'; c.globalAlpha = f.halo / 100; c.drawImage(peq2, 0, 0, W, H); c.restore();
  }
  if (f.fuga) { const L = Math.hypot(W, H); c.save(); c.globalCompositeOperation = 'screen'; for (let i = 0; i < 2; i++) { const y = H * (0.5 + 0.55 * Math.sin(t * (0.45 + i * 0.3) + i * 2.1)), x = i ? W * (1.02 + 0.06 * Math.sin(t * 0.9)) : -W * 0.04, a = (f.fuga / 100) * lim(0.55 + 0.45 * Math.sin(t * (0.8 + i * 0.37) + i * 1.7)), g = c.createRadialGradient(x, y, 0, x, y, L * 0.5); g.addColorStop(0, `rgba(255,205,130,${a})`); g.addColorStop(0.3, `rgba(255,110,40,${a * 0.75})`); g.addColorStop(0.7, `rgba(190,20,30,${a * 0.28})`); g.addColorStop(1, 'rgba(120,0,40,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); } c.restore(); }
  if (f.grano) { const r = azar(Math.floor(t * 24) + 1), l = Math.max(W, H) * 0.42, ox = -r() * l, oy = -r() * l; c.save(); c.globalCompositeOperation = 'overlay'; c.globalAlpha = (f.grano / 100) * 0.55; for (let y = oy; y < H; y += l) for (let x = ox; x < W; x += l) c.drawImage(trama(), x, y, l, l); c.restore(); }
}
