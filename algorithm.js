/**
 * ============================================================================
 * algorithm.js — Logika Inti Algoritma Rute & Interpolasi Animasi
 * ============================================================================
 * File ini sengaja dipisah dari kode peta (app.js) agar mudah dijelaskan saat demo:
 * - BAGIAN 1: Mode "Sesuai Urutan" (Sequential)
 * - BAGIAN 2: Mode "Otomatis (Greedy)" (Nearest Neighbor)
 * - BAGIAN 3: Ringkasan Segmen, Format Jarak, & Perbandingan Kedua Mode
 * - BAGIAN 4: Pengolahan Jalur untuk Animasi Kendaraan
 * ============================================================================
 */

/* === BAGIAN 1: Mode "Sesuai Urutan" (Sequential) ===
 * Poin demo: Mode ini langsung mengunjungi titik sesuai urutan klik pengguna:
 * indeks 0 adalah Titik Jemput, lalu diikuti tujuan 1, 2, ..., N.
 */

/**
 * Membuat urutan kunjungan sesuai urutan klik pengguna.
 * @param {number} destinationCount - Jumlah titik tujuan (2 sampai 5).
 * @returns {number[]} Urutan indeks titik, contoh: [0, 1, 2, 3].
 */
function calculateSequentialOrder(destinationCount) {
  const order = [0];
  for (let i = 1; i <= destinationCount; i++) {
    order.push(i);
  }
  return order;
}

/* === BAGIAN 2: Mode "Otomatis (Greedy)" — Nearest Neighbor ===
 * Poin demo: Dari posisi saat ini, algoritma selalu memilih tujuan yang BELUM
 * dikunjungi dengan jarak jalan terdekat pada matriks OSRM /table.
 * Kompleksitas waktu: O(N^2) karena ada perulangan bersarang untuk N titik.
 */

/**
 * Menghitung urutan kunjungan menggunakan algoritma Greedy (Nearest Neighbor).
 * @param {number[][]} distanceMatrix - Matriks jarak jalan (meter) berukuran N x N.
 * @returns {number[]} Urutan indeks kunjungan versi Greedy.
 */
function calculateGreedyOrder(distanceMatrix) {
  const totalPoints = distanceMatrix.length;
  if (totalPoints <= 1) {
    return [0];
  }

  // Array penanda titik mana yang sudah dikunjungi; titik 0 (jemput) selalu awal.
  const visited = new Array(totalPoints).fill(false);
  visited[0] = true;

  const order = [0];
  let currentIndex = 0;

  // Pilih satu tujuan terdekat pada setiap langkah hingga semua tujuan selesai.
  for (let step = 0; step < totalPoints - 1; step++) {
    let nearestIndex = -1;
    let nearestDistance = Infinity;

    for (let candidate = 1; candidate < totalPoints; candidate++) {
      if (visited[candidate]) {
        continue;
      }

      const distance = distanceMatrix[currentIndex][candidate];
      if (typeof distance === "number" && distance < nearestDistance) {
        nearestDistance = distance;
        nearestIndex = candidate;
      }
    }

    if (nearestIndex === -1) {
      throw new Error("Tidak ditemukan rute jalan ke salah satu titik tujuan.");
    }

    visited[nearestIndex] = true;
    order.push(nearestIndex);
    currentIndex = nearestIndex;
  }

  return order;
}

/* === BAGIAN 3: Ringkasan Segmen, Format Jarak, & Perbandingan ===
 * Poin demo: Fungsi ini menghitung jarak tiap segmen (leg), menjumlahkan totalnya,
 * dan membandingkan kedua mode secara objektif tanpa mengasumsikan Greedy selalu menang.
 */

/**
 * Menghitung jarak tiap segmen (leg) dan total jarak dari suatu urutan kunjungan.
 * @param {number[]} order - Urutan indeks titik, contoh: [0, 2, 1].
 * @param {number[][]} distanceMatrix - Matriks jarak (meter) berukuran N x N.
 * @returns {{ order: number[], legs: Array<{fromIndex: number, toIndex: number, distance: number}>, totalDistance: number }}
 */
function buildRouteSummary(order, distanceMatrix) {
  const legs = [];
  let totalDistance = 0;

  for (let i = 0; i < order.length - 1; i++) {
    const fromIndex = order[i];
    const toIndex = order[i + 1];
    const distance = distanceMatrix[fromIndex][toIndex];

    if (typeof distance !== "number") {
      throw new Error("Data jarak antar titik tidak lengkap dari server OSRM.");
    }

    legs.push({ fromIndex, toIndex, distance });
    totalDistance += distance;
  }

  return { order, legs, totalDistance };
}

