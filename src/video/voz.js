// Voz grabada con el micrófono y cuándo se está hablando, para bajar la música.
/** Tramos [inicio, fin], en segundos, en que una señal suena de verdad. Los silencios de menos de 0,9 s no cortan el tramo. */
export function habla(x, hz) {
  const n = Math.round(hz * 0.05), e = []; for (let i = 0; i + n <= x.length; i += n) { let s = 0; for (let j = 0; j < n; j += 2) s += x[i + j] ** 2; e.push(Math.sqrt((2 * s) / n)); } if (!e.length) return []; const alto = [...e].sort((a, b) => a - b)[Math.floor(e.length * 0.95)], corte = Math.max(0.008, alto * 0.14), l = [];
  e.forEach((v, i) => { if (v < corte) return; const a = i * 0.05, z = a + 0.05; if (l.length && a - l.at(-1)[1] < 0.9) l.at(-1)[1] = z; else l.push([a, z]); }); return l.filter(([a, z]) => z - a >= 0.15);
}
/** Junta los tramos de varias voces; entre dos tiene que haber tiempo para que la música vuelva a subir. */
export function junta(l) { const s = []; for (const [a, z] of [...l].sort((p, q) => p[0] - q[0])) { if (s.length && a - s.at(-1)[1] < 0.9) s.at(-1)[1] = Math.max(s.at(-1)[1], z); else s.push([a, z]); } return s; }

/** Abre el micrófono y empieza a grabar. Devuelve { parar(), cancelar(), t0 }; `parar` da el archivo. */
export async function graba() {
  let flujo; try { flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); } catch (e) { throw new Error(e.name === 'NotFoundError' ? 'No encuentro ningún micrófono conectado.' : e.name === 'NotAllowedError' ? 'Windows no deja usar el micrófono. Actívalo en Configuración › Privacidad › Micrófono.' : 'No se puede abrir el micrófono.'); }
  const r = new MediaRecorder(flujo, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 160000 }), partes = [], suelta = () => flujo.getTracks().forEach((t) => t.stop()); r.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
  await new Promise((si, no) => { r.onstart = si; r.onerror = () => no(new Error('No se puede grabar con este micrófono.')); r.start(); }).catch((e) => { suelta(); throw e; }); const t0 = performance.now(), fin = new Promise((si) => { r.onstop = () => { suelta(); si(new Blob(partes, { type: 'audio/webm' })); }; });
  const parar = () => { if (r.state !== 'inactive') r.stop(); return fin; }; return { t0, parar, cancelar: parar };
}
