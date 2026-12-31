use std::{env, fs, path::{Path, PathBuf}};

fn fuentes(dir: &Path, salida: &mut Vec<PathBuf>) {
    for e in fs::read_dir(dir).expect("falta src-tauri/libraw").flatten() {
        let p = e.path();
        if p.is_dir() {
            fuentes(&p, salida);
        } else if p.extension().is_some_and(|x| x == "cpp") && !p.to_string_lossy().ends_with("_ph.cpp") {
            salida.push(p);
        }
    }
}

fn main() {
    let mut cpp = vec![PathBuf::from("nativo/raw.cpp")];
    fuentes(Path::new("libraw/src"), &mut cpp);
    let mut b = cc::Build::new();
    b.cpp(true).std("c++17").files(cpp).include("libraw").warnings(false).opt_level(3)
        .define("LIBRAW_NODLL", None).define("USE_ZLIB", None).define("NO_JASPER", None)
        .define("NO_LCMS", None).define("_CRT_SECURE_NO_WARNINGS", None).define("NOMINMAX", None)
        .flag_if_supported("/EHsc").flag_if_supported("/fp:fast").flag_if_supported("/arch:AVX2");
    if let Ok(z) = env::var("DEP_Z_INCLUDE") {
        for d in env::split_paths(&z) { b.include(d); }
    }
    b.compile("raw_nativo");
    println!("cargo:rustc-link-lib=ws2_32");
    println!("cargo:rerun-if-changed=nativo/raw.cpp");
    println!("cargo:rerun-if-changed=libraw/src");
    tauri_build::build();
}
