"""Convierte la base de Lensfun (CC BY-SA 3.0) en un JSON ligero para la app.

Uso:  python generar_lentes.py CARPETA_DB VERSION
CARPETA_DB es la carpeta data/db del repositorio lensfun/lensfun, y VERSION su fecha y commit.
"""
import json, sys, xml.etree.ElementTree as ET
from pathlib import Path

DB, VERSION = Path(sys.argv[1]), sys.argv[2]
SALIDA = Path(__file__).resolve().parent.parent / "src" / "lentes"
f = lambda e, k, d=0.0: float(e.get(k, d))
r = lambda x: round(x, 7)

camaras, lentes = {}, []
for x in sorted(DB.glob("*.xml")):
    raiz = ET.parse(x).getroot()
    texto = lambda n, k: next((m.text.strip() for m in n.findall(k) if m.get("lang") in (None, "en") and m.text), "")
    base = lambda n, k: next((m.text.strip() for m in n.findall(k) if not m.get("lang") and m.text), "")
    for c in raiz.findall("camera"):
        camaras[f"{base(c,'maker')}|{base(c,'model')}"] = [float(c.findtext("cropfactor")), base(c, "mount")]
    for l in raiz.findall("lens"):
        cal = l.find("calibration")
        if cal is None or (l.findtext("type") or "rectilinear") != "rectilinear":
            continue
        dist, tca, vin = [], [], {}
        for d in cal.findall("distortion"):
            m, a = d.get("model"), None
            if m == "ptlens": a = [f(d,"a"), f(d,"b"), f(d,"c"), 0]; a.insert(3, 1 - sum(a[:3]))
            elif m == "poly3": a = [0, f(d,"k1"), 0, 1 - f(d,"k1"), 0]
            elif m == "poly5": a = [0, f(d,"k1"), 0, 1, f(d,"k2")]
            if a: dist.append([f(d,"focal")] + [r(v) for v in a])
        for t in cal.findall("tca"):
            if t.get("model") == "poly3": a = [f(t,"vr",1), f(t,"cr"), f(t,"br"), f(t,"vb",1), f(t,"cb"), f(t,"bb")]
            elif t.get("model") == "linear": a = [f(t,"kr",1), 0, 0, f(t,"kb",1), 0, 0]
            else: continue
            tca.append([f(t,"focal")] + [r(v) for v in a])
        for v in cal.findall("vignetting"):
            if v.get("model") == "pa":      # se guarda la medida a mayor distancia
                k = (f(v,"focal"), f(v,"aperture"))
                if k not in vin or f(v,"distance") >= vin[k][0]: vin[k] = (f(v,"distance"), [r(f(v,"k1")), r(f(v,"k2")), r(f(v,"k3"))])
        if not (dist or tca or vin): continue
        lentes.append([base(l,"maker"), base(l,"model"), float(l.findtext("cropfactor") or 1),
                       [m.text for m in l.findall("mount")], sorted(dist), sorted(tca), sorted([*k, *v[1]] for k, v in vin.items())])
SALIDA.mkdir(exist_ok=True)
(SALIDA / "lentes.json").write_text(json.dumps({"camaras": camaras, "lentes": lentes}, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
(SALIDA / "LICENCIA.txt").write_text("""Perfiles de lentes derivados de la base de datos de Lensfun (https://lensfun.github.io), de sus autores y colaboradores.
Versión: %s
Licencia: Creative Commons Attribution-ShareAlike 3.0 (https://creativecommons.org/licenses/by-sa/3.0/).

Cambios: convertidos a JSON; solo lentes rectilíneas; de cada viñeteo se guarda la medida a mayor distancia.
Este archivo conserva la misma licencia. Se genera con herramientas/generar_lentes.py.
""" % VERSION, encoding="utf-8")
print(len(camaras), "cámaras,", len(lentes), "lentes,", round((SALIDA / "lentes.json").stat().st_size / 1e6, 2), "MB")
