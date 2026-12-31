let reloj;
export function avisar(texto, fijo = false) {
  const a = document.getElementById('aviso'); a.textContent = texto; a.hidden = !texto;
  clearTimeout(reloj); if (texto && !fijo) reloj = setTimeout(() => { a.hidden = true; }, 6000);
}
