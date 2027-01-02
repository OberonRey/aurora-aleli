"""Convierte perfiles de spektrafilm en tablas de color para el motor de Aurora Aleli.

Cada película se guarda en tres pasos:
  A  luz de la escena (Rec.2020 lineal)      -> densidad del negativo
  B  densidad del negativo                   -> luz que llega al papel (log10)
  C  luz que llega al papel                  -> color de la copia (sRGB lineal)
Las diapositivas no tienen papel: B va directo de densidad a color.

Además, `papeles.bin` guarda los ocho papeles para poder copiar cualquier negativo en cualquiera:
la tabla C de cada papel y una B pequeña por cada pareja de película y papel.

Uso:  entorno/Scripts/python generar_peliculas.py [--medir id] [--solo id ...] [--papeles]
      SPEKTRA=<copia de la rama dev>/src  entorno/Scripts/python generar_peliculas.py --solo trix doublex
"""
import argparse, json, os, sys, time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

AQUI = Path(__file__).resolve().parent
os.environ.setdefault("NUMBA_CACHE_DIR", str(AQUI / ".cache" / "numba"))
os.environ.setdefault("MPLCONFIGDIR", str(AQUI / ".cache" / "mpl"))
for v in ("OMP_NUM_THREADS", "NUMBA_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ.setdefault(v, "2")
# El blanco y negro solo está en la rama `dev` de spektrafilm: SPEKTRA apunta a esa copia.
sys.path.insert(0, os.environ.get("SPEKTRA", str(AQUI / "spektrafilm" / "src")))
import numpy as np

SALIDA = AQUI.parent / "src" / "peliculas"
# Reparto de la luz: log2(x / 0.18 + SUELO), entre los dos extremos. Unos 17 pasos.
SUELO, TECHO = 2.0 ** -9, 2.0 ** 8
LO, HI = np.log2(SUELO), np.log2(TECHO + SUELO)
NA, NB, NC = 49, 33, 49

PELICULAS = {  # id: (negativo o diapositiva, papel)
    "portra400":  ("kodak_portra_400", "kodak_portra_endura"),
    "gold200":    ("kodak_gold_200", "kodak_supra_endura"),
    "ektar100":   ("kodak_ektar_100", "kodak_endura_premier"),
    "ultramax400": ("kodak_ultramax_400", "kodak_supra_endura"),
    "pro400h":    ("fujifilm_pro_400h", "fujifilm_crystal_archive_typeii"),
    "vision500t": ("kodak_vision3_500t", "kodak_2383"),
    "velvia100":  ("fujifilm_velvia_100", None),
    "kodachrome64": ("kodak_kodachrome_64", None),
    "portra160":  ("kodak_portra_160", "kodak_portra_endura"),
    "portra800":  ("kodak_portra_800", "kodak_portra_endura"),
    "portra800f1": ("kodak_portra_800_push1", "kodak_portra_endura"),
    "portra800f2": ("kodak_portra_800_push2", "kodak_portra_endura"),
    "c200":       ("fujifilm_c200", "fujifilm_crystal_archive_typeii"),
    "xtra400":    ("fujifilm_xtra_400", "fujifilm_crystal_archive_typeii"),
    "verita200d": ("kodak_verita_200d", "kodak_2383"),
    "vision50d":  ("kodak_vision3_50d", "kodak_2383"),
    "vision250d": ("kodak_vision3_250d", "kodak_2383"),
    "vision200t": ("kodak_vision3_200t", "kodak_2383"),
    "provia100f": ("fujifilm_provia_100f", None),
    "ektachrome100": ("kodak_ektachrome_100", None),
    "trix":       ("kodak_trix", None),            # blanco y negro: rama dev
    "doublex":    ("kodak_doublex", "kodak_2302"),
}
BN = ("trix", "doublex")
PAPELES = {
    "portra": "kodak_portra_endura", "supra": "kodak_supra_endura", "ultra": "kodak_ultra_endura", "premier": "kodak_endura_premier",
    "edge": "kodak_ektacolor_edge", "crystal": "fujifilm_crystal_archive_typeii", "cine": "kodak_2383", "cineplus": "kodak_2393",
}


def tuberia(peli, papel):
    from spektrafilm.runtime.params_builder import digest_params, init_params
    from spektrafilm.runtime.pipeline import SimulationPipeline
    p = init_params(peli, papel or "kodak_portra_endura")
    p.debug.lut_mode = True
    p.io.input_color_space = "ITU-R BT.2020"
    p.io.output_color_space = "sRGB"
    p.io.output_cctf_encoding = False
    p.io.scan_film = papel is None
    return SimulationPipeline(digest_params(p))


class Gris:
    """La rama en blanco y negro trabaja con un solo canal; aquí se ve como si fueran tres iguales."""
    def __init__(self, t):
        self.t, self.film, self.print = t, t.film, t.print

    def process(self, x, inject=None, collect=None):
        if inject:
            x = np.asarray(x, float).mean(-1, keepdims=True)
        y = np.asarray(self.t.process(x, inject=inject, collect=collect), float)
        return np.repeat(y, 3, -1) if y.shape[-1] == 1 else y


def rejilla(n, lo, hi):
    """Rejilla n^3 con forma de imagen; el primer canal es el que varía más rápido."""
    ejes = [np.linspace(lo[c], hi[c], n) for c in range(3)]
    b, g, r = np.meshgrid(ejes[2], ejes[1], ejes[0], indexing="ij")
    return np.stack([r, g, b], -1).reshape(n, n * n, 3)


def rango_papel(t):
    """El papel deja de cambiar fuera de su curva: recorta el rango útil para afinar la rejilla."""
    curva = t.print.data
    le = np.asarray(curva.log_exposure, float)
    dc = np.asarray(curva.density_curves, float).reshape(len(le), -1)
    vivos = np.any((dc > np.nanmin(dc, 0) + 0.003) & (dc < np.nanmax(dc, 0) - 0.003), axis=1)
    return le[vivos].min(), le[vivos].max()


def hornear(t, papel, na=NA, nb=NB, nc=NC):
    luz = 0.18 * np.maximum(2.0 ** rejilla(na, [LO] * 3, [HI] * 3) - SUELO, 0)
    A = np.asarray(t.process(luz, collect="cmy_film"), float).reshape(-1, 3)
    dlo, dhi = A.min(0) - 0.15, A.max(0) + 0.15          # margen para el grano
    dens = rejilla(nb, dlo, dhi)
    if papel is None:
        B = np.asarray(t.process(dens, inject="cmy_film", collect="rgb_out"), float).reshape(-1, 3)
        return dict(A=A, B=B, d=[dlo, dhi], na=na, nb=nb)
    B = np.asarray(t.process(dens, inject="cmy_film", collect="log_e_print"), float).reshape(-1, 3)
    elo, ehi = rango_papel(t)
    C = np.asarray(t.process(rejilla(nc, [elo] * 3, [ehi] * 3), inject="log_e_print", collect="rgb_out"), float).reshape(-1, 3)
    return dict(A=A, B=B, C=C, d=[dlo, dhi], e=[elo, ehi], na=na, nb=nb, nc=nc)


def interpolar(tabla, n, coord):
    """Lectura trilineal, como la hace la tarjeta gráfica. coord en 0..1."""
    T = tabla.reshape(n, n, n, 3)
    p = np.clip(coord, 0, 1) * (n - 1)
    i = np.minimum(p.astype(int), n - 2)
    f = p - i
    s = 0
    for z in (0, 1):
        for y in (0, 1):
            for x in (0, 1):
                w = np.prod(np.where([x, y, z], f, 1 - f), -1, keepdims=True)
                s = s + w * T[i[:, 2] + z, i[:, 1] + y, i[:, 0] + x]
    return s


def revelar(h, luz, ev=0.0):
    """ev: brillo de la copia; en diapositiva, exposición."""
    if "C" not in h:
        luz = luz * 2.0 ** ev
    d = interpolar(h["A"], h["na"], (np.log2(luz / 0.18 + SUELO) - LO) / (HI - LO))
    b = interpolar(h["B"], h["nb"], (d - h["d"][0]) / (h["d"][1] - h["d"][0]))
    if "C" not in h:
        return b
    return interpolar(h["C"], h["nc"], (b - ev * np.log10(2) - h["e"][0]) / (h["e"][1] - h["e"][0]))


Y = np.array([0.2126, 0.7152, 0.0722])


def escanear(t, papel, h):
    """Ajuste de escáner: la copia usa todo el blanco y el negro de la pantalla sin perder su tinte.
    Después busca la luz de copia (o la exposición, en diapositiva) que deja el gris medio en su sitio."""
    ultima = "B" if papel is None else "C"
    negro, blanco = revelar(h, np.array([[0.0] * 3, [0.18 * 2.0 ** 8] * 3]))
    resta = 0.75 * negro
    k = 0.95 / float((blanco - resta) @ Y)
    h["correccion"] = (resta, k)
    h[ultima] = np.maximum((h[ultima] - resta) * k, 0)
    lo, hi = -2.0, 2.0
    for _ in range(40):
        m = (lo + hi) / 2
        lo, hi = (m, hi) if float(revelar(h, np.array([[0.18] * 3]), m)[0] @ Y) < 0.18 else (lo, m)
    h["ajuste"] = m
    return h


def codificar(v):
    v = np.clip(v, 0, 1)
    return 255 * np.where(v <= 0.0031308, 12.92 * v, 1.055 * v ** (1 / 2.4) - 0.055)


def muestras(n=4000):
    """Luces verosímiles: grises, colores sRGB medios y colores sRGB intensos, a varias exposiciones."""
    az = np.random.default_rng(7)
    M = np.array([[0.6274, 0.3293, 0.0433], [0.0691, 0.9195, 0.0114], [0.0164, 0.0880, 0.8956]])
    ev = az.uniform(-6, 5, (n, 1))
    mezcla = az.uniform(0, 1, (n, 1)) * (np.arange(n) % 4 > 0)[:, None]
    c = (1 - mezcla) + mezcla * az.uniform(0, 1.6, (n, 3))
    return 0.18 * 2 ** ev * c @ M.T


def error(t, h):
    luz = muestras()
    real = np.asarray(t.process(luz.reshape(1, -1, 3)), float).reshape(-1, 3)
    if "correccion" in h:
        real = np.maximum((real - h["correccion"][0]) * h["correccion"][1], 0)
    dif = np.abs(codificar(revelar(h, luz)) - codificar(real)).max(-1)
    return dict(medio=round(float(dif.mean()), 2), p99=round(float(np.percentile(dif, 99)), 2), peor=round(float(dif.max()), 2))


def una(id_):
    t0 = time.time()
    peli, papel = PELICULAS[id_]
    t = tuberia(peli, papel)
    if id_ in BN:
        t = Gris(t)
    h = hornear(t, papel)
    escanear(t, papel, h)
    err = error(t, h)
    SALIDA.mkdir(parents=True, exist_ok=True)
    partes = [h["A"], h["B"]] + ([h["C"]] if "C" in h else [])
    np.concatenate([p.ravel() for p in partes]).astype("<f2").tofile(SALIDA / f"{id_}.bin")
    gris = 0.18 * 2.0 ** np.arange(-6, 7)
    return id_, dict(
        pelicula=peli, papel=papel, na=NA, nb=NB, nc=NC if papel else 0,
        luz=[LO, HI], densidad=[list(map(float, h["d"][0])), list(map(float, h["d"][1]))],
        papelLuz=list(map(float, h["e"])) if papel else None,
        ajuste=round(h["ajuste"], 4), antihalo=t.film.info.antihalation, uso=t.film.info.use, error=err,
        grises=np.round(codificar(revelar(h, np.repeat(gris[:, None], 3, 1), h["ajuste"]))).astype(int).tolist(),
        segundos=round(time.time() - t0, 1))


def papeles_de(id_):
    """Las B y el ajuste de escáner de una película sobre cada papel."""
    peli, suyo = PELICULAS[id_]
    salida, metas = [], {}
    meta = json.loads((SALIDA / "indice.json").read_text("utf8"))[id_]
    na, nb = meta["na"], meta["nb"]
    crudo = np.fromfile(SALIDA / f"{id_}.bin", "<f2").astype(float)
    A = crudo[:na ** 3 * 3].reshape(-1, 3)
    for k, papel in PAPELES.items():
        t = tuberia(peli, papel)
        dlo, dhi = np.array(meta["densidad"][0]), np.array(meta["densidad"][1])
        B = np.asarray(t.process(rejilla(NBP, dlo, dhi), inject="cmy_film", collect="log_e_print"), float).reshape(-1, 3)
        elo, ehi = rango_papel(t)
        nc = NCP.get(k, 33)
        C = np.asarray(t.process(rejilla(nc, [elo] * 3, [ehi] * 3), inject="log_e_print", collect="rgb_out"), float).reshape(-1, 3)
        h = dict(A=A, B=B, C=C.copy(), d=[dlo, dhi], e=[elo, ehi], na=na, nb=NBP, nc=nc)
        escanear(t, papel, h)
        metas[k] = dict(ajuste=round(h["ajuste"], 4), resta=[round(float(v), 6) for v in h["correccion"][0]], escala=round(h["correccion"][1], 6), error=error(t, h))
        salida.append((k, B, C, [elo, ehi]))
    return id_, salida, metas


NBP = 17
NCP = {"cine": 49, "cineplus": 49}         # el papel de cine tiene más contraste: necesita una tabla más fina; el resto, 33


def papeles():
    ids = [k for k, (_, p) in PELICULAS.items() if p and k not in BN]
    copias, tablasB, meta, rangos = {}, [], {}, {}
    with ProcessPoolExecutor(max_workers=3) as ex:
        for id_, salida, m in ex.map(papeles_de, ids):
            for k, B, C, e in salida:
                if k in copias:
                    assert np.abs(copias[k] - C).max() < 1e-6, (id_, k)      # el papel no depende de la película
                copias[k], rangos[k] = C, list(map(float, e))
                tablasB.append(B)
            meta[id_] = m
            print(id_, {k: (v["ajuste"], v["error"]["p99"], v["error"]["peor"]) for k, v in m.items()}, flush=True)
    partes = [copias[k] for k in PAPELES] + tablasB
    np.concatenate([p.ravel() for p in partes]).astype("<f2").tofile(SALIDA / "papeles.bin")
    (SALIDA / "papeles.json").write_text(json.dumps(dict(nb=NBP, papeles={k: dict(base=PAPELES[k], nc=NCP.get(k, 33), luz=rangos[k]) for k in PAPELES}, peliculas=meta), separators=(",", ":")), "utf8")


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--medir")
    a.add_argument("--solo", nargs="*")
    a.add_argument("--papeles", action="store_true")
    o = a.parse_args()
    if o.medir:
        peli, papel = PELICULAS[o.medir]
        t0 = time.time(); t = tuberia(peli, papel); print("preparar", round(time.time() - t0, 1), "s", flush=True)
        for tam in ((33, 33, 33), (49, 33, 49), (65, 33, 65)):
            t0 = time.time(); h = hornear(t, papel, *tam)
            print(tam, error(t, h), "rango papel", h.get("e"), round(time.time() - t0, 1), "s", flush=True)
        return
    if o.papeles:
        return papeles()
    ids = o.solo or [k for k in PELICULAS if k not in BN]
    fichero = SALIDA / "indice.json"
    indice = json.loads(fichero.read_text("utf8")) if fichero.exists() and o.solo else {}
    with ProcessPoolExecutor(max_workers=3) as ex:
        for id_, meta in ex.map(una, ids):
            indice[id_] = meta
            print(id_, meta["segundos"], "s", meta["error"], meta["antihalo"], meta["uso"], meta["grises"], flush=True)
    fichero.write_text(json.dumps(indice, indent=1), "utf8")


if __name__ == "__main__":
    main()
