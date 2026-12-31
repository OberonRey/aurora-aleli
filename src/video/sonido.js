// Sonido del vídeo: pulso de la música y mezcla final.
/** Tiempos de los golpes de una canción, en segundos. `x` es una señal mono. */
export function golpes(x, hz) {
  const salto = Math.round(hz / 100), n = Math.floor(x.length / salto) - 1; if (n < 200) return []; const env = new Float32Array(n); let bajo = 0; const k = 1 - Math.exp((-2 * Math.PI * 180) / hz);
  // Fuerza de graves y de toda la señal cada 10 ms; lo que cuenta es cuánto sube.
  const a = new Float32Array(n), b = new Float32Array(n); for (let i = 0; i < n; i++) { let g = 0, t = 0; for (let j = 0; j < salto; j++) { const v = x[i * salto + j]; bajo += k * (v - bajo); g += bajo * bajo; t += v * v; } a[i] = Math.log(1e-6 + g / salto); b[i] = Math.log(1e-6 + t / salto); }
  for (let i = 3; i < n; i++) env[i] = Math.max(0, a[i] - a[i - 3]) + 0.6 * Math.max(0, b[i] - b[i - 3]); let m = 0; for (const v of env) m += v; m /= n; for (let i = 0; i < n; i++) env[i] = Math.max(0, env[i] - m); if (m < 1e-4) return [];
  // Periodo entre 70 y 170 pulsos por minuto.
  const L = Math.min(n, 6000); let mejor = 50, alto = -1; for (let p = 35; p <= 86; p++) { let s = 0; for (let i = 0; i + 2 * p < L; i++) s += env[i] * (env[i + p] + 0.5 * env[i + 2 * p]); s *= Math.exp(-0.5 * (Math.log2(p / 50) / 0.7) ** 2) / (L - 2 * p); if (s > alto) { alto = s; mejor = p; } }
  // A ocho pulsos de distancia se afina mucho mejor el periodo.
  { let q0 = mejor, s0 = -1; for (let q = mejor - 1; q <= mejor + 1.001; q += 0.1) { const l = Math.round(q * 8); let s = 0; for (let i = 1; i + l + 1 < L; i++) s += env[i] * (env[i + l] + 0.5 * env[i + l - 1] + 0.5 * env[i + l + 1]); s /= Math.max(1, L - l); if (s > s0) { s0 = s; q0 = q; } } mejor = q0; }
  let fase = 0, f0 = -1; for (let o = 0; o < mejor; o++) { let s = 0; for (let j = 0; o + j * mejor < Math.min(n, 1500); j++) { const i = Math.round(o + j * mejor); s += env[i] + 0.5 * (env[i + 1] ?? 0) + 0.5 * (env[i - 1] ?? 0); } if (s > f0) { f0 = s; fase = o; } }
  const sale = []; for (let x0 = fase; x0 < n;) { const i = Math.round(x0); let j = i, v = -1; for (let q = Math.max(0, i - 5); q <= Math.min(n - 1, i + 5); q++) { const w = env[q] - 0.02 * Math.abs(q - i); if (w > v) { v = w; j = q; } } const r = env[j] > 0.2 ? j : i; sale.push(r / 100); x0 += mejor + (r - x0) * 0.3; } return sale;
}
/** Encaja duraciones en los golpes: cada foto cambia en uno, sin bajar de `min` segundos. */
export function alPulso(dur, pulsos, min = 0.25) {
  if (pulsos.length < 2) return dur; const media = (pulsos.at(-1) - pulsos[0]) / (pulsos.length - 1), p = [...pulsos]; const total = dur.reduce((s, v) => s + v, 0); while (p.at(-1) < total * 2 + 10) p.push(p.at(-1) + media);
  let t = 0, i = 0; return dur.map((d) => { const meta = t + d; while (i < p.length - 1 && p[i] < t + min) i++; while (i < p.length - 1 && Math.abs(p[i + 1] - meta) <= Math.abs(p[i] - meta)) i++; const n = p[i] - t; t = p[i]; i++; return +n.toFixed(3); });
}
const decodificados = new Map();
/** Sonido de un archivo, o null si no tiene. */
export function decodificar(url) { if (!decodificados.has(url)) decodificados.set(url, (async () => { const r = await fetch(url); if (r.status === 413) throw new Error('El archivo es demasiado grande para leer su sonido.'); if (!r.ok) throw new Error('No se encuentra el archivo de sonido.'); const d = await r.arrayBuffer(); try { return await new OfflineAudioContext(2, 48000, 48000).decodeAudioData(d); } catch { return null; } })()); decodificados.get(url).catch(() => decodificados.delete(url)); return decodificados.get(url); }
export const mono = (b) => { const a = b.getChannelData(0), o = new Float32Array(a.length), c = b.numberOfChannels > 1 ? b.getChannelData(1) : a; for (let i = 0; i < a.length; i++) o[i] = (a[i] + c[i]) / 2; return o; };
/** Conecta las piezas de sonido a un contexto. `piezas`: { buffer, en, desde, dur, vol, entra, sale }. */
export function conectar(ctx, piezas, t0 = 0, cuando = ctx.currentTime) {
  const nodos = []; for (const p of piezas) { const fin = p.en + p.dur; if (fin <= t0 || !p.buffer) continue; const s = ctx.createBufferSource(), g = ctx.createGain(), salto = Math.max(0, t0 - p.en), a = cuando + Math.max(0, p.en - t0), queda = p.dur - salto; s.buffer = p.buffer; s.loop = !!p.bucle; const vol = (t) => p.vol * Math.min(1, p.entra ? t / p.entra : 1, p.sale ? Math.max(0, p.dur - t) / p.sale : 1);
    g.gain.setValueAtTime(vol(salto), a); if (p.entra && salto < p.entra) g.gain.linearRampToValueAtTime(p.vol, a + p.entra - salto); if (p.sale) { const i = Math.max(salto, p.dur - p.sale); g.gain.setValueAtTime(vol(i), a + i - salto); g.gain.linearRampToValueAtTime(0, a + queda); } s.connect(g).connect(ctx.destination); s.start(a, (p.desde + salto) % (p.bucle ? p.buffer.duration : Infinity), queda); nodos.push(s); } return nodos;
}
