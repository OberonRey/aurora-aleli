// Puente con el programa de Windows. En el navegador no existe y todo lo demás sigue funcionando.
const tauri = window.__TAURI__;
export const esPrograma = !!tauri;

// Las fotos llegan por memoria compartida con el programa: no se copian entre procesos.
const esperas = new Map();
let numero = 0;
if (esPrograma) {
  window.chrome.webview.addEventListener('sharedbufferreceived', (e) => {
    const c = e.additionalData, buffer = e.getBuffer(), lista = esperas.get(c.id);
    esperas.delete(c.id);
    if (!lista) return window.chrome.webview.releaseBuffer(buffer);
    const inicio = Math.ceil(c.vista / 8) * 8;
    lista({
      ...c,
      vista: c.vista ? new Blob([new Uint8Array(buffer, 0, c.vista).slice()], { type: 'image/jpeg' }) : null,
      datos: new Uint16Array(buffer, inicio, c.pixeles),
      close: () => window.chrome.webview.releaseBuffer(buffer),
    });
  });
}
async function foto(orden, cuerpo) {
  const id = ++numero, llega = new Promise((r) => esperas.set(id, r));
  try { await tauri.core.invoke(orden, cuerpo, { headers: { id: String(id) } }); } catch (e) { esperas.delete(id); throw e; }
  return llega;
}
const bytes = async (blob) => new Uint8Array(await blob.arrayBuffer());

/** Archivo del disco elegido o soltado en la ventana. El programa lo lee por su cuenta. */
class Archivo { constructor(name) { this.name = name; } }
const archivo = (nombre) => (nombre ? new Archivo(nombre) : null);
const enviar = async (f) => (f instanceof Archivo ? new Uint8Array() : bytes(f));

export const elegirFoto = async () => archivo(await tauri.core.invoke('elegir_foto'));
export const fotoInicial = async () => archivo(await tauri.core.invoke('foto_inicial'));
export const alSoltar = (arrastrar, soltar) => {
  tauri.event.listen('arrastre', (e) => arrastrar(e.payload));
  tauri.event.listen('soltada', (e) => soltar(archivo(e.payload)));
};
export const leer = async (f) => (f instanceof Archivo ? new Blob([await tauri.core.invoke('leer_foto')]) : f);
export const abrirRaw = async (f) => foto('abrir_raw', await enviar(f));
export const completarRaw = () => foto('completar_raw', new Uint8Array());
export const abrirTiff = async (f) => foto('abrir_tiff', await enviar(f));

export const elegirDestino = (nombre, extension) => tauri.core.invoke('elegir_destino', { nombre, extension });
export const guardar = async (blob) => tauri.core.invoke('guardar', await bytes(blob));
