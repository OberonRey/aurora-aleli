// Puente mínimo entre LibRaw y Rust.
#define LIBRAW_LIBRARY_BUILD
#include "libraw/libraw.h"
#include <algorithm>
#include <atomic>
#include <cstring>
#include <memory>
#include <new>
#include <thread>
#include <vector>

static inline ushort recortar(int v) { return ushort(std::clamp(v, 0, 65535)); }
// Reparte `n` trozos independientes entre todos los núcleos.
template <class F> static void repartir(int n, F f) {
  std::atomic<int> sig{0}; auto tarea = [&] { for (int i; (i = sig++) < n;) f(i); };
  std::vector<std::thread> h; int k = std::min<int>(n, std::max(1u, std::thread::hardware_concurrency())) - 1;
  try { for (int i = 0; i < k; i++) h.emplace_back(tarea); } catch (...) {}   // sin más hilos, sigue con los que haya
  tarea(); for (auto &t : h) t.join();
}

struct RvFoto {
  uint32_t ancho, alto;
  const uint8_t *vista;          // JPG incrustado por la cámara, si lo hay
  size_t vista_bytes;
  float iso, obturacion, apertura, focal;
  char marca[64], modelo[64], objetivo[128];
  int64_t fecha;                 // segundos, en la hora de la cámara
  int32_t giro;                  // 0, 3, 5 o 6, como lo indica LibRaw
};

// Recibe el mosaico ya escalado (4 números por punto), su medida, dónde empieza RGGB y el balance aplicado. 0 = hecho.
typedef int (*RvLimpiar)(void *ctx, uint16_t *img, int ancho, int alto, int fila_r, int col_r, const float *balance);
struct Revelador : LibRaw {
  Revelador() { callbacks.interpolate_bayer_cb = enParalelo; }
  // Mismos cálculos que LibRaw, por franjas: el resultado es idéntico y usa todos los núcleos.
  static void enParalelo(void *yo) { static_cast<Revelador *>(static_cast<LibRaw *>(yo))->ahd(); }
  void ahd() {
    // Mosaicos que no son RGGB: LibRaw usa otro método.
    bool raro = imgdata.idata.colors != 3;
    for (int y = 0; y < 8 && !raro; y++) for (int x = 0; x < 2; x++) { const int c = FC(y, x); if (c > 2 || c == FC(y + 1, x) || c == FC(y, x + 1)) raro = true; }
    if (raro) { vng_interpolate(); return; }
    const int T = LIBRAW_AHD_TILE, paso = T - 6, alto = imgdata.sizes.height, ancho = imgdata.sizes.width, n = alto > 7 ? (alto - 7 + paso - 1) / paso : 0;
    cielab(nullptr, nullptr); border_interpolate(5); std::atomic<bool> lleno{false};
    repartir(n, [&](int i) {
      std::unique_ptr<char[]> b(new (std::nothrow) char[26 * T * T]); if (!b) { lleno = true; return; }
      auto rgb = reinterpret_cast<ushort(*)[LIBRAW_AHD_TILE][LIBRAW_AHD_TILE][3]>(b.get());
      auto lab = reinterpret_cast<short(*)[LIBRAW_AHD_TILE][LIBRAW_AHD_TILE][3]>(b.get() + 12 * T * T);
      auto homo = reinterpret_cast<char(*)[LIBRAW_AHD_TILE][2]>(b.get() + 24 * T * T);
      for (int top = 2 + i * paso, left = 2; left < ancho - 5; left += paso) {
        ahd_interpolate_green_h_and_v(top, left, rgb); ahd_interpolate_r_and_b_and_convert_to_cielab(top, left, rgb, lab);
        ahd_interpolate_build_homogeneity_map(top, left, lab, homo); ahd_interpolate_combine_homogeneous_pixels(top, left, rgb, homo);
      }
    });
    if (lleno) throw LIBRAW_EXCEPTION_ALLOC;
  }
  void scale_colors_loop(float k[4]) override {
    const auto &c = imgdata.color; const int w = imgdata.sizes.iwidth;
    repartir(imgdata.sizes.iheight, [&](int y) {
      ushort(*q)[4] = imgdata.image + size_t(y) * w; const bool tabla = c.cblack[4] && c.cblack[5];
      for (int x = 0; x < w; x++) for (int i = 0; i < 4; i++) {
        int v = q[x][i]; if (!v) continue; if (tabla) v -= c.cblack[6 + y % c.cblack[4] * c.cblack[5] + x % c.cblack[5]];
        v -= c.cblack[i]; v = int(v * k[i]); q[x][i] = recortar(v);
      }
    });
  }
  void convert_to_rgb_loop(float m[3][4]) override {
    if (imgdata.idata.colors != 3) { LibRaw::convert_to_rgb_loop(m); return; }
    const int w = imgdata.sizes.width;
    repartir(imgdata.sizes.height, [&](int y) {
      ushort *p = imgdata.image[size_t(y) * w];
      for (int x = 0; x < w; x++, p += 4) {
        float o[3]; for (int i = 0; i < 3; i++) o[i] = m[i][0] * p[0] + m[i][1] * p[1] + m[i][2] * p[2];
        for (int i = 0; i < 3; i++) p[i] = recortar((int)o[i]);
      }
    });
  }
  /// Copia la foto ya girada, como RGB de 16 bits. La curva es lineal: no_auto_bright y gamma 1.
  void copiar(uint16_t *destino, size_t paso) {
    auto &s = imgdata.sizes; const auto antes = s; gamma_curve(1, 1, 2, 0x10000);
    s.iheight = s.height; s.iwidth = s.width; if (s.flip & 4) std::swap(s.height, s.width);
    const int w = s.width, h = s.height; std::vector<int> ini(h); for (int y = 0; y < h; y++) ini[y] = flip_index(y, 0);
    const int salto = flip_index(0, 1) - ini[0]; const ushort *curva = imgdata.color.curve;
    repartir(h, [&](int y) { auto *d = reinterpret_cast<uint16_t *>(reinterpret_cast<uint8_t *>(destino) + y * paso); int o = ini[y]; for (int x = 0; x < w; x++, o += salto) for (int c = 0; c < 3; c++) *d++ = curva[imgdata.image[o][c]]; });
    s = antes;
  }
  RvLimpiar limpiar = nullptr; void *ctx = nullptr; int hecho = 0;   // 1 limpio, -1 falló o se canceló, -2 el sensor no sirve
  void con(RvLimpiar l, void *c) { limpiar = l; ctx = c; callbacks.interpolate_bayer_cb = mosaico; }
  static void mosaico(void *yo) {
    auto *r = static_cast<Revelador *>(static_cast<LibRaw *>(yo));
    const auto &s = r->imgdata.sizes; int fr = -1, fc = -1;
    for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) if (r->FC(i, j) == 0) { fr = i; fc = j; }
    bool rggb = fr >= 0 && r->imgdata.idata.colors == 3;
    for (int i = 0; i < 8 && rggb; i++) for (int j = 0; j < 2; j++) { int a = (i + fr) & 1, b = (j + fc) & 1; if (r->FC(i, j) != a + b) rggb = false; }
    r->hecho = !rggb ? -2 : r->limpiar(r->ctx, r->imgdata.image[0], s.width, s.height, fr, fc, r->imgdata.color.pre_mul) ? -1 : 1;
  }
};

