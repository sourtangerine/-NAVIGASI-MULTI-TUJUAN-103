/**
 * ============================================================================
 * app.js — Pengendali Peta 3D, OSRM API, Animasi & Tampilan UI
 * ============================================================================
 * Dibagi menjadi 6 bagian agar mudah dipresentasikan saat demo:
 * - BAGIAN 1: Konfigurasi, Titik Demo ITS, & State Aplikasi
 * - BAGIAN 2: Peta 3D MapLibre, Bangunan 3D, & Toggle 2D/3D
 * - BAGIAN 3: Permintaan Data Jalan ke Server OSRM (/table & /route)
 * - BAGIAN 4: Eksekusi Mode Rute (Sesuai Urutan, Greedy, & Bandingkan)
 * - BAGIAN 5: Pembaruan UI Panel, Marker, & Garis Rute Berwarna
 * - BAGIAN 6: Animasi Kendaraan (Play/Pause) & Event Klik Pengguna
 * ============================================================================
 */

/* === BAGIAN 1: Konfigurasi, Titik Demo ITS, & State Aplikasi ===
 * Poin demo: Menyimpan pengaturan peta, palet warna tiap segmen jalan,
 * titik contoh di sekitar ITS Surabaya, serta seluruh state aktif aplikasi.
 */
const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const OSRM_BASE_URL = "https://router.project-osrm.org";
const ITS_CENTER = [112.7947, -7.2817]; // [longitude, latitude] area kampus ITS Surabaya
const MAX_DESTINATIONS = 5;
const PITCH_3D = 55;
const BEARING_3D = -15;

// Warna kontras tinggi untuk membedakan tiap segmen (leg) rute dan cocok dengan daftar panel.
const LEG_COLORS = ["#1d4ed8", "#0284c7", "#d97706", "#7c3aed", "#0d9488"];

// Titik demo di sekitar kampus ITS Surabaya; urutan klik sengaja menyilang agar
// perbedaan antara mode Sesuai Urutan dan Greedy mudah terlihat saat demo.
const DEMO_POINTS = {
  pickup: { label: "Bundaran ITS (Jemput)", lng: 112.79047, lat: -7.27931 },
  destinations: [
    { label: "Graha Sepuluh Nopember", lng: 112.7955, lat: -7.2856 },
    { label: "Teknik Informatika ITS", lng: 112.7972, lat: -7.2793 },
    { label: "Perpustakaan Pusat ITS", lng: 112.79565, lat: -7.28164 },
    { label: "Masjid Manarul Ilmi ITS", lng: 112.7918, lat: -7.2825 }
  ]
};

const state = {
  pickup: null,
  destinations: [],
  markers: [],
  activeMode: null, // "sequential" | "greedy" | "compare" | null
  isLoading: false,
  is3D: true,
  mapLoaded: false,
  buildingLayerIds: [],
  legLayerIds: [],
  comparisonLayerIds: [],
  animation: {
    coords: [],
    durationMs: 8000,
    progress: 0,
    isPlaying: false,
    lastFrameTime: null,
    rafId: null,
    marker: null
  }
};

const ui = {
  mapHint: document.getElementById("map-hint"),
  statusBanner: document.getElementById("status-banner"),
  statusText: document.getElementById("status-text"),
  errorBanner: document.getElementById("error-banner"),
  pointCounter: document.getElementById("point-counter"),
  pointsList: document.getElementById("points-list"),
  validationNote: document.getElementById("validation-note"),
  btnDemo: document.getElementById("btn-demo"),
  btnToggle3D: document.getElementById("btn-toggle-3d"),
  btnReset: document.getElementById("btn-reset"),
  btnSequential: document.getElementById("btn-sequential"),
  btnGreedy: document.getElementById("btn-greedy"),
  btnCompare: document.getElementById("btn-compare"),
  btnPlayPause: document.getElementById("btn-play-pause"),
  animationLabel: document.getElementById("animation-label"),
  animationProgress: document.getElementById("animation-progress"),
  resultCard: document.getElementById("result-card"),
  resultTitle: document.getElementById("result-title"),
  resultTotal: document.getElementById("result-total"),
  visitOrder: document.getElementById("visit-order"),
  legsList: document.getElementById("legs-list"),
  compareCard: document.getElementById("compare-card"),
  cmpSeqBox: document.getElementById("cmp-seq-box"),
  cmpGreedyBox: document.getElementById("cmp-greedy-box"),
  cmpSeqTotal: document.getElementById("cmp-seq-total"),
  cmpSeqOrder: document.getElementById("cmp-seq-order"),
  cmpGreedyTotal: document.getElementById("cmp-greedy-total"),
  cmpGreedyOrder: document.getElementById("cmp-greedy-order"),
  cmpDiff: document.getElementById("cmp-diff")
};

