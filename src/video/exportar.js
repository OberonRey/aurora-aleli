// Convierte un montaje en un MP4: pinta cada cuadro, lo codifica en la tarjeta gráfica y le añade el sonido.
import { crearMp4 } from './mp4.js';
import { conectar } from './sonido.js';

const CICP = { p: { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9 }, t: { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }, m: { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 } };
async function sonido(piezas, total, avance) {
  const con = piezas.filter((p) => p.buffer && p.vol > 0); if (!con.length || !('AudioEncoder' in window)) return null; const hz = 48000, ctx = new OfflineAudioContext(2, Math.ceil(total * hz), hz); conectar(ctx, con, 0, 0); const b = await ctx.startRendering(); let lim = 0; const L = b.getChannelData(0), R = b.getChannelData(1); for (let i = 0; i < L.length; i++) lim = Math.max(lim, Math.abs(L[i]), Math.abs(R[i])); const k = lim > 0.99 ? 0.99 / lim : 1;
  const conf = { codec: 'mp4a.40.2', sampleRate: hz, numberOfChannels: 2, bitrate: 192000 }; if (!(await AudioEncoder.isConfigSupported(conf)).supported) throw new Error('Este Windows no puede codificar el sonido en AAC.');
  const muestras = []; let asc, mal, porMuestra = 1024; const e = new AudioEncoder({ output: (c, m) => { if (m?.decoderConfig?.description) asc = new Uint8Array(m.decoderConfig.description.slice ? m.decoderConfig.description.slice(0) : m.decoderConfig.description); const d = new Uint8Array(c.byteLength); c.copyTo(d); muestras.push({ d }); if (c.duration) porMuestra = Math.round((c.duration * hz) / 1e6); }, error: (x) => { mal = x; } }); e.configure(conf);
  for (let i = 0; i < L.length; i += 4800) { const n = Math.min(4800, L.length - i), d = new Float32Array(n * 2); for (let j = 0; j < n; j++) { d[j] = L[i + j] * k; d[n + j] = R[i + j] * k; } const a = new AudioData({ format: 'f32-planar', sampleRate: hz, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / hz) * 1e6), data: d }); e.encode(a); a.close(); } await e.flush(); e.close(); if (mal) throw mal; if (!asc) throw new Error('No se pudo codificar el sonido.'); avance?.(); return { hz, canales: 2, asc, porMuestra, muestras };
}
/** `cuadro(c, t)` pinta el instante t en un lienzo de ancho × alto. `sigue()` permite parar: entonces devuelve null. */
export async function exportarVideo({ ancho, alto, fps = 30, total, cuadro, piezas, avance = () => {}, sigue = () => true }) {
  if (!('VideoEncoder' in window)) throw new Error('Este Windows no puede crear vídeo H.264.'); const px = ancho * alto, codec = px > 2.1e6 ? 'avc1.640033' : 'avc1.640028', base = { codec, width: ancho, height: alto, framerate: fps, bitrate: Math.round(px * fps * 0.23), bitrateMode: 'variable', latencyMode: 'quality', avc: { format: 'avc' } };
  let conf; for (const h of ['prefer-hardware', 'no-preference', 'prefer-software']) { const c = { ...base, hardwareAcceleration: h }; if ((await VideoEncoder.isConfigSupported(c).catch(() => ({}))).supported) { conf = c; break; } } if (!conf) throw new Error('Tu tarjeta gráfica no admite este tamaño de vídeo. Prueba con 1080p.');
  const audio = await sonido(piezas, total), muestras = []; let avcC, color, mal, ultimo = -1; const e = new VideoEncoder({ output: (c, m) => { const d = m?.decoderConfig; if (d?.description) { avcC = new Uint8Array(ArrayBuffer.isView(d.description) ? d.description.buffer.slice(d.description.byteOffset, d.description.byteOffset + d.description.byteLength) : d.description.slice(0)); const s = d.colorSpace; if (s) color = [CICP.p[s.primaries] ?? 1, CICP.t[s.transfer] ?? 1, CICP.m[s.matrix] ?? 1, !!s.fullRange]; } if (c.timestamp <= ultimo) mal = new Error('El vídeo llegó desordenado.'); ultimo = c.timestamp; const b = new Uint8Array(c.byteLength); c.copyTo(b); muestras.push({ d: b, clave: c.type === 'key' }); }, error: (x) => { mal = x; } }); e.configure(conf);
  const l = new OffscreenCanvas(ancho, alto), g = l.getContext('2d', { alpha: false }), N = Math.max(1, Math.round(total * fps));
  try {
    for (let i = 0; i < N; i++) {
      if (!sigue()) return null; if (mal) throw mal; g.setTransform(1, 0, 0, 1, 0, 0); await cuadro(g, i / fps, ancho, alto); const f = new VideoFrame(l, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) }); e.encode(f, { keyFrame: i % (fps * 2) === 0 }); f.close(); while (e.encodeQueueSize > 6 && !mal) await new Promise((r) => setTimeout(r, 1)); if (i % 5 === 0) { avance((i + 1) / N); await new Promise((r) => setTimeout(r)); }
    }
    await e.flush(); if (mal) throw mal; if (!avcC) throw new Error('No se pudo codificar el vídeo.');
  } finally { if (e.state !== 'closed') e.close(); }
  return new Blob(crearMp4({ ancho, alto, fps, avcC, color, muestras }, audio), { type: 'video/mp4' });
}
