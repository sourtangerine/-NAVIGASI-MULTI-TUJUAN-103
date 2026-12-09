# Navigasi Multi-Tujuan 3D

Aplikasi peta 3D sederhana untuk menentukan urutan kunjungan dari **1 Titik Jemput** ke **2–5 Titik Tujuan** di sekitar kampus **ITS Surabaya** (*Mata Kuliah Struktur Data & Analisis Algoritma*).

> **Ringkasan Singkat (TL;DR):**  
> Anda menandai titik jemput dan beberapa tujuan di peta, lalu membandingkan dua cara memilih urutan perjalanan:
> 1. **Sesuai Urutan**: datang sesuai urutan klik Anda.
> 2. **Otomatis (Greedy)**: dari posisi sekarang, selalu memilih tujuan terdekat berikutnya berdasarkan jarak jalan nyata.

---

## Fitur Utama

- **Pilih Titik di Peta**: Klik ke-1 menentukan **Titik Jemput (`P`)**, klik berikutnya menambah **2–5 Tujuan (`1`–`5`)**.
- **Tombol `Load Demo`**: Langsung mengisi contoh titik di sekitar ITS Surabaya untuk demo cepat.
- **Tiga Mode Perhitungan**:
  - `Sesuai Urutan`: mengunjungi tujuan persis sesuai urutan klik.
  - `Otomatis (Greedy)`: selalu memilih tujuan belum dikunjungi yang jarak jalannya paling dekat.
  - `Bandingkan`: menampilkan total jarak kedua mode berdampingan beserta selisihnya.
- **Peta 3D & Animasi Kendaraan**: Peta miring 3D dengan gedung 3D, tombol ganti tampilan `2D / 3D`, garis warna berbeda tiap segmen, serta tombol `Putar / Jeda` untuk melihat kendaraan berjalan sepanjang rute.

---

## Cara Menjalankan Aplikasi

Aplikasi ini hanya memakai **HTML, CSS, dan JavaScript murni** (tanpa framework, tanpa build, tanpa API key).

1. Buka terminal di dalam folder proyek `-NAVIGASI-MULTI-TUJUAN-103`.
2. Jalankan salah satu perintah berikut:
   - **Windows PowerShell** (gunakan `npx.cmd` agar tidak terblokir *Execution Policy*):
     ```powershell
     npx.cmd serve .
     ```
   - **Atau pakai ekstensi VS Code**: klik kanan `index.html` → **Open with Live Server**.
3. Buka alamat lokal yang muncul di browser (misalnya `http://localhost:3000`) dengan koneksi internet aktif untuk memuat peta dan data rute jalan.

---

## Struktur File & Bagian Kode (Untuk Demo)

Setiap file sudah diberi pembatas `BAGIAN 1`, `BAGIAN 2`, dan seterusnya agar mudah dijelaskan langkah demi langkah saat presentasi:

| File | Peran | Pembagian untuk Demo |
| :--- | :--- | :--- |
| `index.html` | Kerangka halaman | **Bagian 1–4**: Metadata, area peta, panel kontrol, & pemuatan script |
| `style.css` | Tampilan beige & biru | **Bagian 1–5**: Tema warna, tata letak responsif, tombol, kartu hasil, & marker |
| `algorithm.js` | Logika rute (inti kuliah) | **Bagian 1–4**: Sequential, Greedy, ringkasan & perbandingan, interpolasi animasi |
| `app.js` | Peta 3D & interaksi | **Bagian 1–6**: State, peta 3D, API OSRM, mode rute, UI, & animasi kendaraan |
| `Panduan_Demo_dan_Penjelasan.pdf` | Bahan presentasi | **TL;DR**, penjelasan detail non-teknis & teknis, dan bedah kode per bagian |

---

## Cara Kerja Algoritma Greedy (Contoh Sederhana)

Algoritma yang dipakai adalah **Greedy Nearest Neighbor** (pilih yang terdekat dulu):

1. Mulai dari **Titik Jemput (`P`)** dan tandai `P` sebagai sudah dikunjungi.
2. Lihat semua tujuan yang **belum dikunjungi**.
3. Pilih tujuan dengan **jarak jalan paling pendek** dari posisi saat ini.
4. Pindah ke tujuan tersebut, tandai sudah dikunjungi, lalu ulangi sampai semua tujuan selesai.

