# Gaspol Suroboyo

Keliling Surabaya low-poly di jalan aslinya, pakai motor matic dan mobil. Game web solo yang bisa dipasang seperti aplikasi, untuk laptop dan HP. Masih dalam pengembangan.

Dibangun dengan TypeScript, Vite, dan Preact.

## Menjalankan

Butuh Node.js 22.18 atau lebih baru.

```bash
npm install
npm run dev
```

Alamat Network yang muncul bisa dibuka dari HP di Wi-Fi yang sama.

| Perintah               | Guna                                                |
| :--------------------- | :-------------------------------------------------- |
| `npm run check`        | Cek tipe, lint, dan tes untuk file yang berubah     |
| `npm run check:full`   | Semua cek, tes, build, dan batas ukuran             |
| `npm run format`       | Rapikan format kode                                 |
| `npm run map:fetch`    | Ambil data OpenStreetMap untuk petak yang belum ada |
| `npm run map:build`    | Bangun peta dan pratinjaunya, tanpa internet        |
| `npm run signs:build`  | Lukis ulang papan toko dan iklan                    |
| `npm run models:build` | Bangun ulang model benda jalan dengan Blender       |
| `npm run sounds:build` | Potong dan campur ulang bunyi benturan              |

`signs:build` butuh Python 3 dengan `pillow` dan `numpy`. Jalankan setelah `map:build` kalau isi `data/shops.json`, `data/ads.json`, atau daftar jalan berubah. `models:build` butuh [Blender](https://www.blender.org/download/) 5.2 portabel di folder `.tools`, atau letaknya lewat variabel `BLENDER`. `sounds:build` butuh [ffmpeg](https://ffmpeg.org/download.html), dan rekaman asalnya diunduh sendiri ke `.tools/sounds`.

Semua hasilnya sudah ada di repo, jadi tidak perlu dijalankan untuk sekadar bermain.

## Kredit

Data peta © kontributor OpenStreetMap, lisensi ODbL. Daftar lengkap ada di [CREDITS.md](CREDITS.md).