/* === BAGIAN 2: Peta 3D MapLibre, Bangunan 3D, & Toggle 2D/3D ===
 * Poin demo: Menginisialisasi peta OpenFreeMap Liberty dengan pitch 55 derajat,
 * kontrol zoom/rotasi bawaan, layer bangunan 3D, dan tombol ganti mode 2D/3D.
 */
const map = new maplibregl.Map({
  container: "map",
  style: MAP_STYLE_URL,
  center: ITS_CENTER,
  zoom: 15.2,
  pitch: PITCH_3D,
  bearing: BEARING_3D,
  antialias: true
});

map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");

/**
 * Mengaktifkan layer bangunan 3D (fill-extrusion) dari style Liberty atau fallback.
 */
function setup3DBuildingsLayer() {
  state.mapLoaded = true;
  const layers = map.getStyle()?.layers || [];
  const extrusionLayers = layers.filter((layer) => layer.type === "fill-extrusion");

  if (extrusionLayers.length > 0) {
    state.buildingLayerIds = extrusionLayers.map((layer) => layer.id);
  } else if (map.getSource("openmaptiles")) {
    map.addLayer({
      id: "building-3d-fallback",
      type: "fill-extrusion",
      source: "openmaptiles",
      "source-layer": "building",
      minzoom: 14,
      paint: {
        "fill-extrusion-color": "#d6cbb8",
        "fill-extrusion-height": ["coalesce", ["get", "render_height"], 10],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
        "fill-extrusion-opacity": 0.85
      }
    });
    state.buildingLayerIds = ["building-3d-fallback"];
  }

  apply3DVisibility();
}

/**
 * Mengatur tampil/sembunyinya bangunan 3D sesuai mode 2D atau 3D.
 */
function apply3DVisibility() {
  const visibility = state.is3D ? "visible" : "none";
  state.buildingLayerIds.forEach((layerId) => {
    if (map.getLayer(layerId)) {
      map.setLayoutProperty(layerId, "visibility", visibility);
    }
  });
}

/**
 * Mengganti sudut kamera peta antara 3D (pitch 55) dan 2D (pitch 0).
 */
function toggle3DMode() {
  state.is3D = !state.is3D;
  ui.btnToggle3D.textContent = state.is3D ? "Tampilan: 3D" : "Tampilan: 2D";
  ui.btnToggle3D.setAttribute("aria-pressed", String(state.is3D));

  apply3DVisibility();
  map.easeTo({
    pitch: state.is3D ? PITCH_3D : 0,
    bearing: state.is3D ? BEARING_3D : 0,
    duration: 550
  });
}

/**
 * Menunggu hingga style peta selesai dimuat sebelum menambah layer garis rute.
 */
function ensureMapReady() {
  if (state.mapLoaded || map.isStyleLoaded()) {
    state.mapLoaded = true;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    map.once("load", () => {
      state.mapLoaded = true;
      resolve();
    });
  });
}

/**
 * Mengatur zoom agar semua titik terlihat di layar dengan sudut kamera aktif.
 */
function fitMapToPoints(points) {
  if (points.length === 0) {
    return;
  }
  const bounds = new maplibregl.LngLatBounds();
  points.forEach((p) => bounds.extend([p.lng, p.lat]));
  map.fitBounds(bounds, {
    padding: 75,
    maxZoom: 16,
    pitch: state.is3D ? PITCH_3D : 0,
    bearing: state.is3D ? BEARING_3D : 0,
    duration: 700
  });
}

/* === BAGIAN 3: Permintaan Data Jalan ke Server OSRM ===
 * Poin demo: Ada 2 endpoint OSRM yang dipakai:
 * 1. /table -> mengambil matriks jarak antar semua titik untuk algoritma Greedy.
 * 2. /route -> mengambil bentuk garis jalan asli (GeoJSON) tiap segmen.
 */

