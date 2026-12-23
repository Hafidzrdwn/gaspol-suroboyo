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

| Perintah             | Guna                                                |
| :------------------- | :-------------------------------------------------- |
| `npm run check`      | Cek tipe, lint, dan tes untuk file yang berubah     |
| `npm run check:full` | Semua cek, tes, build, dan batas ukuran             |
| `npm run format`     | Rapikan format kode                                 |
| `npm run map:fetch`  | Ambil data OpenStreetMap untuk petak yang belum ada |
| `npm run map:build`  | Bangun peta dan pratinjaunya, tanpa internet        |

## Kredit

Data peta © kontributor OpenStreetMap, lisensi ODbL. Daftar lengkap ada di [CREDITS.md](CREDITS.md).
