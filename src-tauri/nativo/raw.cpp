// Puente mínimo entre LibRaw y Rust.
#include "libraw/libraw.h"
#include <cstring>
#include <new>

struct RvFoto {
  uint32_t ancho, alto;
  const uint8_t *vista;          // JPG incrustado por la cámara, si lo hay
  size_t vista_bytes;
  float iso, obturacion, apertura, focal;
  char marca[64], modelo[64], objetivo[128];
};

extern "C" {

// Abre y revela a luz lineal Rec.2020 de 16 bits. `rapido`: mitad de tamaño.
void *rv_abrir(const uint8_t *datos, size_t n, int rapido, RvFoto *f, int *error) {
  LibRaw *r = new (std::nothrow) LibRaw();
  if (!r) { *error = LIBRAW_UNSUFFICIENT_MEMORY; return nullptr; }
  auto &p = r->imgdata.params;
  p.output_color = 8;            // Rec.2020
  p.output_bps = 16;
  p.gamm[0] = p.gamm[1] = 1.0;   // lineal
  p.no_auto_bright = 1;
  p.use_camera_wb = 1;
  p.highlight = 2;               // mezcla las luces quemadas en vez de teñirlas
  p.user_qual = 3;               // AHD
  p.half_size = rapido;

  int e = r->open_buffer(datos, n);
  if (e == LIBRAW_SUCCESS) {
    std::memset(f, 0, sizeof *f);
    if (r->unpack_thumb() == LIBRAW_SUCCESS && r->imgdata.thumbnail.tformat == LIBRAW_THUMBNAIL_JPEG) {
      f->vista = reinterpret_cast<const uint8_t *>(r->imgdata.thumbnail.thumb);
      f->vista_bytes = r->imgdata.thumbnail.tlength;
    }
    e = r->unpack();
  }
  if (e == LIBRAW_SUCCESS) e = r->dcraw_process();
  if (e != LIBRAW_SUCCESS) { *error = e; delete r; return nullptr; }

  int w, h, c, b;
  r->get_mem_image_format(&w, &h, &c, &b);
  if (c != 3) { *error = LIBRAW_FILE_UNSUPPORTED; delete r; return nullptr; }
  f->ancho = w; f->alto = h;
  const auto &o = r->imgdata.other;
  f->iso = o.iso_speed; f->obturacion = o.shutter; f->apertura = o.aperture; f->focal = o.focal_len;
  std::strncpy(f->marca, r->imgdata.idata.normalized_make, sizeof f->marca - 1);
  std::strncpy(f->modelo, r->imgdata.idata.normalized_model, sizeof f->modelo - 1);
  std::strncpy(f->objetivo, r->imgdata.lens.Lens, sizeof f->objetivo - 1);
  *error = 0;
  return r;
}

// Copia la imagen, ya girada, como RGB de 16 bits.
int rv_copiar(void *h, uint16_t *destino, size_t paso_bytes) {
  return static_cast<LibRaw *>(h)->copy_mem_image(destino, static_cast<int>(paso_bytes), 0);
}
const char *rv_error(int e) { return libraw_strerror(e); }
const char *rv_version() { return libraw_version(); }
void rv_cerrar(void *h) { delete static_cast<LibRaw *>(h); }
}
