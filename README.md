# Aurora Aleli

Revelado de fotos con película, para Windows. No se conecta a Internet: las fotos no salen del PC.

Para usarlo, abre `Aurora Aleli.exe`. Lee RAW, TIFF, JPG, PNG, WebP y AVIF.

## Desarrollo

Hace falta Node 22, Rust (`stable-x86_64-pc-windows-msvc`) y las C++ Build Tools de Microsoft con el SDK de Windows.
LibRaw va como submódulo, así que clona con:

    git clone --recurse-submodules https://github.com/OberonRey/aurora-aleli.git

Comandos:

    npm start      # interfaz en http://localhost:4173 (sin RAW ni TIFF)
    npm test       # pruebas del modelo de película
    powershell -ExecutionPolicy Bypass -File construir.ps1   # crea Aurora Aleli.exe

- `src/motor/peliculas.js`: los looks y sus parámetros.
- `src/motor/curva.js`: modelo de película en JavaScript (calibración, curvas y pruebas).
- `src/motor/shaders.js`: la misma cuenta en la tarjeta gráfica, más grano y halo.
- `src/motor/motor.js`: orden de los pasos, vista y exportación por bloques.
- `src/entrada.js`, `src/nativo.js`: lectura de archivos y puente con el programa.
- `src-tauri`: ventana de Windows, RAW con LibRaw 0.22.3 (LGPL 2.1 o CDDL) y TIFF.
- `src/app.js`, `src/controles.js`, `src/estilos.css`: interfaz.

Si cambias una fórmula en `curva.js`, cámbiala también en `shaders.js`.

Con la foto abierta: `A` original, `D` dividir, `0` ajustar, `1` 100 %, `Ctrl+Z`/`Ctrl+Y`, `Ctrl+E` exportar.

## Películas con datos

`src/peliculas` contiene tablas generadas con [spektrafilm](https://github.com/andreavolpato/spektrafilm) (CC BY-SA 4.0, ver `CHANGELOG.txt`).
Para rehacerlas o añadir otras, clona spektrafilm (commit `3bb2c2d`) en `herramientas/spektrafilm`, crea un entorno de Python 3.12 en `herramientas/entorno` con sus dependencias, edita `PELICULAS` en `herramientas/generar_peliculas.py` y ejecuta:

    herramientas/entorno/Scripts/python.exe herramientas/generar_peliculas.py

La carpeta `herramientas` guarda eso y las librerías para compilar. `Aurora Aleli.exe` no la necesita.

## Licencias de terceros

- Tablas de `src/peliculas`: derivadas de spektrafilm, CC BY-SA 4.0. Atribución y cambios en esa misma carpeta.
- LibRaw: LGPL 2.1 o CDDL 1.0.
- Los nombres de películas reales son marcas de sus dueños y solo indican el origen de los datos.
