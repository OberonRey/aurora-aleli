// Dibujos pequeños de cada marco para elegirlo de un vistazo.
import { MARCOS } from './motor/marco.js';
const paisaje = (g, x, y, w, h) => {
  const c = g.createLinearGradient(0, y, 0, y + h); c.addColorStop(0, '#8fa3b0'); c.addColorStop(0.62, '#d8c3a0'); c.addColorStop(0.63, '#6f7d68'); c.addColorStop(1, '#4b5a4c'); g.fillStyle = c; g.fillRect(x, y, w, h);
};
export function dibujarMarco(g, W, H, id) {
  g.fillStyle = '#1b1b1b'; g.fillRect(0, 0, W, H); const m = MARCOS[id];
  const caja = (w, h) => [(W - w) / 2, (H - h) / 2, w, h], hoja = (c, w, h) => { const r = caja(w, h); g.fillStyle = c; g.fillRect(...r); return r; };
  if (!id) { paisaje(g, ...caja(126, 84)); return; }
  if (m.instantanea) { const k = Math.min(112 / m.total[1], 140 / m.total[0]), [x, y] = hoja('#f3f0e8', m.total[0] * k, m.total[1] * k); paisaje(g, x + ((m.total[0] - m.foto[0]) / 2) * k, y + m.arriba * k, m.foto[0] * k, m.foto[1] * k); return; }
  if (id === 'tira') { const [x, y, w, h] = hoja('#0a0908', 150, 110); g.fillStyle = '#e8e4da'; for (let i = 0; i < 11; i++) for (const q of [y + 5, y + h - 12]) g.fillRect(x + 6 + i * 13, q, 7, 7); paisaje(g, x + 7, y + 18, w - 14, h - 36); return; }
  if (id === 'medio') { const [x, y, w, h] = hoja('#0a0908', 124, 116); g.fillStyle = '#e6a04c'; g.font = '600 9px Bahnschrift, sans-serif'; g.fillText('AURORA 400', x + 8, y + 10); paisaje(g, x + 6, y + 15, w - 12, h - 30); return; }
  if (id === 'escaneo') { const [x, y, w, h] = hoja('#070605', 142, 98); g.save(); g.beginPath(); g.roundRect(x + 7, y + 6, w - 13, h - 13, [7, 3, 6, 4]); g.clip(); paisaje(g, x, y, w, h); g.restore(); return; }
  if (id === 'sello' || id === 'sellos') {
    if (id === 'sellos') hoja('#e6dfcf', 150, 112); const uno = (cx, cy, w, h, a) => { g.save(); g.translate(cx, cy); g.rotate(a); g.fillStyle = '#fbf9f2'; g.shadowColor = '#0006'; g.shadowBlur = 5; g.fillRect(-w / 2, -h / 2, w, h); g.shadowColor = 'transparent'; g.fillStyle = id === 'sellos' ? '#e6dfcf' : '#1b1b1b'; const n = Math.round(w / 8), v = Math.round(h / 8); for (let i = 0; i <= n; i++) for (const q of [-h / 2, h / 2]) { g.beginPath(); g.arc(-w / 2 + (i * w) / n, q, 2.5, 0, 7); g.fill(); } for (let i = 0; i <= v; i++) for (const q of [-w / 2, w / 2]) { g.beginPath(); g.arc(q, -h / 2 + (i * h) / v, 2.5, 0, 7); g.fill(); } paisaje(g, -w / 2 + 7, -h / 2 + 7, w - 14, h - 14); g.restore(); };
    if (id === 'sello') uno(W / 2, H / 2, 130, 96, 0); else { uno(54, H / 2, 58, 76, -0.06); uno(116, H / 2, 58, 76, 0.05); } return;
  }
  const [x, y, w, h] = hoja(id === 'negro' ? '#050505' : '#fbfaf7', 142, 104); if (id === 'negro') { g.strokeStyle = '#4a4a4a'; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); } paisaje(g, x + 15, y + 15, w - 30, h - 30);
}