/**
 * Mengambil matriks jarak jalan antar semua titik dari OSRM /table.
 */
async function fetchDistanceMatrix(points) {
  const coordsText = points.map((p) => `${p.lng},${p.lat}`).join(";");
  const url = `${OSRM_BASE_URL}/table/v1/driving/${coordsText}?annotations=distance`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Server OSRM mengembalikan status ${response.status}.`);
  }

  const data = await response.json();
  if (data.code !== "Ok" || !Array.isArray(data.distances)) {
    throw new Error("OSRM gagal menghitung matriks jarak.");
  }
  return data.distances;
}

/**
 * Mengambil geometri GeoJSON dan jarak aktual per segmen dari OSRM /route.
 */
async function fetchLegGeometries(order, points) {
  const requests = [];

  for (let i = 0; i < order.length - 1; i++) {
    const fromPoint = points[order[i]];
    const toPoint = points[order[i + 1]];
    const url =
      `${OSRM_BASE_URL}/route/v1/driving/` +
      `${fromPoint.lng},${fromPoint.lat};${toPoint.lng},${toPoint.lat}` +
      `?overview=full&geometries=geojson`;

    requests.push(
      fetch(url).then(async (res) => {
        if (!res.ok) {
          throw new Error(`Gagal memuat segmen rute (${res.status}).`);
        }
        const json = await res.json();
        if (json.code !== "Ok" || !json.routes || !json.routes[0]) {
          throw new Error("OSRM tidak menemukan rute jalan untuk salah satu segmen.");
        }
        return {
          fromIndex: order[i],
          toIndex: order[i + 1],
          distance: json.routes[0].distance,
          geometry: json.routes[0].geometry
        };
      })
    );
  }

  return Promise.all(requests);
}

/* === BAGIAN 4: Eksekusi Mode Rute (Sesuai Urutan, Greedy, & Bandingkan) ===
 * Poin demo: Menghubungkan data OSRM dengan fungsi di algorithm.js,
 * lalu menampilkan hasilnya ke peta dan panel samping.
 */

/**
 * Menjalankan mode "Sesuai Urutan" atau "Otomatis (Greedy)".
 */
async function runSingleMode(mode) {
  const points = getAllPoints();
  if (points.length < 3 || state.isLoading) {
    return;
  }

  clearError();
  setLoading(true, "Mengambil data jarak & rute jalan dari OSRM...");
  state.activeMode = mode;
  ui.compareCard.classList.add("hidden");

  try {
    const matrix = await fetchDistanceMatrix(points);
    const order =
      mode === "greedy"
        ? calculateGreedyOrder(matrix)
        : calculateSequentialOrder(state.destinations.length);

    const legGeometries = await fetchLegGeometries(order, points);
    const totalDistance = legGeometries.reduce((sum, leg) => sum + leg.distance, 0);

    await ensureMapReady();
    drawColoredRouteLegs(legGeometries);
    renderRouteResult(
      mode === "greedy" ? "Rute Otomatis (Greedy)" : "Rute Sesuai Urutan",
      { order, legs: legGeometries, totalDistance }
    );
    setupVehicleAnimation(legGeometries, totalDistance);
  } catch (error) {
    showError(error.message || "Terjadi kesalahan saat menghubungi server OSRM.");
  } finally {
    setLoading(false);
  }
}

/**
 * Menjalankan mode "Bandingkan": menghitung kedua mode lalu menampilkan selisihnya.
 */
async function runCompareMode() {
  const points = getAllPoints();
  if (points.length < 3 || state.isLoading) {
    return;
  }

  clearError();
  setLoading(true, "Membandingkan rute Sesuai Urutan dan Greedy...");
  state.activeMode = "compare";

  try {
    const matrix = await fetchDistanceMatrix(points);
    const seqOrder = calculateSequentialOrder(state.destinations.length);
    const greedyOrder = calculateGreedyOrder(matrix);

    const [seqLegs, greedyLegs] = await Promise.all([
      fetchLegGeometries(seqOrder, points),
      fetchLegGeometries(greedyOrder, points)
    ]);

    const seqTotal = seqLegs.reduce((sum, leg) => sum + leg.distance, 0);
    const greedyTotal = greedyLegs.reduce((sum, leg) => sum + leg.distance, 0);

    const seqSummary = { order: seqOrder, legs: seqLegs, totalDistance: seqTotal };
    const greedySummary = { order: greedyOrder, legs: greedyLegs, totalDistance: greedyTotal };
    const diffInfo = compareRouteResults(seqSummary, greedySummary);

    await ensureMapReady();
    drawColoredRouteLegs(greedyLegs, seqLegs);
    renderRouteResult("Rute Greedy (Garis Berwarna)", greedySummary);
    setupVehicleAnimation(greedyLegs, greedyTotal);

    ui.cmpSeqTotal.textContent = formatDistance(seqTotal);
    ui.cmpSeqOrder.textContent = seqOrder.map((i) => (i === 0 ? "P" : i)).join(" → ");
    ui.cmpGreedyTotal.textContent = formatDistance(greedyTotal);
    ui.cmpGreedyOrder.textContent = greedyOrder.map((i) => (i === 0 ? "P" : i)).join(" → ");

    ui.cmpSeqBox.classList.toggle("is-winner", diffInfo.fasterMode === "sequential");
    ui.cmpGreedyBox.classList.toggle("is-winner", diffInfo.fasterMode === "greedy");

    if (diffInfo.fasterMode === "greedy") {
      ui.cmpDiff.textContent =
        `Selisih: ${formatDistance(diffInfo.difference)} (${diffInfo.percentDiff.toFixed(1)}%) — ` +
        `Otomatis (Greedy) lebih pendek.`;
    } else if (diffInfo.fasterMode === "sequential") {
      ui.cmpDiff.textContent =
        `Selisih: ${formatDistance(diffInfo.difference)} (${diffInfo.percentDiff.toFixed(1)}%) — ` +
        `Sesuai Urutan lebih pendek (Greedy tidak selalu optimal).`;
    } else {
      ui.cmpDiff.textContent = "Selisih: 0 m — Kedua rute memiliki total jarak yang sama.";
    }

    ui.compareCard.classList.remove("hidden");
  } catch (error) {
    showError(error.message || "Gagal membandingkan rute dari server OSRM.");
  } finally {
    setLoading(false);
  }
}

/* === BAGIAN 5: Pembaruan UI Panel, Marker, & Garis Rute Berwarna ===
 * Poin demo: Mengelola status tombol (nonaktif jika titik kurang), menampilkan
 * daftar titik, menggambar marker P/1..5, dan mewarnai tiap segmen di peta & panel.
 */

/**
 * Menggabungkan Titik Jemput (indeks 0) dengan daftar Tujuan (indeks 1..N).
 */
function getAllPoints() {
  return state.pickup ? [state.pickup, ...state.destinations] : [];
}

/**
 * Mengembalikan nama singkat titik ("Jemput" atau "Tujuan X").
 */
function getPointShortName(index) {
  return index === 0 ? "Jemput" : `Tujuan ${index}`;
}

/**
 * Menampilkan atau menyembunyikan indikator loading saat menunggu server OSRM.
 */
function setLoading(loading, message = "Memuat rute dari OSRM...") {
  state.isLoading = loading;
  if (loading) {
    ui.statusText.textContent = message;
    ui.statusBanner.classList.remove("hidden");
    ui.errorBanner.classList.add("hidden");
  } else {
    ui.statusBanner.classList.add("hidden");
  }
  updateControlStates();
}

/**
 * Menampilkan pesan error apabila jaringan/OSRM bermasalah atau batas titik tercapai.
 */
function showError(message) {
  ui.errorBanner.textContent = message;
  ui.errorBanner.classList.remove("hidden");
}

/**
 * Menghapus pesan error yang sedang tampil.
 */
function clearError() {
  ui.errorBanner.textContent = "";
  ui.errorBanner.classList.add("hidden");
}

/**
 * Mengatur tombol aktif/nonaktif dan teks petunjuk sesuai jumlah titik saat ini.
 */
function updateControlStates() {
  const hasPoints = Boolean(state.pickup);
  const enoughDestinations = state.destinations.length >= 2;
  const hasRouteForAnimation = state.animation.coords.length >= 2;

  ui.btnDemo.disabled = state.isLoading;
  ui.btnReset.disabled = state.isLoading || !hasPoints;
  ui.btnSequential.disabled = state.isLoading || !enoughDestinations;
  ui.btnGreedy.disabled = state.isLoading || !enoughDestinations;
  ui.btnCompare.disabled = state.isLoading || !enoughDestinations;
  ui.btnPlayPause.disabled = state.isLoading || !hasRouteForAnimation;

  ui.btnSequential.classList.toggle("is-active", state.activeMode === "sequential");
  ui.btnGreedy.classList.toggle("is-active", state.activeMode === "greedy");
  ui.btnCompare.classList.toggle("is-active", state.activeMode === "compare");

  if (!state.pickup) {
    ui.mapHint.innerHTML = "Klik peta untuk menentukan <strong>Titik Jemput (P)</strong>";
  } else if (state.destinations.length < 2) {
    ui.mapHint.innerHTML = `Tambahkan minimal <strong>${2 - state.destinations.length} tujuan</strong> lagi`;
  } else if (state.destinations.length < MAX_DESTINATIONS) {
    ui.mapHint.innerHTML = "Klik peta untuk menambah tujuan (maks 5), atau pilih mode rute";
  } else {
    ui.mapHint.innerHTML = "Maksimal 5 tujuan tercapai. Pilih mode rute di panel.";
  }

  ui.validationNote.classList.toggle("hidden", enoughDestinations);
}

/**
 * Merender daftar Titik Jemput dan Tujuan pada panel samping.
 */
function renderPointsList() {
  const allPoints = getAllPoints();
  ui.pointCounter.textContent = `${allPoints.length} / ${MAX_DESTINATIONS + 1} titik`;

  if (allPoints.length === 0) {
    ui.pointsList.innerHTML =
      '<li class="empty-state">Belum ada titik. Klik peta atau tekan Load Demo.</li>';
    return;
  }

  ui.pointsList.innerHTML = allPoints
    .map((point, index) => {
      const isPickup = index === 0;
      const badgeText = isPickup ? "P" : String(index);
      const badgeClass = isPickup ? "pickup" : "destination";
      const title = point.label || (isPickup ? "Titik Jemput" : `Tujuan ${index}`);
      return `
        <li class="point-item">
          <div class="point-left">
            <span class="point-badge ${badgeClass}">${badgeText}</span>
            <span>${title}</span>
          </div>
          <span class="point-coords">${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}</span>
        </li>
      `;
    })
    .join("");
}

/**
 * Menampilkan marker pin di peta untuk Titik Jemput (P) dan Tujuan (1–5).
 */
function renderMarkers() {
  state.markers.forEach((marker) => marker.remove());
  state.markers = [];

  getAllPoints().forEach((point, index) => {
    const el = document.createElement("div");
    el.className = `map-marker ${index === 0 ? "pickup" : "destination"}`;
    el.textContent = index === 0 ? "P" : String(index);
    el.addEventListener("click", (e) => e.stopPropagation());

    const marker = new maplibregl.Marker({ element: el })
      .setLngLat([point.lng, point.lat])
      .addTo(map);
    state.markers.push(marker);
  });
}

/**
 * Menghapus semua garis rute yang ada di peta sebelum menggambar rute baru.
 */
function clearRouteLayers() {
  [...state.legLayerIds, ...state.comparisonLayerIds].forEach((id) => {
    if (map.getLayer(id)) {
      map.removeLayer(id);
    }
    if (map.getSource(id)) {
      map.removeSource(id);
    }
  });
  state.legLayerIds = [];
  state.comparisonLayerIds = [];
}

/**
 * Menggambar tiap segmen jalan dengan warna berbeda sesuai daftar pada panel samping.
 */
function drawColoredRouteLegs(legResults, ghostLegs = null) {
  clearRouteLayers();

  if (Array.isArray(ghostLegs)) {
    ghostLegs.forEach((leg, idx) => {
      const id = `compare-leg-${idx}`;
      map.addSource(id, {
        type: "geojson",
        data: { type: "Feature", geometry: leg.geometry }
      });
      map.addLayer({
        id,
        type: "line",
        source: id,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#0f2347",
          "line-width": 4,
          "line-dasharray": [2, 2],
          "line-opacity": 0.55
        }
      });
      state.comparisonLayerIds.push(id);
    });
  }

  legResults.forEach((leg, idx) => {
    const id = `route-leg-${idx}`;
    const color = LEG_COLORS[idx % LEG_COLORS.length];

    map.addSource(id, {
      type: "geojson",
      data: { type: "Feature", geometry: leg.geometry }
    });

    map.addLayer({
      id,
      type: "line",
      source: id,
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": color,
        "line-width": 5.5,
        "line-opacity": 0.94
      }
    });

    state.legLayerIds.push(id);
  });

  fitMapToPoints(getAllPoints());
}

/**
 * Menampilkan urutan kunjungan dan daftar jarak per segmen dengan warna serasi.
 */
function renderRouteResult(title, summary) {
  ui.resultTitle.textContent = title;
  ui.resultTotal.textContent = formatDistance(summary.totalDistance);

  const orderLabels = summary.order.map((idx) => (idx === 0 ? "Jemput" : `${idx}`));
  ui.visitOrder.textContent = `Urutan: ${orderLabels.join(" → ")}`;

  ui.legsList.innerHTML = summary.legs
    .map((leg, idx) => {
      const color = LEG_COLORS[idx % LEG_COLORS.length];
      return `
        <li class="leg-item">
          <div class="leg-left">
            <span class="leg-swatch" style="background:${color}"></span>
            <span>${getPointShortName(leg.fromIndex)} → ${getPointShortName(leg.toIndex)}</span>
          </div>
          <span class="leg-distance">${formatDistance(leg.distance)}</span>
        </li>
      `;
    })
    .join("");

  ui.resultCard.classList.remove("hidden");
}

/* === BAGIAN 6: Animasi Kendaraan & Event Klik Pengguna ===
 * Poin demo: Menggerakkan marker kendaraan sepanjang koordinat rute dengan
 * requestAnimationFrame (tombol Putar/Jeda), serta menangani klik peta, Demo, dan Reset.
 */

/**
 * Menghentikan animasi dan menghapus marker kendaraan dari peta.
 */
function resetVehicleAnimation() {
  if (state.animation.rafId !== null) {
    cancelAnimationFrame(state.animation.rafId);
    state.animation.rafId = null;
  }
  if (state.animation.marker) {
    state.animation.marker.remove();
    state.animation.marker = null;
  }

  state.animation.coords = [];
  state.animation.progress = 0;
  state.animation.isPlaying = false;
  state.animation.lastFrameTime = null;

  ui.btnPlayPause.textContent = "Putar";
  ui.animationLabel.textContent = "Animasi kendaraan siap";
  ui.animationProgress.style.width = "0%";
  updateControlStates();
}

/**
 * Menempatkan marker kendaraan di awal rute setelah rute selesai dihitung.
 */
function setupVehicleAnimation(legResults, totalDistance) {
  resetVehicleAnimation();

  const coords = flattenRouteCoordinates(legResults);
  if (coords.length < 2) {
    return;
  }

  state.animation.coords = coords;
  state.animation.durationMs = Math.min(18000, Math.max(6000, totalDistance * 3));
  state.animation.progress = 0;

  const el = document.createElement("div");
  el.className = "vehicle-marker";
  el.setAttribute("aria-label", "Posisi kendaraan");
  el.innerHTML =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">' +
    '<path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/>' +
    "</svg>";

  state.animation.marker = new maplibregl.Marker({ element: el })
    .setLngLat(coords[0])
    .addTo(map);

  updateControlStates();
}

/**
 * Memperbarui posisi marker kendaraan di setiap frame animasi.
 */
function stepVehicleAnimation(timestamp) {
  if (!state.animation.isPlaying) {
    return;
  }

  if (state.animation.lastFrameTime === null) {
    state.animation.lastFrameTime = timestamp;
  }

  const deltaMs = timestamp - state.animation.lastFrameTime;
  state.animation.lastFrameTime = timestamp;
  state.animation.progress += deltaMs / state.animation.durationMs;

  if (state.animation.progress >= 1) {
    state.animation.progress = 1;
    state.animation.isPlaying = false;
    state.animation.rafId = null;
    ui.btnPlayPause.textContent = "Putar";
    ui.animationLabel.textContent = "Perjalanan selesai";
  }

  const pos = interpolatePositionAlongPath(
    state.animation.coords,
    state.animation.progress
  );
  if (pos && state.animation.marker) {
    state.animation.marker.setLngLat(pos);
  }
  ui.animationProgress.style.width = `${Math.round(state.animation.progress * 100)}%`;

  if (state.animation.isPlaying) {
    state.animation.rafId = requestAnimationFrame(stepVehicleAnimation);
  }
}

/**
 * Memulai atau menjeda animasi kendaraan.
 */
function togglePlayPause() {
  if (state.animation.coords.length < 2) {
    return;
  }

  if (state.animation.isPlaying) {
    state.animation.isPlaying = false;
    state.animation.lastFrameTime = null;
    if (state.animation.rafId !== null) {
      cancelAnimationFrame(state.animation.rafId);
      state.animation.rafId = null;
    }
    ui.btnPlayPause.textContent = "Putar";
    ui.animationLabel.textContent = "Animasi dijeda";
    return;
  }

  if (state.animation.progress >= 1) {
    state.animation.progress = 0;
  }

  state.animation.isPlaying = true;
  state.animation.lastFrameTime = null;
  ui.btnPlayPause.textContent = "Jeda";
  ui.animationLabel.textContent = "Kendaraan bergerak...";
  state.animation.rafId = requestAnimationFrame(stepVehicleAnimation);
}

/**
 * Menambahkan Titik Jemput pada klik pertama dan 1–5 Tujuan pada klik berikutnya.
 */
function handleMapClick(event) {
  if (state.isLoading) {
    return;
  }
  clearError();

  const { lng, lat } = event.lngLat;

  if (!state.pickup) {
    state.pickup = { label: "Titik Jemput", lng, lat };
  } else if (state.destinations.length < MAX_DESTINATIONS) {
    const nextNumber = state.destinations.length + 1;
    state.destinations.push({ label: `Tujuan ${nextNumber}`, lng, lat });
  } else {
    showError("Maksimal 5 tujuan sudah tercapai. Tekan Reset untuk mengulang.");
    return;
  }

  state.activeMode = null;
  clearRouteLayers();
  resetVehicleAnimation();
  ui.resultCard.classList.add("hidden");
  ui.compareCard.classList.add("hidden");

  renderMarkers();
  renderPointsList();
  updateControlStates();
}

/**
 * Memuat titik contoh di sekitar kampus ITS Surabaya.
 */
function loadDemoPoints() {
  if (state.isLoading) {
    return;
  }
  clearError();
  clearRouteLayers();
  resetVehicleAnimation();
  ui.resultCard.classList.add("hidden");
  ui.compareCard.classList.add("hidden");

  state.pickup = { ...DEMO_POINTS.pickup };
  state.destinations = DEMO_POINTS.destinations.map((d) => ({ ...d }));
  state.activeMode = null;

  renderMarkers();
  renderPointsList();
  updateControlStates();
  fitMapToPoints(getAllPoints());
}

/**
 * Menghapus seluruh titik, garis rute, dan animasi untuk memulai ulang.
 */
function resetAll() {
  if (state.isLoading) {
    return;
  }
  clearError();
  clearRouteLayers();
  resetVehicleAnimation();

  state.pickup = null;
  state.destinations = [];
  state.activeMode = null;

  ui.resultCard.classList.add("hidden");
  ui.compareCard.classList.add("hidden");

  renderMarkers();
  renderPointsList();
  updateControlStates();

  map.flyTo({
    center: ITS_CENTER,
    zoom: 15.2,
    pitch: state.is3D ? PITCH_3D : 0,
    bearing: state.is3D ? BEARING_3D : 0,
    duration: 600
  });
}

// Menghubungkan event peta dan seluruh tombol di panel kontrol.
map.on("load", setup3DBuildingsLayer);
map.on("click", handleMapClick);

ui.btnDemo.addEventListener("click", loadDemoPoints);
ui.btnToggle3D.addEventListener("click", toggle3DMode);
ui.btnReset.addEventListener("click", resetAll);
ui.btnSequential.addEventListener("click", () => runSingleMode("sequential"));
ui.btnGreedy.addEventListener("click", () => runSingleMode("greedy"));
ui.btnCompare.addEventListener("click", runCompareMode);
ui.btnPlayPause.addEventListener("click", togglePlayPause);

// Tampilan awal saat halaman pertama kali dibuka.
renderPointsList();
updateControlStates();