/**
 * Membandingkan total jarak mode "Sesuai Urutan" dengan "Otomatis (Greedy)".
 * @param {{ totalDistance: number }} sequentialResult - Hasil mode berurutan.
 * @param {{ totalDistance: number }} greedyResult - Hasil mode Greedy.
 * @returns {{ difference: number, percentDiff: number, fasterMode: "greedy" | "sequential" | "equal" }}
 */
function compareRouteResults(sequentialResult, greedyResult) {
  const seqDist = sequentialResult.totalDistance;
  const greedyDist = greedyResult.totalDistance;
  const difference = Math.abs(seqDist - greedyDist);

  let fasterMode = "equal";
  if (greedyDist < seqDist) {
    fasterMode = "greedy";
  } else if (seqDist < greedyDist) {
    fasterMode = "sequential";
  }

  const base = seqDist > 0 ? seqDist : 1;
  const percentDiff = (difference / base) * 100;

  return { difference, percentDiff, fasterMode };
}

/**
 * Memformat jarak meter menjadi teks "m" atau "km" agar mudah dibaca pengguna.
 * @param {number} meters - Jarak dalam meter.
 * @returns {string} Teks jarak terformat.
 */
function formatDistance(meters) {
  if (typeof meters !== "number" || Number.isNaN(meters)) {
    return "-";
  }
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(2)} km`;
}

/* === BAGIAN 4: Pengolahan Jalur untuk Animasi Kendaraan ===
 * Poin demo: Menggabungkan seluruh koordinat segmen menjadi satu jalur mulus,
 * lalu mencari posisi [lng, lat] kendaraan sesuai kemajuan animasi (0.0 sampai 1.0).
 */

/**
 * Menggabungkan koordinat GeoJSON dari semua segmen menjadi satu array berurutan.
 * @param {Array<{ geometry: { coordinates: number[][] } }>} legResults - Daftar segmen rute.
 * @returns {number[][]} Koordinat [lng, lat] berurutan tanpa titik sambung ganda.
 */
function flattenRouteCoordinates(legResults) {
  const merged = [];

  for (const leg of legResults) {
    const coords = leg?.geometry?.coordinates || [];
    for (const point of coords) {
      const prev = merged[merged.length - 1];
      if (prev && prev[0] === point[0] && prev[1] === point[1]) {
        continue;
      }
      merged.push(point);
    }
  }

  return merged;
}

/**
 * Menentukan posisi [lng, lat] kendaraan pada kemajuan animasi (0.0 hingga 1.0).
 * @param {number[][]} coords - Daftar koordinat [lng, lat] sepanjang rute.
 * @param {number} progress - Kemajuan animasi dari 0 (awal) hingga 1 (akhir).
 * @returns {number[] | null} Koordinat posisi kendaraan saat ini.
 */
function interpolatePositionAlongPath(coords, progress) {
  if (!Array.isArray(coords) || coords.length === 0) {
    return null;
  }
  if (coords.length === 1 || progress <= 0) {
    return coords[0];
  }
  if (progress >= 1) {
    return coords[coords.length - 1];
  }

  const segmentLengths = [];
  let totalLength = 0;

  for (let i = 0; i < coords.length - 1; i++) {
    const dx = coords[i + 1][0] - coords[i][0];
    const dy = coords[i + 1][1] - coords[i][1];
    const len = Math.hypot(dx, dy);
    segmentLengths.push(len);
    totalLength += len;
  }

  if (totalLength === 0) {
    return coords[0];
  }

  const targetDistance = progress * totalLength;
  let traveled = 0;

  for (let i = 0; i < segmentLengths.length; i++) {
    const segLen = segmentLengths[i];
    if (traveled + segLen >= targetDistance) {
      const ratio = segLen === 0 ? 0 : (targetDistance - traveled) / segLen;
      const lng = coords[i][0] + (coords[i + 1][0] - coords[i][0]) * ratio;
      const lat = coords[i][1] + (coords[i + 1][1] - coords[i][1]) * ratio;
      return [lng, lat];
    }
    traveled += segLen;
  }

  return coords[coords.length - 1];
}

// Ekspor fungsi agar dapat diuji langsung menggunakan Node.js.
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    calculateSequentialOrder,
    calculateGreedyOrder,
    buildRouteSummary,
    compareRouteResults,
    formatDistance,
    flattenRouteCoordinates,
    interpolatePositionAlongPath
  };
}
