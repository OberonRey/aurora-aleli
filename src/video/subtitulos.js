// Subtítulos: archivos SRT y reparto de lo que se oye en renglones cómodos de leer.
const hora = (t) => { const m = Math.max(0, Math.round(t * 1000)), d = (v, n = 2) => String(v).padStart(n, '0'); return `${d(Math.floor(m / 3600000))}:${d(Math.floor(m / 60000) % 60)}:${d(Math.floor(m / 1000) % 60)},${d(m % 1000, 3)}`; };
export const aSrt = (l) => [...l].sort((a, b) => a.de - b.de).map((s, i) => `${i + 1}\r\n${hora(s.de)} --> ${hora(s.a)}\r\n${s.t.trim().replace(/\n+/g, '\r\n')}\r\n`).join('\r\n');
/** Lee un SRT o un VTT. Devuelve [{ de, a, t }]. */
export function deSrt(texto) {
  const H = String.raw`(?:(\d+):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})`, re = new RegExp(`${H}\\s*-->\\s*${H}`), s = (h, m, x, d) => +(h ?? 0) * 3600 + +m * 60 + +x + +d.padEnd(3, '0') / 1000, l = [];
  for (const b of texto.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) { const r = b.split('\n'), i = r.findIndex((x) => re.test(x)); if (i < 0) continue; const m = r[i].match(re), t = r.slice(i + 1).join('\n').replace(/<[^>]*>|\{\\[^}]*\}/g, '').trim(), de = s(...m.slice(1, 5)), a = s(...m.slice(5, 9)); if (t && a > de) l.push({ de, a, t }); } return l.sort((a, b) => a.de - b.de);
}
const ENLACE = new Set('a al ante bajo con como cuando de del desde donde e el en entre es la las le les lo los me mi mis muy ni no nos o para pero por porque que se sin sobre su sus te tu tus u un una unas unos y ya the of and to in an for with on at i is my your our is are'.split(' '));
/**
 * Parte una frase larga en trozos de hasta `max` letras y reparte su tiempo según lo que ocupan. Busca trozos parecidos, prefiere
 * cortar tras una pausa y evita acabar en una palabra de enlace («de», «la», «que»).
 */
export function parteFrase({ de, a, t }, max = 42) {
  const ps = t.trim().split(/\s+/).filter(Boolean), N = ps.length; if (!N) return []; const todo = ps.join(' '); if (todo.length <= max) return [{ de, a, t: todo }];
  const meta = todo.length / Math.ceil(todo.length / max), mejor = [{ c: 0 }];
  for (let j = 1; j <= N; j++) {
    let largo = -1, b = null; const fin = ps[j - 1], pena = j === N ? 0 : /[.!?…]$/.test(fin) ? -0.35 : /[,;:]$/.test(fin) ? -0.2 : ENLACE.has(fin.toLowerCase().replace(/[^\p{L}]/gu, '')) ? 0.9 : 0;
    for (let i = j - 1; i >= 0; i--) { largo += ps[i].length + 1; if (largo > max && i < j - 1) break; const c = mejor[i].c + 0.12 + (largo < 9 ? 0.25 : 0) + ((largo - meta) / meta) ** 2 + pena; if (!b || c < b.c) b = { c, i }; } mejor[j] = b;
  }
  const l = []; for (let j = N; j > 0; j = mejor[j].i) l.unshift(ps.slice(mejor[j].i, j).join(' '));
  const suma = l.reduce((s, x) => s + x.length, 0); let c = de; return l.map((x) => { const d = ((a - de) * x.length) / suma, s = { de: +c.toFixed(2), a: +(c + d).toFixed(2), t: x }; c += d; return s; });
}
/** Aspecto de fábrica de los subtítulos. */
export const ESTILO_SUBS = { tam: 5, y: 0.84, fondo: '', color: '#ffffff', fuente: 'Segoe UI', peso: 700 };
