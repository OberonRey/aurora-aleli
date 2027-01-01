// La ayuda: entiende preguntas normales y no nombra botones que ya no existen.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { RESPUESTAS, SUGERENCIAS } from '../src/ayuda/respuestas.js'; import { casi, indice, raiz } from '../src/ayuda/buscar.js';
const busca = indice(RESPUESTAS, { video: 'video' });
test('encuentra la respuesta con palabras normales', () => {
  for (const [q, r] of [['hacer la piel mas suave', 'Retocar la piel'], ['efecto arcoiris', 'Poner un prisma o un arcoíris'], ['quitar una persona del fondo', 'Quitar una mancha o un grano'], ['donde se guardan mis fotos', 'Guardar mi trabajo'], ['¿cómo quito el ruido?', 'Quitar el ruido de una foto'], ['quiero recortar la foto', 'Recortar una foto'], ['mi foto esta torcida', 'Enderezar una foto torcida'], ['como le pongo musica al video', 'Poner música al vídeo'], ['poner marca de agua', 'Poner una marca de agua'], ['pasar a blanco y negro', 'Pasar una foto a blanco y negro'], ['como hago subtitulos', 'Crear subtítulos'], ['desenfocar el fondo', 'Desenfocar el fondo'], ['conectar con lightrom', 'Usar la app con Lightroom'], ['hacer un libro', 'Hacer un libro de fotos'], ['grabar mi voz', 'Grabar mi voz en el vídeo']]) assert.ok(busca(q).slice(0, 2).some((x) => x.r.pregunta === r), `${q} → ${busca(q)[0]?.r.pregunta}`);
});
test('las terminaciones y las faltas pequeñas no estorban', () => { assert.equal(raiz('recortar'), raiz('recorte')); assert.ok(casi('lightrom', 'lightroom')); assert.ok(!casi('marco', 'libro')); });
test('cada control que señala la ayuda existe en la app', () => {
  const js = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? (f.name === 'ayuda' ? [] : js(`${d}/${f.name}`)) : /\.(js|html)$/.test(f.name) ? [fs.readFileSync(`${d}/${f.name}`, 'utf8')] : [])), todo = js('src').join('\n');
  for (const r of RESPUESTAS) for (const t of [r.ve?.mira, r.ve?.mira2, r.ve?.seccion, ...(r.ve?.abre ?? [])]) if (t) assert.ok(["'", '"', '`', '>'].some((c) => todo.includes(c + t)), `${r.pregunta}: ${t}`);
});
test('las sugerencias de cada sala tienen respuesta', () => { for (const q of Object.values(SUGERENCIAS).flat()) assert.ok(RESPUESTAS.some((r) => r.pregunta === q), q); });
