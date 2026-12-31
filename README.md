# Aurora Aleli

Revelado de fotos con película, para Windows. No se conecta a Internet: las fotos no salen del PC.

Para usarlo, abre `Aurora Aleli.exe`. Lee RAW, TIFF, JPG, PNG, WebP y AVIF. Los originales nunca se modifican.

- **Biblioteca**: carpetas, estrellas, filtros por cámara y fecha, y revelado, copia o exportación de varias fotos a la vez.
- **Revelar**: películas, curvas, ruedas de color, mezcla por colores, medidores, efectos, recorte, perfiles de lente, retoque de retrato, marcos y textos.
- **Mockups**: la foto en escenas dibujadas por la app.
- **Tablero**: moodboard con fotos, notas y paletas de color.
- **Calendario**: sesiones y entregas, con archivo `.ics` y hoja de sesión.
- **Libro**: maqueta a doble página y PDF para imprenta con sangrado, corte y lomo.

Carpetas, estrellas y ajustes se guardan en `Datos`, junto al programa si esa carpeta existe o se puede crear, y si no en `%LOCALAPPDATA%\Aurora Aleli`.

## Desarrollo

Hace falta Node 22, Rust (`stable-x86_64-pc-windows-msvc`) y las C++ Build Tools de Microsoft con el SDK de Windows.
LibRaw va como submódulo, así que clona con:

    git clone --recurse-submodules https://github.com/OberonRey/aurora-aleli.git

Comandos:

    npm start      # interfaz en http://localhost:4173 (sin RAW ni TIFF)
    npm test       # pruebas de película, geometría, datos de cámara y PDF
    powershell -ExecutionPolicy Bypass -File construir.ps1   # crea Aurora Aleli.exe

- `src/motor/peliculas.js`: los looks y sus parámetros.
- `src/motor/curva.js`: modelo de película en JavaScript (calibración, curvas y pruebas).
- `src/motor/shaders.js`: la misma cuenta en la tarjeta gráfica, más grano y halo.
- `src/motor/motor.js`: orden de los pasos, vista y exportación por bloques.
- `src/entrada.js`, `src/nativo.js`: lectura de archivos y puente con el programa.
- `src-tauri`: ventana de Windows, RAW con LibRaw 0.22.3 (LGPL 2.1 o CDDL) y TIFF.
- `src/motor/geometria.js`, `tono.js`, `marco.js`, `exif.js`, `exportar.js`: recorte y lente, curvas y color, bordes, datos de cámara y archivos de salida.
- `src/app.js`: cambio de sala. `src/revelar.js`: sala de revelado. `src/salas`: las demás.
- `src/controles.js`, `src/laboratorio.js`, `src/mascaras.js`, `src/capa.js`: controles, color y medidores, zonas de la cara y del sujeto, y lo que se dibuja encima.
- `src/pdf.js`, `src/imprentas.js`: PDF de imprenta y medidas de cada una.

Si cambias una fórmula en `curva.js`, cámbiala también en `shaders.js`.

`Alt+1` a `Alt+6` cambia de sala. Con la foto abierta: `A` original, `D` dividir, `0` ajustar, `1` 100 %, `Ctrl+Z`/`Ctrl+Y`, `Ctrl+E` exportar.

## Películas con datos

`src/peliculas` contiene tablas generadas con [spektrafilm](https://github.com/andreavolpato/spektrafilm) (CC BY-SA 4.0, ver `CHANGELOG.txt`).
Para rehacerlas o añadir otras, clona spektrafilm (commit `3bb2c2d`) en `herramientas/spektrafilm`, crea un entorno de Python 3.12 en `herramientas/entorno` con sus dependencias, edita `PELICULAS` en `herramientas/generar_peliculas.py` y ejecuta:

    herramientas/entorno/Scripts/python.exe herramientas/generar_peliculas.py

La carpeta `herramientas` guarda eso y las librerías para compilar. `Aurora Aleli.exe` no la necesita.

## Licencia

El código de Aurora Aleli tiene licencia [MIT](LICENSE). Lo siguiente es de terceros y conserva la suya:

- Tablas de `src/peliculas`: derivadas de spektrafilm, CC BY-SA 4.0. Atribución y cambios en esa misma carpeta.
- `src/lentes/lentes.json`: derivado de la base de [Lensfun](https://lensfun.github.io), CC BY-SA 3.0. Se rehace con `herramientas/generar_lentes.py`.
- LibRaw: LGPL 2.1 o CDDL 1.0.
- Los nombres de películas reales son marcas de sus dueños y solo indican el origen de los datos.
