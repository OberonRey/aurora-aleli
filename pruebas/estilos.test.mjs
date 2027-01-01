// Las clases que comparten varias salas no pueden recibir reglas pensadas para una sola.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const css = fs.readFileSync('src/estilos.css', 'utf8');
test('ninguna regla suelta estira los lienzos del panel de Revelar', () => {
  for (const c of ['hoja', 'hueco', 'seccion', 'panel', 'opciones']) assert.doesNotMatch(css, new RegExp(`^\\.${c} canvas\\b`, 'm'), `.${c} canvas`);
});
test('las llaves de la hoja de estilos están equilibradas', () => assert.equal(css.split('{').length, css.split('}').length));
test('los días de otro mes ocupan su hueco en el calendario', () => {
  const js = fs.readFileSync('src/salas/calendario.js', 'utf8'), clase = js.match(/`dia\$\{[^}]*' ([\w-]+)'/)[1];
  assert.doesNotMatch(css, new RegExp(`^\\.${clase}\\s*\\{[^}]*display:\\s*none`, 'm'));
});
const retro = fs.readFileSync('src/retro/retro.css', 'utf8');
test('el tema retro no toca el oscuro y sus grises junto a la foto no tienen tinte', () => {
  assert.equal(retro.split('{').length, retro.split('}').length);
  for (const l of retro.split('\n')) if (/^[^/\s@:}].*\{/.test(l)) for (const s of l.split('{')[0].replace(/\((?:[^()]|\([^()]*\))*\)/g, '').split(',')) assert.match(s, /\[data-tema="retro"\]/, l);
  for (const v of ['mesa', 'pantalla']) assert.match(retro, new RegExp(`--${v}: #(..)\\1\\1;`));
  assert.match(retro, /:is\(\.fondo-rejilla, \.muro\) \{ background: #(..)\1\1;/);
});
test('los textos del tema retro se leen sobre su fondo', () => {
  const luz = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const c = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }, de = (n) => retro.match(new RegExp(`--${n}: (#\\w{6})`))[1];
  for (const [a, b] of [[de('texto'), de('panel')], [de('suave'), de('panel')], [de('suave'), de('alto')], [de('vivo'), de('sol')], ['#ffffff', de('azul')], [de('texto'), de('rosa')], [de('texto'), de('naranja')]]) assert.ok(c(a, b) >= 4.5, `${a} sobre ${b}: ${c(a, b).toFixed(2)}`);
});
