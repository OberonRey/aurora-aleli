//! Cuánta memoria le queda a la tarjeta gráfica contando lo que usan los demás programas.
//! Si se llena, Windows la reinicia: se nota en todos los programas abiertos.
use windows::{core::w, Win32::{Graphics::Dxgi::{CreateDXGIFactory1, IDXGIAdapter1, IDXGIFactory6, DXGI_GPU_PREFERENCE_HIGH_PERFORMANCE}, System::Performance::{PdhAddEnglishCounterW, PdhCloseQuery, PdhCollectQueryData, PdhGetFormattedCounterArrayW, PdhOpenQueryW, PDH_FMT_COUNTERVALUE_ITEM_W, PDH_FMT_LARGE, PDH_HCOUNTER, PDH_HQUERY}}};

/// Megas libres de la tarjeta que usan los modelos, o `None` si no se puede saber.
pub fn libre() -> Option<u64> {
    // SAFETY: llamadas a DXGI sin punteros propios; los objetos se sueltan solos.
    let d = unsafe {
        let f: IDXGIFactory6 = CreateDXGIFactory1().ok()?;
        f.EnumAdapterByGpuPreference::<IDXGIAdapter1>(0, DXGI_GPU_PREFERENCE_HIGH_PERFORMANCE).ok()?.GetDesc1().ok()?
    };
    // Las tarjetas integradas usan la memoria del PC: ahí este dato no dice nada.
    if d.DedicatedVideoMemory < 2 << 30 { return None; }
    let marca = format!("luid_0x{:08x}_0x{:08x}_", d.AdapterLuid.HighPart, d.AdapterLuid.LowPart);
    let usado: i64 = usos()?.into_iter().filter(|(n, _)| n.to_lowercase().starts_with(&marca)).map(|(_, v)| v).max()?;
    Some((d.DedicatedVideoMemory as u64).saturating_sub(usado.max(0) as u64) >> 20)
}
/// Memoria en uso de cada tarjeta, en bytes.
fn usos() -> Option<Vec<(String, i64)>> {
    let mut q = PDH_HQUERY::default();
    // SAFETY: los punteros son de variables vivas; la segunda lectura usa el tamaño que pidió la primera.
    unsafe {
        if PdhOpenQueryW(None, 0, &mut q) != 0 { return None; }
        let r = (|| {
            let mut c = PDH_HCOUNTER::default();
            if PdhAddEnglishCounterW(q, w!(r"\GPU Adapter Memory(*)\Dedicated Usage"), 0, &mut c) != 0 || PdhCollectQueryData(q) != 0 { return None; }
            let (mut bytes, mut n) = (0u32, 0u32);
            PdhGetFormattedCounterArrayW(c, PDH_FMT_LARGE, &mut bytes, &mut n, None);
            if bytes == 0 { return None; }
            // Los nombres van detrás de los elementos, en el mismo bloque.
            let mut b = vec![PDH_FMT_COUNTERVALUE_ITEM_W::default(); (bytes as usize).div_ceil(size_of::<PDH_FMT_COUNTERVALUE_ITEM_W>())];
            if PdhGetFormattedCounterArrayW(c, PDH_FMT_LARGE, &mut bytes, &mut n, Some(b.as_mut_ptr())) != 0 { return None; }
            Some(b[..(n as usize).min(b.len())].iter().filter_map(|x| Some((x.szName.to_string().ok()?, x.FmtValue.Anonymous.largeValue))).collect())
        })();
        PdhCloseQuery(q);
        r
    }
}

#[cfg(test)]
mod pruebas {
    #[test]
    fn la_memoria_libre_tiene_sentido() {
        // En un PC sin tarjeta propia o sin contadores no hay dato, y eso también vale.
        if let Some(m) = super::libre() { println!("{m} MB libres"); assert!(m < 1 << 20); }
    }
}
