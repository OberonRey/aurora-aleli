// Subtítulos: archivos SRT y reparto de lo que se oye en renglones cómodos de leer.
const hora = (t) => { const m = Math.max(0, Math.round(t * 1000)), d = (v, n = 2) => String(v).padStart(n, '0'); return `${d(Math.floor(m / 3600000))}:${d(Math.floor(m / 60000) % 60)}:${d(Math.floor(m / 1000) % 60)},${d(m % 1000, 3)}`; };
export const aSrt = (l) => [...l].sort((a, b) => a.de - b.de).map((s, i) => `${i + 1}\r\n${hora(s.de)} --> ${hora(s.a)}\r\n${s.t.trim().replace(/\n+/g, '\r\n')}\r\n`).join('\r\n');
/** Lee un SRT o un VTT. Devuelve [{ de, a, t }]. */
export function deSrt(texto) {
  const H = String.raw`(?:(\d+):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})`, re = new RegExp(`${H}\\s*-->\\s*${H}`), s = (h, m, x, d) => +(h ?? 0) * 3600 + +m * 60 + +x + +d.padEnd(3, '0') / 1000, l = [];
  for (const b of texto.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) { const r = b.split('\n'), i = r.findIndex((x) => re.test(x)); if (i < 0) continue; const m = r[i].match(re), t = r.slice(i + 1).join('\n').replace(/<[^>]*>|\{\\[^}]*\}/g, '').trim(), de = s(...m.slice(1, 5)), a = s(...m.slice(5, 9)); if (t && a > de) l.push({ de, a, t }); } return l.sort((a, b) => a.de - b.de);
}
/** Parte una frase larga en trozos de hasta `max` letras, a ser posible tras una pausa, y reparte su tiempo según lo que ocupan. */
export function parteFrase({ de, a, t }, max = 42) {
  t = t.trim().replace(/\s+/g, ' '); if (!t) return []; const n = Math.ceil(t.length / max); if (n < 2) return [{ de, a, t }]; const meta = t.length / n, l = []; let r = '';
  for (const p of t.split(' ')) { const q = r ? `${r} ${p}` : p; if (r && (q.length > max || (r.length >= meta * 0.6 && /[.,;:!?…]$/.test(r)) || r.length >= meta * 1.15)) { l.push(r); r = p; } else r = q; } if (r) l.push(r);
  const suma = l.reduce((s, x) => s + x.length, 0); let c = de; return l.map((x) => { const d = ((a - de) * x.length) / suma, s = { de: +c.toFixed(2), a: +(c + d).toFixed(2), t: x }; c += d; return s; });
}
/** Aspecto de fábrica de los subtítulos. */
export const ESTILO_SUBS = { tam: 5, y: 0.84, fondo: '', color: '#ffffff', fuente: 'Segoe UI', peso: 700 };
