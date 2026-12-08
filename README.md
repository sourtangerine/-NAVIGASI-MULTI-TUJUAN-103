# Navigasi Multi-Tujuan (Peta 3D)

Aplikasi web **Navigasi Multi-Tujuan** berbasis peta 3D untuk mata kuliah **Struktur Data dan Analisis Algoritma**. Aplikasi ini membandingkan pencarian rute secara berurutan (*Sequential*) dengan algoritma **Greedy (Nearest Neighbor)** menggunakan jarak jalan nyata dari server publik OSRM.

## Penjelasan Proyek

Pengguna memilih satu **Titik Jemput (`P`)** dan **2 sampai 5 Titik Tujuan (`1`–`5`)** langsung di atas peta 3D kawasan **ITS Surabaya** (atau memuat titik contoh melalui tombol **Load Demo**).

Fitur utama aplikasi:
- **Mode `Sesuai Urutan`**: mengunjungi tujuan sesuai urutan klik (`Jemput → 1 → 2 → ... → N`).
- **Mode `Otomatis (Greedy)`**: dari posisi saat ini, selalu memilih tujuan terdekat yang belum dikunjungi berdasarkan matriks jarak jalan (`OSRM /table`), diimplementasikan langsung di `algorithm.js` tanpa menggunakan `OSRM /trip`.
- **Mode `Bandingkan`**: menampilkan total jarak kedua mode secara berdampingan beserta selisihnya.
- **Visualisasi 3D & Animasi**: peta dengan kemiringan `pitch: 55`, bangunan 3D (`fill-extrusion`), kontrol rotasi & zoom, tombol ganti tampilan `2D / 3D`, warna berbeda untuk setiap segmen (*leg*), serta animasi kendaraan (`Putar / Jeda`) sepanjang rute.