static void ficha(LibRaw *r, RvFoto *f) {
  const auto &o = r->imgdata.other;
  f->iso = o.iso_speed; f->obturacion = o.shutter; f->apertura = o.aperture; f->focal = o.focal_len;
  f->fecha = static_cast<int64_t>(o.timestamp); f->giro = r->imgdata.sizes.flip;
  std::strncpy(f->marca, r->imgdata.idata.normalized_make, sizeof f->marca - 1);
  std::strncpy(f->modelo, r->imgdata.idata.normalized_model, sizeof f->modelo - 1);
  std::strncpy(f->objetivo, r->imgdata.lens.Lens, sizeof f->objetivo - 1);
}
static void vista(LibRaw *r, RvFoto *f) {
  if (r->unpack_thumb() == LIBRAW_SUCCESS && r->imgdata.thumbnail.tformat == LIBRAW_THUMBNAIL_JPEG) {
    f->vista = reinterpret_cast<const uint8_t *>(r->imgdata.thumbnail.thumb);
    f->vista_bytes = r->imgdata.thumbnail.tlength;
  }
}

extern "C" {

// Abre y revela a luz lineal Rec.2020 de 16 bits. `rapido`: mitad de tamaño.
// `limpiar`: quien convierte el mosaico en color quitando el ruido, o nulo. Si el sensor no es Bayer, error.
void *rv_abrir(const uint8_t *datos, size_t n, int rapido, RvFoto *f, int *error, RvLimpiar limpiar, void *ctx) {
  Revelador *r = new (std::nothrow) Revelador();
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
  if (limpiar) r->con(limpiar, ctx);

  int e = r->open_buffer(datos, n);
  if (e == LIBRAW_SUCCESS) {
    std::memset(f, 0, sizeof *f);
    vista(r, f);
    e = r->unpack();
  }
  if (e == LIBRAW_SUCCESS && limpiar && r->imgdata.idata.filters <= 1000) r->hecho = -2;   // X-Trans, monocromo o DNG ya convertido
  if (e == LIBRAW_SUCCESS && !r->hecho) e = r->dcraw_process();
  if (e == LIBRAW_SUCCESS && r->hecho < 0) e = r->hecho == -2 ? LIBRAW_NOT_IMPLEMENTED : LIBRAW_CANCELLED_BY_CALLBACK;
  if (e != LIBRAW_SUCCESS) { *error = e; delete r; return nullptr; }

  int w, h, c, b;
  r->get_mem_image_format(&w, &h, &c, &b);
  if (c != 3) { *error = LIBRAW_FILE_UNSUPPORTED; delete r; return nullptr; }
  f->ancho = w; f->alto = h;
  ficha(r, f);
  *error = 0;
  return static_cast<LibRaw *>(r);
}

// Solo los datos y la vista previa: no lee ni revela los píxeles.
void *rv_ojear(const wchar_t *ruta, int con_vista, RvFoto *f, int *error) {
  LibRaw *r = new (std::nothrow) LibRaw();
  if (!r) { *error = LIBRAW_UNSUFFICIENT_MEMORY; return nullptr; }
  int e = r->open_file(ruta);
  if (e != LIBRAW_SUCCESS) { *error = e; delete r; return nullptr; }
  std::memset(f, 0, sizeof *f);
  ficha(r, f);
  f->ancho = r->imgdata.sizes.iwidth; f->alto = r->imgdata.sizes.iheight;
  if (con_vista) vista(r, f);
  *error = 0;
  return r;
}

// Copia la imagen, ya girada, como RGB de 16 bits.
int rv_copiar(void *h, uint16_t *destino, size_t paso_bytes) {
  try { static_cast<Revelador *>(static_cast<LibRaw *>(h))->copiar(destino, paso_bytes); return 0; } catch (...) { return LIBRAW_UNSUFFICIENT_MEMORY; }
}
const char *rv_error(int e) { return libraw_strerror(e); }
const char *rv_version() { return libraw_version(); }
void rv_cerrar(void *h) { delete static_cast<LibRaw *>(h); }
}
