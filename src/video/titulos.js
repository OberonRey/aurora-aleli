// Títulos preparados: uno o varios textos con su sitio, su letra y su entrada. Después se editan como cualquier otro.
import { TEXTO } from '../lamina.js';

const t = (texto, x) => ({ ...TEXTO, t: texto, ...x });
export const TITULOS = {
  portada: { nombre: 'Portada', textos: [t('Tu título', { tam: 15, y: 0.47, anima: 'mascara' }), t('Una línea debajo', { tam: 4.6, y: 0.56, anima: 'aparece', espera: 0.5 })] },
  detras: { nombre: 'Detrás de la persona', textos: [t('VERANO', { tam: 25, y: 0.3, ancho: 1, peso: 700, fuente: 'Bahnschrift', anima: 'sube', detras: true })] },
  nombres: { nombre: 'Nombres y fecha', textos: [t('Ana y Leo', { tam: 13, y: 0.46, fuente: 'Palatino Linotype', anima: 'foco' }), t('14 DE JUNIO', { tam: 3.6, y: 0.545, peso: 600, fuente: 'Bahnschrift', anima: 'espacio', espera: 0.4 })] },
  rotulo: { nombre: 'Rótulo', textos: [t('Nombre', { tam: 6, x: 0.44, y: 0.79, al: 'left', ancho: 0.76, peso: 700, fuente: 'Bahnschrift', color: '#141414', fondo: '#ffffff', anima: 'barrido' }), t('Lugar o cargo', { tam: 4, x: 0.44, y: 0.845, al: 'left', ancho: 0.76, fuente: 'Bahnschrift', color: '#ffffff', fondo: '#141414', anima: 'barrido', espera: 0.25 })] },
  letras: { nombre: 'Letra a letra', textos: [t('Hola', { tam: 20, y: 0.5, peso: 700, anima: 'letras' })] },
  cine: { nombre: 'Cine', textos: [t('EL TÍTULO', { tam: 7, y: 0.5, fuente: 'Bahnschrift', anima: 'espacio' })] },
  enfoque: { nombre: 'Enfoque', textos: [t('Un momento', { tam: 12, y: 0.5, anima: 'foco' })] },
  frase: { nombre: 'Frase', textos: [t('Escribe aquí una frase que se lea palabra a palabra', { tam: 7.4, y: 0.5, ancho: 0.78, inter: 1.24, anima: 'palabras' })] },
  final: { nombre: 'Final', textos: [t('Gracias', { tam: 13, y: 0.45, anima: 'mascara' }), t('@tunombre', { tam: 4.4, y: 0.54, fuente: 'Bahnschrift', anima: 'aparece', espera: 0.5 })] },
};
/** Los textos de un título, colocados entre `de` y `a`. */
export const ponTitulo = (id, de, a) => TITULOS[id].textos.map(({ espera = 0, ...x }) => ({ ...x, de: +Math.min(a - 0.3, de + espera).toFixed(2), a: +a.toFixed(2) }));
