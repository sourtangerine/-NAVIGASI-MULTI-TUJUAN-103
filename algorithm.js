/**
 * algorithm.js
 * Kumpulan fungsi murni untuk menghitung urutan rute, membandingkan hasil,
 * dan menghitung posisi animasi kendaraan di sepanjang garis rute.
 * Tidak bergantung pada DOM atau MapLibre agar mudah dipelajari dan diuji.
 */

/**
 * Membuat urutan kunjungan sesuai urutan klik pengguna.
 * Indeks 0 selalu Titik Jemput, sedangkan 1..destinationCount adalah titik tujuan.
 * @param {number} destinationCount - Jumlah titik tujuan (minimal 2, maksimal 5).
 * @returns {number[]} Daftar indeks urutan kunjungan, misalnya [0, 1, 2, 3].
 */
function calculateSequentialOrder(destinationCount) {
  const order = [0];
  for (let i = 1; i <= destinationCount; i++) {
    order.push(i);
  }
  return order;
}

/**
 * Menghitung urutan kunjungan menggunakan algoritma Greedy (Nearest Neighbor).
 * Dari posisi saat ini, algoritma selalu memilih tujuan yang belum dikunjungi
 * dengan jarak jalan paling pendek berdasarkan matriks jarak OSRM /table.
 * @param {number[][]} distanceMatrix - Matriks jarak (meter) berukuran N x N.
 * @returns {number[]} Daftar indeks urutan kunjungan versi Greedy.
 */
function calculateGreedyOrder(distanceMatrix) {
  const totalPoints = distanceMatrix.length;
  if (totalPoints <= 1) {
    return [0];
  }

  // Menandai titik mana saja yang sudah dikunjungi; titik 0 (jemput) sudah dikunjungi di awal.
  const visited = new Array(totalPoints).fill(false);
  visited[0] = true;

  const order = [0];
  let currentIndex = 0;

  // Ulangi sebanyak jumlah tujuan (totalPoints - 1) untuk memilih tujuan berikutnya.
  for (let step = 0; step < totalPoints - 1; step++) {
    let nearestIndex = -1;
    let nearestDistance = Infinity;

    // Cek semua titik tujuan (indeks 1 sampai selesai) yang belum dikunjungi.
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

    // Jika ada titik yang tidak terjangkau (jarak null/Infinity), hentikan pencarian.
    if (nearestIndex === -1) {
      throw new Error("Tidak ditemukan rute jalan ke salah satu titik tujuan.");
    }

    visited[nearestIndex] = true;
    order.push(nearestIndex);
    currentIndex = nearestIndex;
  }

  return order;
}

/**
 * Menghitung jarak tiap segmen (leg) dan total jarak dari sebuah urutan kunjungan.
 * @param {number[]} order - Urutan indeks titik yang dikunjungi, misalnya [0, 2, 1].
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

  return {
    order,
    legs,
    totalDistance
  };
}

/**
 * Membandingkan total jarak mode "Sesuai Urutan" dan "Otomatis (Greedy)".
 * Tidak mengasumsikan Greedy selalu lebih pendek karena pada beberapa kasus
 * rute berurutan bisa sama atau bahkan lebih pendek.
 * @param {{ totalDistance: number }} sequentialResult - Hasil ringkasan mode berurutan.
 * @param {{ totalDistance: number }} greedyResult - Hasil ringkasan mode Greedy.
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

  return {
    difference,
    percentDiff,
    fasterMode
  };
}

/**
 * Mengubah nilai jarak dalam meter menjadi teks yang rapi (m atau km).
 * @param {number} meters - Jarak dalam satuan meter.
 * @returns {string} Jarak terformat dalam bahasa Indonesia.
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

/**
 * Menggabungkan koordinat GeoJSON dari seluruh segmen rute menjadi satu jalur utuh
 * agar marker kendaraan dapat bergerak mulus dari awal hingga akhir.
 * @param {Array<{ geometry: { coordinates: number[][] } }>} legResults - Daftar segmen rute.
 * @returns {number[][]} Daftar koordinat [lng, lat] berurutan tanpa duplikasi titik sambung.
 */
function flattenRouteCoordinates(legResults) {
  const merged = [];

  for (const leg of legResults) {
    const coords = leg?.geometry?.coordinates || [];
    for (const point of coords) {
      const prev = merged[merged.length - 1];
      // Lewati titik jika sama persis dengan titik terakhir agar tidak ada langkah nol.
      if (prev && prev[0] === point[0] && prev[1] === point[1]) {
        continue;
      }
      merged.push(point);
    }
  }

  return merged;
}

/**
 * Menghitung posisi [lng, lat] kendaraan pada kemajuan animasi tertentu (0.0 sampai 1.0)
 * dengan interpolasi linear sepanjang garis koordinat rute.
 * @param {number[][]} coords - Daftar koordinat [lng, lat] jalur rute.
 * @param {number} progress - Nilai kemajuan animasi dari 0 (awal) sampai 1 (selesai).
 * @returns {number[] | null} Koordinat [lng, lat] posisi kendaraan, atau null jika kosong.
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

  // Hitung panjang tiap ruas garis serta total panjang jalur dalam satuan koordinat.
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

  // Cari ruas garis tempat posisi target berada, lalu lakukan interpolasi linear.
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

// Mengekspor fungsi jika file dijalankan di Node.js untuk keperluan pengujian unit.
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
