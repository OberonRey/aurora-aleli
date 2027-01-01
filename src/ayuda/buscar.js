// Encuentra la respuesta a una pregunta escrita con cualquier palabra. Todo ocurre aquí: no hay Internet ni modelos.
const VACIAS = new Set('a al ante como con cual cuales cuando de del desde donde e el ella en entre era es esa ese eso esta estan estar este esto estoy fue ha hace hacer hacerlo haces hacia hago han hay la las le les lo los mas me mi mis muy necesito ni nos o otra otro para pero por porque pueda puede puedes puedo que quiero se sea ser si sin sirve sobre solo son su sus tal tambien te tengo ti tiene tienen todo tu tus u un una unas uno unos usar uso va ver vez voy y ya yo app aplicacion programa aurora aleli favor ayuda ayudame dime saber explicame algo cosa manera forma'.split(' '));
/** Palabras que se usan para lo mismo. Basta una de cada grupo para encontrar las demás. */
const IGUALES = [
  'quitar eliminar borrar suprimir quito borro elimino', 'poner añadir agregar meter incluir insertar pongo añado agrego meto colocar', 'cambiar modificar ajustar editar variar cambio', 'guardar salvar exportar descargar sacar guardo saco bajar',
  'aclarar iluminar brillo clara luminosa oscura oscuridad', 'oscurecer oscura', 'recortar cortar encuadrar recorte corto', 'enderezar nivelar torcida inclinada chueca recta', 'girar rotar voltear giro roto',
  'musica cancion tema audio melodia', 'sonido efecto ruidito audio', 'voz hablar narrar narracion locucion microfono', 'subtitulos captions transcribir', 'texto letras titulo palabras escribir frase escribo', 'video reel clip pelicula reels montaje',
  'foto imagen fotografia retrato', 'persona sujeto gente modelo cara rostro', 'fondo atras detras', 'desenfocar borroso bokeh difuminar desenfoque blur', 'nitidez enfocar nitida definida sharpen', 'ruido granulado denoise iso', 'mancha grano espinilla polvo',
  'pelicula filtro look estilo carrete rollo analogico film', 'preajuste preset', 'marco borde polaroid', 'logo firma watermark', 'luz luces foco lampara iluminacion', 'color colores tono tonalidad', 'piel cutis', 'carpeta directorio', 'varias muchas todas lote tanda', 'comparar comparacion diferencia',
  'instagram insta ig redes tiktok', 'libro album fotolibro', 'moodboard tablero', 'calendario agenda', 'atajo tecla shortcut', 'copia respaldo backup', 'abrir cargar importar subir abro', 'zoom acercar ampliar alejar', 'lenta ralentizar slow', 'arcoiris prisma', 'deshacer revertir atras', 'perdida falta desaparecio', 'brillar brillo resplandor glow',
];
export const llano = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9:]+/g, ' ').trim();
/** La palabra sin su terminación: «recortar», «recorto» y «recorte» quedan igual. */
export const raiz = (w) => (w.length < 4 || /\d/.test(w) ? w : w.match(/^(.{3,}?)(?:aciones|acion|iciones|icion|ciones|cion|amiento|imiento|ando|iendo|(?:ar|er|ir)(?:me|te|se|l[aeo]s?)|ad[ao]s?|id[ao]s?|ar|er|ir|es|as|os|[aeos])$/)?.[1] ?? w);
const grupos = new Map(); IGUALES.forEach((g, i) => { for (const w of llano(g).split(' ')) { const r = raiz(w); (grupos.get(r) ?? grupos.set(r, new Set()).get(r)).add(i); } });
const palabras = (s) => [...new Set(llano(s).split(' '))].filter((w) => w && !VACIAS.has(w) && (w.length > 1 || /\d/.test(w))).map((w) => ({ w, r: raiz(w), g: grupos.get(raiz(w)) }));
/** Si dos palabras se diferencian en una sola letra, cambiada, de más, de menos o bailada. */
export function casi(a, b) {
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false; if (a.length > b.length) [a, b] = [b, a]; let i = 0; while (i < a.length && a[i] === b[i]) i++;
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1); return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}
const parecido = (q, x) => (q.w === x.w ? 1 : q.r === x.r ? 0.9 : casi(q.w, x.w) ? 0.7 : q.g && x.g && [...q.g].some((k) => x.g.has(k)) ? 0.62 : 0);

/** Prepara las respuestas y devuelve la función que busca: [{ r, nota }], de mejor a peor, con la nota de 0 a 1. */
export function indice(respuestas, nombres = {}) {
  const l = respuestas.map((r) => ({ r, campos: [[3, palabras(r.pregunta)], [2.3, palabras(`${r.claves} ${nombres[r.ve?.sala] ?? ''}`)], [0.8, palabras([...r.pasos, r.nota ?? ''].join(' '))]] }));
  return (texto, { sala = '', previa = '' } = {}) => {
    let q = palabras(texto); if (previa && (/^(y|e)\s/.test(llano(texto)) || !q.length)) q = [...q, ...palabras(previa).filter((p) => !q.some((x) => x.r === p.r)).map((p) => ({ ...p, peso: 0.4 }))]; if (!q.length) return [];
    const mejor = l.map((e) => q.map((p) => { let m = 0; for (const [peso, ws] of e.campos) for (const x of ws) m = Math.max(m, peso * parecido(p, x)); return m; }));
    // Una palabra que sale en todas partes («foto») dice poco; una que solo sale en una respuesta, mucho. Las desconocidas pesan como una corriente.
    const pesos = q.map((p, k) => { const n = mejor.reduce((s, f) => s + (f[k] > 1.2), 0); return (p.peso ?? 1) * (n ? Math.log(1 + l.length / n) : 1.5); }), total = pesos.reduce((s, v) => s + v, 0) * 3;
    return l.map((e, i) => {
      const titulo = e.campos[0][1], cubre = titulo.filter((x) => q.some((p) => parecido(p, x) > 0.6)).length / Math.max(1, titulo.length);
      return { r: e.r, nota: (mejor[i].reduce((s, v, k) => s + v * pesos[k], 0) / total) * (0.82 + 0.18 * cubre) * (e.r.menor ? 0.86 : 1) * (sala && e.r.ve?.sala === sala ? 1.08 : 1) };
    }).filter((x) => x.nota > 0.12).sort((a, b) => b.nota - a.nota);
  };
}
