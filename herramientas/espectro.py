"""Color de la luz que sale de un prisma de vidrio BK7, calculado con datos físicos públicos.

Observador CIE 1931, luz de día D65 y la fórmula de Sellmeier del BK7. Escribe en src/motor/espectro.js la suma
acumulada del espectro en Rec.2020: restando dos puntos se obtiene el color de una rendija (o un sol) de cualquier ancho.
"""
import sys
import numpy as np, colour

l = np.arange(400, 701, 1.0); um = l / 1000
n = np.sqrt(1 + sum(b * um**2 / (um**2 - c) for b, c in ((1.03961212, 0.00600069867), (0.231792344, 0.0200179144), (1.01046945, 103.560653))))
t = -1 + 2 * (n - n[-1]) / (n[0] - n[-1])            # -1: rojo de 700 nm; 1: violeta de 400 nm
cmf = colour.MSDS_CMFS['CIE 1931 2 Degree Standard Observer'].copy().align(colour.SpectralShape(400, 700, 1)).values
luz = colour.SDS_ILLUMINANTS['D65'].copy().align(colour.SpectralShape(400, 700, 1)).values
rgb = (cmf * luz[:, None]) @ colour.RGB_COLOURSPACES['ITU-R BT.2020'].matrix_XYZ_to_RGB.T
# Los colores puros no caben en ninguna pantalla: se acercan al blanco lo justo para que no haya luz negativa.
rgb -= np.minimum(rgb.min(1), 0)[:, None]
N = int(sys.argv[1]) if len(sys.argv) > 1 else 33
x = np.linspace(-1, 1, N); o = np.argsort(t); acum = np.vstack([np.zeros(3), np.cumsum(rgb[o], 0)]); tt = np.r_[-1.0001, t[o]]
T = np.stack([np.interp(x, tt, acum[:, c]) for c in range(3)], 1); T /= T[-1]
lineas = ',\n  '.join(', '.join(f'vec3({r:.4f}, {g:.4f}, {b:.4f})' for r, g, b in T[i:i + 4]) for i in range(0, N, 4))
open('src/motor/espectro.js', 'w', encoding='utf8', newline='\n').write(f"""// Generado por herramientas/espectro.py: no editar a mano.
// Luz de día abierta por un prisma de vidrio BK7, del rojo (-1) al violeta (1), sumada desde el rojo. Rec.2020 lineal.
export const N_ESPECTRO = {N};
export const ESPECTRO_ACUMULADO = `
  {lineas}`;
""")
d = np.diff(T, axis=0) * (N - 1) / 2; print(np.round(d[::4], 2))