### Teknologi yang Digunakan
- HTML, CSS, dan JavaScript murni (`index.html`, `style.css`, `app.js`, `algorithm.js`) tanpa framework atau build step.
- [MapLibre GL JS](https://maplibre.org/) (CDN) dengan gaya peta OpenFreeMap Liberty (`https://tiles.openfreemap.org/styles/liberty`).
- [OSRM Public Server](https://router.project-osrm.org/) untuk matriks jarak (`/table`) dan geometri rute jalan (`/route`).

---

## Cara Menjalankan

Karena aplikasi ini hanya berisi file statis, jalankan menggunakan server HTTP lokal sederhana di dalam folder proyek:

1. Menggunakan Node.js (`npx serve`):
   ```bash
   npx serve .
   ```
2. Atau menggunakan Python 3:
   ```bash
   python -m http.server 8000
   ```
3. Atau menggunakan ekstensi **Live Server** di VS Code (`Open with Live Server` pada `index.html`).
4. Buka URL lokal yang muncul di browser (misalnya `http://localhost:8000`) dan pastikan koneksi internet aktif untuk memuat peta OpenFreeMap serta data rute OSRM.

---

## Langkah Algoritma Greedy (dengan Contoh Kecil)

Algoritma yang digunakan adalah **Greedy Nearest Neighbor**:

1. Mulai dari **Titik Jemput (`P`)**, tandai `P` sebagai sudah dikunjungi (`visited[0] = true`).
2. Selama masih ada tujuan yang belum dikunjungi:
   - Periksa seluruh tujuan yang `visited[j] == false`.
   - Pilih tujuan `j` dengan jarak jalan terkecil dari posisi saat ini (`distanceMatrix[current][j]`).
   - Tandai `j` sebagai sudah dikunjungi, masukkan ke urutan kunjungan, lalu pindah ke `j`.
3. Ulangi sampai semua tujuan dikunjungi.

### Contoh Perhitungan Kecil

Misalkan terdapat Titik Jemput `P` dan 3 tujuan (`1`, `2`, `3`) dengan matriks jarak jalan (dalam meter):

| Dari \ Ke | P | 1 | 2 | 3 |
| :--- | :---: | :---: | :---: | :---: |
| **P** | 0 | 500 | 200 | 800 |
| **1** | 500 | 0 | 300 | 150 |
| **2** | 200 | 300 | 0 | 400 |
| **3** | 800 | 150 | 400 | 0 |

- **Mode `Sesuai Urutan`**:
  - Urutan: `P → 1 → 2 → 3`
  - Total jarak: $500 + 300 + 400 = \mathbf{1200\text{ m}}$
- **Mode `Otomatis (Greedy)`**:
  - Dari `P`, tujuan belum dikunjungi: `1` (500 m), `2` (200 m), `3` (800 m) → pilih **`2`** (200 m).
  - Dari `2`, tujuan belum dikunjungi: `1` (300 m), `3` (400 m) → pilih **`1`** (300 m).
  - Dari `1`, tersisa **`3`** (150 m) → pilih **`3`** (150 m).
  - Urutan: `P → 2 → 1 → 3`
  - Total jarak: $200 + 300 + 150 = \mathbf{650\text{ m}}$ (lebih hemat 550 m).

---

## Analisis Kompleksitas

Misalkan $N$ adalah jumlah seluruh titik ($1\text{ titik jemput} + K\text{ tujuan}$, dengan $N \le 6$ pada aplikasi ini):

- **Kompleksitas Waktu (*Time Complexity*)**:
  - `calculateGreedyOrder`: terdapat perulangan luar sebanyak $N - 1$ langkah, dan di setiap langkah memeriksa hingga $N - 1$ kandidat titik yang belum dikunjungi, sehingga kompleksitas waktunya adalah **$O(N^2)$**.
  - `calculateSequentialOrder` dan `buildRouteSummary`: berjalan linear sebanyak jumlah titik/segmen, yaitu **$O(N)$**.
- **Kompleksitas Ruang (*Space Complexity*)**:
  - Penyimpanan matriks jarak dari OSRM `/table` berukuran $N \times N$ membutuhkan ruang **$O(N^2)$**.
  - Array `visited` dan `order` membutuhkan ruang tambahan **$O(N)$**.

---

## Mengapa Greedy Tidak Selalu Optimal?

Algoritma Greedy hanya mengambil keputusan **terbaik secara lokal** pada setiap langkah (memilih titik terdekat saat itu) tanpa melihat konsekuensi jarak pada langkah-langkah berikutnya. Karena itu, Greedy **tidak menjamin solusi optimal global** (masalah *Traveling Salesperson / Shortest Hamiltonian Path* bersifat NP-Hard).

### Contoh Kasus (Counterexample)

Misalkan jarak antar titik (`P`, `A`, `B`) adalah sebagai berikut:
- `P → A` = **100 m**
- `P → B` = **120 m**
- `B → A` = **150 m**
- `A → B` = **500 m** (misalnya karena jalan satu arah / memutar)

Hasilnya:
- **Greedy**: dari `P` memilih `A` karena `100 m < 120 m`, lalu terpaksa menempuh `A → B` sejauh `500 m`. Total = $100 + 500 = \mathbf{600\text{ m}}$.
- **Rute `P → B → A`**: menempuh `120 m + 150 m` = $\mathbf{270\text{ m}}$.

Pada kondisi seperti ini, mode **Sesuai Urutan** (`P → B → A`) justru menghasilkan total jarak lebih pendek daripada **Greedy**. Fitur **Bandingkan** di aplikasi selalu menghitung selisih secara objektif tanpa mengasumsikan Greedy selalu menang.

---

## Video Demo

> **Placeholder Video Demo:**  
> _Tambahkan tautan atau embed rekaman demo aplikasi Anda di sini (misalnya tautan YouTube / Google Drive setelah merekam alur Load Demo, Sesuai Urutan, Otomatis Greedy, Bandingkan, toggle 2D/3D, dan animasi kendaraan)._
