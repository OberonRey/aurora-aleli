/** Escena sintética: cielo con degradado, luces nocturnas, tonos de piel, color y escala de grises. */
export function imagenDePrueba() {
  const w = 3000, h = 2000, l = new OffscreenCanvas(w, h), c = l.getContext('2d');
  const cielo = c.createLinearGradient(0, 0, 0, 1300);
  [[0, '#1d3557'], [0.45, '#5b7fa6'], [0.75, '#e0a878'], [1, '#ffe2b0']].forEach(([p, k]) => cielo.addColorStop(p, k));
  c.fillStyle = cielo; c.fillRect(0, 0, w, h);
  c.fillStyle = '#fffdf2'; c.beginPath(); c.arc(2250, 1020, 90, 0, 7); c.fill();
  const monte = (base, alto, color, f) => {
    c.fillStyle = color; c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w; x += 10) c.lineTo(x, base - alto * (Math.sin(x / f) * 0.6 + Math.sin(x / (f * 0.37) + 1) * 0.4));
    c.lineTo(w, h); c.fill();
  };
  monte(1180, 90, '#6f7f8f', 420); monte(1290, 80, '#3f5a48', 300); monte(1400, 50, '#22301f', 230);
  c.fillStyle = '#15171a'; c.fillRect(260, 760, 520, 740); c.fillRect(860, 960, 380, 540);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) {
    if ((i * 7 + j * 5) % 3) { c.fillStyle = (i + j) % 4 ? '#ffd78a' : '#fff6df'; c.fillRect(300 + i * 80, 800 + j * 82, 38, 48); }
  }
  for (let i = 0; i < 9; i++) { c.fillStyle = '#fffbe8'; c.beginPath(); c.arc(1320 + i * 95, 1360 + (i % 3) * 14, 9, 0, 7); c.fill(); }
  const fila = (colores, y, alto) => colores.forEach((k, i) => { c.fillStyle = k; c.fillRect((i * w) / colores.length, y, w / colores.length + 1, alto); });
  fila(['#f3d3bd', '#e0ac8a', '#c68863', '#9a6242', '#6b4029', '#3f261a', '#735244', '#627a9d', '#576c43', '#8580b1', '#67bdaa', '#d67e2c'], 1540, 160);
  fila(['#505ba6', '#c15a63', '#5e3c6c', '#9dbc40', '#e0a32e', '#383d96', '#469449', '#af363c', '#e7c71f', '#bb5695', '#0885a1', '#ff2a1a'], 1700, 160);
  const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#000'); g.addColorStop(1, '#fff');
  c.fillStyle = g; c.fillRect(0, 1860, w, 140);
  return l.convertToBlob({ type: 'image/png' });
}
