// PDF mínimo para imprenta: una imagen por página, con cajas de corte y sangrado y perfil de color incrustado.
const t = new TextEncoder(), n2 = (v) => +v.toFixed(3);
const cadena = (s) => `<FEFF${[...s].map((c) => c.codePointAt(0) < 0x10000 ? c.charCodeAt(0).toString(16).padStart(4, '0') : [...Array(c.length)].map((_, i) => c.charCodeAt(i).toString(16)).join('')).join('')}>`;
/** `paginas`: { w, h, corte: [x0, y0, x1, y1] desde arriba a la izquierda, en puntos; jpg: Blob | Uint8Array; pw, ph en píxeles }. */
export function crearPdf(paginas, { icc, titulo = '' } = {}) {
  const partes = [], pos = []; let largo = 0; const pon = (x) => { const u = typeof x === 'string' ? t.encode(x) : x; partes.push(u); largo += u.size ?? u.length; };
  const objeto = (n, cuerpo, flujo) => { pos[n] = largo; pon(`${n} 0 obj\n${cuerpo}\n`); if (flujo) { pon('stream\n'); pon(flujo); pon('\nendstream\n'); } pon('endobj\n'); };
  pon('%PDF-1.6\n%'); pon(new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 10])); const base = icc ? 5 : 4, id = (i, k) => base + i * 3 + k, color = icc ? '[/ICCBased 4 0 R]' : '/DeviceRGB';
  objeto(1, '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>'); objeto(2, `<< /Type /Pages /Count ${paginas.length} /Kids [${paginas.map((_, i) => `${id(i, 0)} 0 R`).join(' ')}] >>`); objeto(3, `<< /Title ${cadena(titulo)} /Producer (Aurora Aleli) >>`); if (icc) objeto(4, `<< /N 3 /Alternate /DeviceRGB /Length ${icc.length} >>`, icc);
  paginas.forEach((p, i) => {
    const [a, b, c, d] = p.corte, caja = `[0 0 ${n2(p.w)} ${n2(p.h)}]`, dib = t.encode(`q ${n2(p.w)} 0 0 ${n2(p.h)} 0 0 cm /F Do Q`);
    objeto(id(i, 0), `<< /Type /Page /Parent 2 0 R /MediaBox ${caja} /BleedBox ${caja} /TrimBox [${[a, p.h - d, c, p.h - b].map(n2).join(' ')}] /Resources << /XObject << /F ${id(i, 2)} 0 R >> >> /Contents ${id(i, 1)} 0 R >>`);
    objeto(id(i, 1), `<< /Length ${dib.length} >>`, dib); objeto(id(i, 2), `<< /Type /XObject /Subtype /Image /Width ${p.pw} /Height ${p.ph} /ColorSpace ${color} /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpg.size ?? p.jpg.length} >>`, p.jpg);
  });
  const total = base + paginas.length * 3, xref = largo; pon(`xref\n0 ${total}\n0000000000 65535 f \n${Array.from({ length: total - 1 }, (_, i) => `${String(pos[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(partes, { type: 'application/pdf' });
}
