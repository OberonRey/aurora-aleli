// Perfil de color del archivo exportado. Los tres se aplican igual en JPG, PNG, TIFF y WebP.
/** `m`: de sRGB lineal a los primarios del perfil, por filas. */
export const PERFILES = {
  srgb: { nombre: 'sRGB', detalle: 'El de siempre: redes, web y casi todo.' },
  p3: { nombre: 'Display P3', n: 1, m: [0.8224620, 0.1775380, 0, 0.0331942, 0.9668058, 0, 0.0170826, 0.0723974, 0.9105199], detalle: 'Para móviles y pantallas modernas.' },
  adobe: { nombre: 'Adobe RGB', n: 2, m: [0.7151256, 0.2848744, 0, 0, 1, 0, 0, 0.0411619, 0.9588381], detalle: 'Para imprentas que lo pidan. En la web los colores pueden verse apagados.' },
};
