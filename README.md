# Aurora Aleli

Revelado de fotos con película, para Windows. Las fotos no salen del PC: solo usa Internet, con tu permiso, para descargar los modelos de IA y avisar de versiones nuevas.

Descárgalo de [Releases](https://github.com/OberonRey/aurora-aleli/releases): el instalador lo añade al menú Inicio y el ZIP funciona sin instalar nada. Los dos existen completos, con los modelos de IA, o ligeros, que descargan cada modelo la primera vez que hace falta. Lee RAW, TIFF, JPG, PNG, WebP y AVIF. Los originales nunca se modifican.

- **Biblioteca**: carpetas, estrellas, marcas de elegida y rechazada, comparación de hasta cuatro fotos con el mismo zoom, filtros por cámara y fecha, y revelado, copia o exportación de varias fotos a la vez.
- **Revelar**: 30 películas, 22 de ellas con datos publicados, que responden a la exposición como un negativo (negros lavados con poca luz, tonos pastel con mucha) y se copian en ocho papeles, con filtros de ampliadora, preajustes propios o importados (`.cube` y `.xmp`), ajustes por zonas (pincel, degradado, círculo, sujeto, fondo, cielo, objeto, luz o color), claridad, textura y neblina, nitidez con radio y protección de zonas lisas, curvas, niveles, ruedas de color, primarios, tono de piel, medidores, luces que se colocan sobre la foto, lentes (anamórfica, clásica, tilt-shift, ojo de pez…), cristales, recorte, corrección de lente (la que traen los RAW de Sony o la de Lensfun), retrato, cámaras antiguas, marcos, sellos recortados y textos.
- **Capas**: hasta ocho, cada una con su película, grano, luz, color y efectos, sobre toda la foto, el sujeto o el fondo, con opacidad y modo de mezcla.
- **Reiluminar**: 19 ambientes que cambian la hora o el lugar de la foto (amanecer, atardecer, noche de luna, ciudad, hora azul, estudio, neón…), con luces que se colocan según la cara y se mueven sobre la foto. Separan las sombras frías de las zonas al sol, siguen el volumen de las personas y dejan resplandor en el aire.
- **Prismas**: cristal tallado, reflejo, caleidoscopio, doble, repetición y anillo delante del objetivo; el arcoíris que deja un prisma al sol y luces que se abren en colores. El color sale del espectro de la luz de día y de la dispersión del vidrio BK7, y el sujeto puede quedar sin tocar.
- **Exportar**: JPG, PNG, WebP y TIFF de 16 bits, en sRGB, Display P3 o Adobe RGB, con marca de agua, autoría dentro del archivo y nombres a tu gusto.
- **Referencias**: imágenes que guardas para inspirarte, con su paleta, y su ambiente aplicado a tu foto.
- **Tablero**: moodboard con fotos, notas y paletas de color.
- **Crear**: publicaciones de Instagram de hasta 20 láminas vistas en un teléfono, collages, mockups y libros en PDF para imprenta.
- **Vídeo**: fotos y clips en una línea de tiempo con pistas, 28 plantillas y un cambio distinto en cada corte si quieres. Los clips admiten cámara lenta y rápida, imagen congelada y las mismas películas que las fotos; el cuadro puede moverse a tu gusto o seguir a la persona. Varias canciones, tu voz grabada, sonidos incluidos y música que baja al hablar; títulos animados, texto detrás de la persona y subtítulos automáticos o en SRT. Sale en MP4, hasta 4K, en nueve formatos.
- **Calendario**: sesiones y entregas, con archivo `.ics` y hoja de sesión.

El botón de la burbuja, arriba a la derecha, abre la ayuda: pregúntale con tus palabras cómo se hace algo, te da los pasos y te lleva al control. Funciona sin Internet.

La interfaz tiene dos temas, retro y oscuro, que se cambian con el botón de arriba a la derecha. En los dos, la foto se ve sobre un gris neutro.

Carpetas, estrellas y ajustes se guardan en `Datos`, junto al programa si esa carpeta existe o se puede crear, y si no en `%LOCALAPPDATA%\Aurora Aleli`.

Cada foto se reconoce también por su contenido: si le cambias el nombre o la mueves dentro de tus carpetas, conserva su revelado y sus estrellas. La app guarda una copia diaria de tus datos, y desde Preferencias puedes guardar otra en otro disco o recuperar una anterior. Las copias no incluyen las fotos.

## Lightroom Classic

El instalador ofrece conectarlo, y también se puede en Preferencias › Lightroom. Hay dos formas de enviar fotos:

- **Editar en › Aurora Aleli**: Lightroom crea una copia TIFF de 16 bits con tus ajustes y Aurora Aleli guarda en ella. Conserva palabras clave, título y estrellas.
- **Biblioteca › Extras de plugin › Revelar los originales en Aurora Aleli**: abre el RAW sin los ajustes de Lightroom. El resultado se añade al catálogo junto al original, que no se toca.

Si vuelves a enviar una foto ya revelada, se abre la de partida con sus ajustes y sus capas, sin revelar encima de lo revelado. Para eso se guarda una copia de cómo llegó, con un máximo de espacio que eliges en Preferencias.

`Ctrl+S` guarda la foto y pasa a la siguiente. El Lightroom de la nube no admite esta conexión.

## Funciones con IA

El desenfoque por distancia, las luces, el recorte del sujeto, la selección de objetos con un clic, la reducción de ruido y los subtítulos usan modelos que funcionan en tu PC. Van en la carpeta `modelos`, junto al programa. Si falta alguno, la app pregunta y lo descarga al usar su función; en Preferencias › Modelos de IA se ven, se descargan y se quitan. Mientras tanto usa métodos aproximados y lo demás funciona igual.

| Archivo en `modelos` | Origen | Licencia |
|---|---|---|
| `distancia.onnx` | [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small) | Apache 2.0 |
| `forma.onnx` | [Metric3D v2 pequeño](https://huggingface.co/onnx-community/metric3d-vit-small), de [Metric3D](https://github.com/YvanYin/Metric3D). Ve hacia dónde mira cada superficie, para reiluminar | BSD 2 cláusulas y CC0 |
| `sujeto.onnx` | [BiRefNet lite](https://huggingface.co/onnx-community/BiRefNet_lite-ONNX) | MIT |
| `ruido.onnx`, `scunet_color_real_psnr.onnx.data` | [SCUNet](https://github.com/cszn/SCUNet), convertido por [Heliosoph](https://huggingface.co/Heliosoph/scunet-onnx) | Apache 2.0 |
| `raw.onnx` | [Okeinla](https://github.com/darktable-org/darktable-ai/tree/master/models/rawdenoise-okeinla), del proyecto de modelos de darktable. Limpia los RAW con sensor Bayer | GPL 3.0 |
| `objeto.onnx`, `objeto-clic.onnx` | [SAM 2.1 Small](https://github.com/darktable-org/darktable-ai/tree/master/models/mask-object-sam21-small), de Meta | Apache 2.0 |
| `subtitulos-*` | [Whisper small](https://huggingface.co/onnx-community/whisper-small), de OpenAI, convertido por onnx-community | Apache 2.0 |
| `onnxruntime.dll`, `DirectML.dll` | ONNX Runtime 1.24.4 y DirectML, de Microsoft | MIT y licencia de Microsoft |

Los modelos son archivos independientes que el programa abre si los encuentra: cada uno conserva su licencia.

La carpeta no está en el repositorio. Viene en la versión completa, y sus archivos están también en las publicaciones [modelos-1](https://github.com/OberonRey/aurora-aleli/releases/tag/modelos-1) y [modelos-2](https://github.com/OberonRey/aurora-aleli/releases/tag/modelos-2), de donde los baja la app. Cada uno se comprueba con su huella SHA-256 antes de usarse (`src-tauri/src/descarga.rs`).

## Desarrollo

Hace falta Node 22, Rust (`stable-x86_64-pc-windows-msvc`) y las C++ Build Tools de Microsoft con el SDK de Windows.
LibRaw va como submódulo, así que clona con:

    git clone --recurse-submodules https://github.com/OberonRey/aurora-aleli.git

Comandos:

    npm start      # interfaz en http://localhost:4173 (sin RAW ni TIFF)
    npm test       # pruebas de película, geometría, datos de cámara y PDF
    powershell -ExecutionPolicy Bypass -File construir.ps1   # crea Aurora Aleli.exe
    powershell -ExecutionPolicy Bypass -File construir-instalador.ps1 -Origen carpeta   # crea los dos instaladores, con Inno Setup 7

- `src/motor/peliculas.js`: los looks y sus parámetros.
- `src/motor/curva.js`: modelo de película en JavaScript (calibración, curvas y pruebas).
- `src/motor/shaders.js`: la misma cuenta en la tarjeta gráfica, más grano y halo.
- `src/motor/motor.js`: orden de los pasos, vista y exportación por bloques.
- `src/entrada.js`, `src/nativo.js`: lectura de archivos y puente con el programa.
- `src-tauri`: ventana de Windows, RAW con LibRaw 0.22.3 (LGPL 2.1 o CDDL) y TIFF.
- `src/motor/geometria.js`, `tono.js`, `marco.js`, `exif.js`, `exportar.js`: recorte y lente, curvas y color, bordes, datos de cámara y archivos de salida.
- `src/app.js`: cambio de sala. `src/revelar.js`: sala de revelado. `src/salas`: las demás.
- `src/controles.js`, `src/laboratorio.js`, `src/mascaras.js`, `src/capa.js`: controles, color y medidores, zonas de la cara y del sujeto, y lo que se dibuja encima.
- `src/motor/locales.js`, `src/zonas.js`: ajustes por zonas, claridad, textura y neblina.
- `src/motor/lente.js`, `src/motor/optica.js`, `src/motor/prisma.js`: lentes, vidrios, prismas y luces. `src/luces.js`: los ambientes de «Reiluminar». `herramientas/espectro.py` calcula los colores del prisma. `src/ia.js` y `src-tauri/src/ia.rs`: modelos de IA.
- `src/lamina.js`, `src/editor-lamina.js`: láminas de publicaciones, collages y vídeo.
- `src/video`: plantillas, cambios entre fotos, velocidad, color, títulos, sonido, voz, subtítulos y archivo MP4. `src-tauri/src/oido.rs`: el modelo que escribe los subtítulos.
- `src/marcas.js`, `src/comparar.js`, `src/recorrer.js`: estrellas, marcas y comparación. `src/preferencias.js`: atajos, copias y autoría. `src/nombres.js`, `src/marca-agua.js`, `src/motor/perfiles.js`: nombre, marca de agua y color al exportar.
- `lightroom`, `src-tauri/src/lightroom.rs`, `src/vuelta.js`: complemento de Lightroom Classic, encargos y cola de fotos. `src-tauri/src/unica.rs`: una sola ventana por biblioteca. `instalador`: guion de Inno Setup.
- `src/ayuda`: la burbuja de ayuda. `respuestas.js` tiene las preguntas y los pasos, y `buscar.js` entiende lo que se escribe. Si cambias el nombre de un botón, cámbialo también ahí.
- `src/pasos.js`, `src/historial.js`: nombre de cada paso de la edición y su lista.
- `src/modelos.js`, `src/version.js`, `src-tauri/src/descarga.rs`, `src-tauri/src/red.rs`: descarga de modelos y aviso de versión nueva. Es lo único que usa Internet.
- `src/pdf.js`, `src/imprentas.js`: PDF de imprenta y medidas de cada una.

Si cambias una fórmula en `curva.js`, cámbiala también en `shaders.js`.

`Alt+1` a `Alt+7` cambia de sala. Con la foto abierta: `A` original, `D` dividir, `0` ajustar, `1` 100 %, `F` solo la foto, `←` y `→` foto anterior y siguiente de la biblioteca, `Ctrl+Z`/`Ctrl+Y`, `H` historial, `Ctrl+E` exportar. `P` elegida, `X` rechazada, `U` sin marcar. `F1` muestra la lista completa.

## Películas con datos

`src/peliculas` contiene tablas generadas con [spektrafilm](https://github.com/andreavolpato/spektrafilm) (CC BY-SA 4.0, ver `CHANGELOG.txt`).
Para rehacerlas o añadir otras, clona spektrafilm (commit `3bb2c2d`) en `herramientas/spektrafilm`, crea un entorno de Python 3.12 en `herramientas/entorno` con sus dependencias, edita `PELICULAS` en `herramientas/generar_peliculas.py` y ejecuta:

    herramientas/entorno/Scripts/python.exe herramientas/generar_peliculas.py
    herramientas/entorno/Scripts/python.exe herramientas/generar_peliculas.py --papeles

La segunda orden crea `papeles.bin`, con los ocho papeles para cualquier negativo en color. Las dos películas en blanco y negro con datos (`trix` y `doublex`) salen de la rama `dev` de spektrafilm, commit `6cd00c8`: pon su carpeta `src` en la variable `SPEKTRA` y usa `--solo trix doublex`.

La carpeta `herramientas` guarda eso y las librerías para compilar. `Aurora Aleli.exe` no la necesita.

## Licencia

El código de Aurora Aleli tiene licencia [MIT](LICENSE). Lo siguiente es de terceros y conserva la suya:

- Tablas de `src/peliculas`: derivadas de spektrafilm, CC BY-SA 4.0. Atribución y cambios en esa misma carpeta.
- `src/lentes/lentes.json`: derivado de la base de [Lensfun](https://lensfun.github.io), CC BY-SA 3.0, versión del 27 de diciembre de 2026. Se rehace con `herramientas/generar_lentes.py`. La corrección que guardan los RAW de Sony se lee según las medidas publicadas por [LightCraft](https://github.com/storytold/lightcraft); solo se usa directamente en los modelos comprobados (A7 III, A7R IV y A7R IVA).
- LibRaw: LGPL 2.1 o CDDL 1.0.
- Modelos de IA y motor de Microsoft: ver la tabla de «Funciones con IA».
- Los nombres de películas reales son marcas de sus dueños y solo indican el origen de los datos.