### Contoh Kecil

Misalkan jarak antar titik (dalam meter) adalah sebagai berikut:

| Dari \ Ke | P | 1 | 2 | 3 |
| :--- | :---: | :---: | :---: | :---: |
| **P** | 0 | 500 | 200 | 800 |
| **1** | 500 | 0 | 300 | 150 |
| **2** | 200 | 300 | 0 | 400 |
| **3** | 800 | 150 | 400 | 0 |

- **Sesuai Urutan (`P → 1 → 2 → 3`)**: $500 + 300 + 400 = \mathbf{1200\text{ m}}$
- **Otomatis Greedy**:
  - Dari `P`: terdekat adalah **`2`** (`200 m`)
  - Dari `2`: terdekat adalah **`1`** (`300 m`)
  - Dari `1`: tersisa **`3`** (`150 m`)
  - Urutan **`P → 2 → 1 → 3`**: $200 + 300 + 150 = \mathbf{650\text{ m}}$ (hemat `550 m`)

---

## Analisis Kompleksitas

Jika $N$ adalah jumlah total titik ($1\text{ jemput} + \text{jumlah tujuan}$):

- **Kompleksitas Waktu**: **$O(N^2)$**  
  Pada setiap langkah ($N - 1$ kali), algoritma memeriksa seluruh kandidat tujuan yang belum dikunjungi (hingga $N - 1$ titik) untuk mencari jarak minimum.
- **Kompleksitas Ruang**: **$O(N^2)$**  
  Untuk menyimpan matriks jarak berukuran $N \times N$ dari server OSRM, ditambah array `visited` dan `order` berukuran $O(N)$.

---

## Mengapa Greedy Tidak Selalu Paling Pendek?

Greedy hanya memilih langkah **terdekat saat ini** tanpa memperhitungkan jarak yang tersisa setelahnya. Akibatnya, pilihan awal yang tampak dekat bisa memaksa perjalanan jauh di langkah berikutnya.

### Contoh Kasus (Greedy Kalah dari Sesuai Urutan)

Misalkan jarak jalan antar titik `P`, `A`, dan `B` (dengan jalan satu arah/memutar):
- `P → A` = `100 m`, `A → B` = `500 m`
- `P → B` = `120 m`, `B → A` = `150 m`

Maka:
- **Greedy** memilih `P → A` (`100 m`) lalu `A → B` (`500 m`) → Total **`600 m`**.
- **Urutan `P → B → A`** menempuh `120 m + 150 m` → Total **`270 m`**.

Karena itulah fitur **Bandingkan** selalu menghitung selisih secara objektif dan bisa menampilkan bahwa **Sesuai Urutan** lebih pendek pada kondisi tertentu.

---

## Tampilan & Animasi (`xtras/`)

### 1. Tampilan Utama & Mode 3D

- **Tampilan Utama**: Peta ITS Surabaya dengan panel kontrol untuk memilih titik, membandingkan rute, dan melihat jarak tiap segmen.
  ![Tampilan Utama Aplikasi](./xtras/Main.png)

- **Tampilan Peta 3D**: Kamera miring (`pitch: 55`) yang menampilkan bentuk gedung 3D (*fill-extrusion*) di sekitar rute.
  ![Tampilan Peta 3D](./xtras/3D.png)

### 2. Animasi Tombol & Pergerakan Kendaraan

- **Klik Tombol `Putar` (`Click-nimation.gif`)**: Memulai animasi kendaraan langsung dari tombol **Putar** pada panel hasil rute.
  ![Animasi Klik Tombol Putar](./xtras/Click-nimation.gif)

- **Animasi Kendaraan (`Drive-nimation.gif`)**: Marker kendaraan bergerak halus mengikuti jalur rute dari titik jemput hingga tujuan akhir.
  ![Animasi Kendaraan Berjalan](./xtras/Drive-nimation.gif)

---

## Video Demo Lengkap

<video src="./xtras/Video.mp4" controls width="100%" preload="metadata">
  Pemutar video tidak didukung di viewer ini. Buka atau unduh video demo lengkap di
  <a href="./xtras/Video.mp4">xtras/Video.mp4</a>.
</video>
