//! Entrega de fotos a la interfaz por memoria compartida de WebView2, sin copias entre procesos.
use std::sync::mpsc;

use tauri::WebviewWindow;
use webview2_com::Microsoft::Web::WebView2::Win32::{
    ICoreWebView2Environment12, ICoreWebView2_17, COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_ONLY,
};
use windows::core::{Interface, HSTRING};

use crate::foto::Foto;

/// Memoria: [vista JPG][relleno hasta múltiplo de 8][píxeles RGBA de 16 bits].
pub fn enviar(ventana: &WebviewWindow, id: u32, f: Foto) -> Result<(), String> {
    let mut cabecera = f.cabecera();
    cabecera["id"] = id.into();
    let cabecera = HSTRING::from(cabecera.to_string());
    let inicio = f.vista.len().next_multiple_of(8);
    let bytes = std::mem::size_of_val(f.pixeles.as_slice());
    let (tx, rx) = mpsc::channel();
    ventana
        .with_webview(move |w| {
            // SAFETY: llamadas COM en el hilo de la ventana; el búfer mide `inicio + bytes` y se escribe entero dentro de él.
            let r = unsafe {
                (|| -> windows::core::Result<()> {
                    let entorno: ICoreWebView2Environment12 = w.environment().cast()?;
                    let vista: ICoreWebView2_17 = w.controller().CoreWebView2()?.cast()?;
                    let b = entorno.CreateSharedBuffer((inicio + bytes) as u64)?;
                    let mut p = std::ptr::null_mut();
                    b.Buffer(&mut p)?;
                    std::ptr::copy_nonoverlapping(f.vista.as_ptr(), p, f.vista.len());
                    std::ptr::copy_nonoverlapping(f.pixeles.as_ptr().cast::<u8>(), p.add(inicio), bytes);
                    vista.PostSharedBufferToScript(&b, COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_ONLY, &cabecera)?;
                    b.Close()
                })()
            };
            let _ = tx.send(r);
        })
        .map_err(|e| e.to_string())?;
    rx.recv().map_err(|e| e.to_string())?.map_err(|e| format!("No se pudo entregar la foto a la ventana: {e}"))
}
