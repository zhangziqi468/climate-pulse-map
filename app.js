/* ============================================================
   地球水热脉搏 · Earth Hydro-Climate Observatory — app.js
   1. 100% 全屏沉浸式 3D 地球 + 实时大气风场粒子流线（Earth Nullschool 风格）
   2. 实时全球降水雷达与红外卫星云图（RainViewer API + 帧动画）
   3. 30 年气候变暖条纹（Open-Meteo ERA5 1996–2025 真实历史档案）
   4. 复合干热双变量站点 + GDACS 灾害 + 地理气候剖面仪
   ============================================================ */

(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  const HAZARD_META = {
    DR: { label: '干旱 Drought', color: '#f59e0b', icon: '🌵' },
    FL: { label: '洪涝 Flood', color: '#38bdf8', icon: '🌊' },
    WF: { label: '野火 Wildfire', color: '#ef4444', icon: '🔥' },
    TC: { label: '热带气旋 Cyclone', color: '#c084fc', icon: '🌀' }
  };

  // 3x3 双变量色彩矩阵 [soilTier: 0干,1中,2湿][tempTier: 0冷,1温,2热]
  const BV_MATRIX = [
    ['#818cf8', '#f59e0b', '#ec4899'],
    ['#64748b', '#94a3b8', '#fb923c'],
    ['#38bdf8', '#2dd4bf', '#facc15']
  ];

  // Ed Hawkins Warming Stripes 科学色带（深蓝 -> 浅蓝 -> 浅红 -> 深红）
  const STRIPE_COLORS = [
    '#08306b', '#08519c', '#2171b5', '#4292c6', '#6baed6',
    '#fcbba1', '#fc9272', '#fb6a4a', '#cb181d', '#67000d'
  ];

  const BOOKMARKS = {
    global:   { center: [95, 22], zoom: 1.65, pitch: 0, proj: 'globe' },
    china:    { center: [104.5, 35.5], zoom: 3.9, pitch: 15, proj: 'mercator' },
    asia:     { center: [112, 24], zoom: 3.0, pitch: 10, proj: 'globe' },
    europe:   { center: [12, 49], zoom: 3.7, pitch: 14, proj: 'mercator' },
    americas: { center: [-82, 16], zoom: 2.1, pitch: 8, proj: 'globe' },
    africa:   { center: [20, 4], zoom: 2.7, pitch: 10, proj: 'globe' }
  };

  const TRANSECT_PRESETS = {
    yangtze: { name: '长江三级阶梯剖面（拉萨 → 上海）', p1: [91.10, 29.65], p2: [121.47, 31.23], center: [106, 30.5], zoom: 4.1 },
    hu:      { name: '胡焕庸线气候剖面（黑河 → 腾冲）', p1: [127.50, 50.24], p2: [98.49, 25.02], center: [112, 37.5], zoom: 3.7 },
    eurasia: { name: '欧亚大陆纬向剖面（伦敦 → 北京）', p1: [-0.13, 51.51], p2: [116.41, 39.90], center: [58, 47], zoom: 2.2 }
  };

  const state = {
    gdacsAll: [],
    stationsAll: [],
    windGrid: null,
    windEnabled: true,
    radarEnabled: true,
    cloudEnabled: false,
    stationsEnabled: true,
    hazardsEnabled: true,
    radarHost: 'https://tilecache.rainviewer.com',
    radarFrames: [],
    radarIndex: 0,
    radarPlaying: false,
    radarTimer: null,
    cloudFrame: null,
    scope: 'all',
    projection: 'globe',
    basemap: 'dark',
    chartTab: 'series',
    lastProbeData: null,
    lastTransectData: null,
    drawingTransect: false,
    drawPoints: []
  };

  let map = null;
  let popup = null;
  let probeChart = null;
  let probeAbort = null;
  let stripesAbort = null;
  let windAnimId = null;

  /* ----------------------------------------------------------
     1. 面板开关（渐进式展示，保持主视野全屏沉浸）
     ---------------------------------------------------------- */
  function openLeftPanel() {
    $('#leftPanel').classList.remove('collapsed');
    $('#reopenLeft').classList.add('hidden');
  }

  function closeLeftPanel() {
    $('#leftPanel').classList.add('collapsed');
    $('#reopenLeft').classList.remove('hidden');
  }

  function openRightPanel() {
    $('#rightPanel').classList.remove('collapsed');
    $('#reopenRight').classList.add('hidden');
    if (probeChart) setTimeout(() => probeChart.resize(), 280);
  }

  function closeRightPanel() {
    $('#rightPanel').classList.add('collapsed');
    $('#reopenRight').classList.remove('hidden');
  }

  /* ----------------------------------------------------------
     2. 实时大气风场粒子流线（WindEngine）
     ---------------------------------------------------------- */
  const WindEngine = (() => {
    const PARTICLE_COUNT = 560;
    const particles = [];
    let canvas = null;
    let ctx = null;

    function init() {
      canvas = $('#windCanvas');
      ctx = canvas.getContext('2d');
      resize();
      for (let i = 0; i < PARTICLE_COUNT; i++) particles.push(randomParticle());
      window.addEventListener('resize', resize);
    }

    function resize() {
      if (!canvas) return;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }

    function randomParticle() {
      return {
        lon: -175 + Math.random() * 350,
        lat: -58 + Math.random() * 116,
        age: Math.floor(Math.random() * 75),
        maxAge: 55 + Math.floor(Math.random() * 45)
      };
    }

    function sampleWind(lon, lat) {
      const g = state.windGrid;
      if (!g || !g.points || !g.points.length) return { u: 3, v: 0.5, spd: 3 };
      const lats = g.lats;
      const lons = g.lons;
      const clampedLat = Math.max(lats[0], Math.min(lats[lats.length - 1], lat));
      let iLat = 0;
      while (iLat < lats.length - 2 && lats[iLat + 1] < clampedLat) iLat++;
      const wrappedLon = ((lon + 180) % 360 + 360) % 360 - 180;
      const clampedLon = Math.max(lons[0], Math.min(lons[lons.length - 1], wrappedLon));
      let iLon = 0;
      while (iLon < lons.length - 2 && lons[iLon + 1] < clampedLon) iLon++;

      const nLon = lons.length;
      const p00 = g.points[iLat * nLon + iLon];
      const p10 = g.points[iLat * nLon + iLon + 1];
      const p01 = g.points[(iLat + 1) * nLon + iLon];
      const p11 = g.points[(iLat + 1) * nLon + iLon + 1];
      if (!p00 || !p10 || !p01 || !p11) return { u: 2, v: 0, spd: 2 };

      const tx = (clampedLon - lons[iLon]) / (lons[iLon + 1] - lons[iLon] || 1);
      const ty = (clampedLat - lats[iLat]) / (lats[iLat + 1] - lats[iLat] || 1);
      const u = (1 - tx) * (1 - ty) * p00.u + tx * (1 - ty) * p10.u + (1 - tx) * ty * p01.u + tx * ty * p11.u;
      const v = (1 - tx) * (1 - ty) * p00.v + tx * (1 - ty) * p10.v + (1 - tx) * ty * p01.v + tx * ty * p11.v;
      return { u, v, spd: Math.hypot(u, v) };
    }

    function clear() {
      if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    function tick() {
      windAnimId = requestAnimationFrame(tick);
      if (!state.windEnabled || !map || !ctx || !state.windGrid) return;

      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.88)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'source-over';

      const zoom = map.getZoom();
      const stepScale = Math.max(0.015, 0.16 / Math.pow(1.45, zoom - 1.5));

      ctx.lineWidth = 1.5;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.age++;
        if (p.age > p.maxAge) { particles[i] = randomParticle(); continue; }
        const pt1 = map.project([p.lon, p.lat]);
        if (pt1.x < 0 || pt1.x > canvas.width || pt1.y < 0 || pt1.y > canvas.height) {
          particles[i] = randomParticle();
          continue;
        }
        const w = sampleWind(p.lon, p.lat);
        const nextLon = p.lon + w.u * stepScale;
        const nextLat = Math.max(-75, Math.min(75, p.lat + w.v * stepScale * 0.8));
        const pt2 = map.project([nextLon, nextLat]);
        if (Math.hypot(pt2.x - pt1.x, pt2.y - pt1.y) > 45) {
          particles[i] = randomParticle();
          continue;
        }

        const alpha = Math.min(0.82, 0.25 + w.spd / 16);
        ctx.strokeStyle = w.spd > 10 ? `rgba(251, 191, 36, ${alpha})` : `rgba(56, 189, 248, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(pt1.x, pt1.y);
        ctx.lineTo(pt2.x, pt2.y);
        ctx.stroke();

        p.lon = nextLon;
        p.lat = nextLat;
      }
    }

    function start() {
      init();
      if (!windAnimId) tick();
    }

    return { start, clear };
  })();

  /* ----------------------------------------------------------
     3. RainViewer 全球实时降水雷达 & 卫星红外云图
     ---------------------------------------------------------- */
  async function loadRainViewer() {
    try {
      const res = await fetch('https://api.rainviewer.com/public/weather-maps.json');
      const data = await res.json();
      state.radarHost = data.host || 'https://tilecache.rainviewer.com';
      state.radarFrames = data?.radar?.past || [];
      state.radarIndex = Math.max(0, state.radarFrames.length - 1);
      const irFrames = data?.satellite?.infrared || [];
      state.cloudFrame = irFrames.length ? irFrames[irFrames.length - 1] : null;

      applyRadarFrame(state.radarIndex);
      applyCloudLayer();
    } catch (err) {
      console.warn('RainViewer 加载提示:', err);
      $('#radarTimeLabel').textContent = '雷达暂不可用';
    }
  }

  function applyRadarFrame(idx) {
    if (!map || !state.radarFrames.length) return;
    const frame = state.radarFrames[idx];
    if (!frame) return;

    const tileUrl = `${state.radarHost}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`;
    if (map.getLayer('radar-layer')) map.removeLayer('radar-layer');
    if (map.getSource('radar-src')) map.removeSource('radar-src');

    map.addSource('radar-src', {
      type: 'raster',
      tiles: [tileUrl],
      tileSize: 256,
      maxzoom: 7
    });
    map.addLayer({
      id: 'radar-layer',
      type: 'raster',
      source: 'radar-src',
      layout: { visibility: state.radarEnabled ? 'visible' : 'none' },
      paint: { 'raster-opacity': 0.72, 'raster-fade-duration': 0 }
    }, 'gdacs-points');

    const d = new Date(frame.time * 1000);
    const hhmm = d.toTimeString().slice(0, 5);
    $('#radarTimeLabel').textContent = `RainViewer 雷达 ${hhmm}`;
  }

  function applyCloudLayer() {
    if (!map || !state.cloudFrame) return;
    const tileUrl = `${state.radarHost}${state.cloudFrame.path}/256/{z}/{x}/{y}/0/0_0.png`;
    if (map.getLayer('cloud-layer')) map.removeLayer('cloud-layer');
    if (map.getSource('cloud-src')) map.removeSource('cloud-src');

    map.addSource('cloud-src', {
      type: 'raster',
      tiles: [tileUrl],
      tileSize: 256,
      maxzoom: 7
    });
    map.addLayer({
      id: 'cloud-layer',
      type: 'raster',
      source: 'cloud-src',
      layout: { visibility: state.cloudEnabled ? 'visible' : 'none' },
      paint: { 'raster-opacity': 0.42 }
    }, 'gdacs-points');
  }

  /* ----------------------------------------------------------
     4. 30 年气候变暖条纹（Open-Meteo ERA5 1996-2025 真实档案）
     ---------------------------------------------------------- */
  async function loadWarmingStripes(lon, lat) {
    const container = $('#warmingStripes');
    const deltaEl = $('#warmingDelta');
    deltaEl.textContent = '正在计算 30 年均温...';
    container.innerHTML = '';

    if (stripesAbort) stripesAbort.abort();
    stripesAbort = new AbortController();

    try {
      const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&start_date=1996-01-01&end_date=2025-12-31&daily=temperature_2m_mean`;
      const res = await fetch(url, { signal: stripesAbort.signal });
      const data = await res.json();
      const times = data?.daily?.time || [];
      const temps = data?.daily?.temperature_2m_mean || [];
      if (!times.length) { deltaEl.textContent = '暂无历史档案'; return; }

      const yearSum = {};
      const yearCnt = {};
      for (let i = 0; i < times.length; i++) {
        const val = temps[i];
        if (val == null) continue;
        const yr = times[i].slice(0, 4);
        yearSum[yr] = (yearSum[yr] || 0) + val;
        yearCnt[yr] = (yearCnt[yr] || 0) + 1;
      }

      const years = Object.keys(yearSum).sort().slice(-30);
      const avgs = years.map((y) => yearSum[y] / yearCnt[y]);
      const baseMean = avgs.reduce((a, b) => a + b, 0) / avgs.length;

      const earlyMean = avgs.slice(0, 10).reduce((a, b) => a + b, 0) / Math.min(10, avgs.length);
      const recentMean = avgs.slice(-10).reduce((a, b) => a + b, 0) / Math.min(10, avgs.length);
      const diff = recentMean - earlyMean;
      deltaEl.textContent = `近10年较1996–2005 ${diff >= 0 ? '+' : ''}${diff.toFixed(2)}°C`;

      container.innerHTML = years.map((yr, idx) => {
        const anom = avgs[idx] - baseMean;
        // 将 [-1.8°C, +1.8°C] 映射到 0..9 色阶
        const norm = Math.max(0, Math.min(1, (anom + 1.8) / 3.6));
        const col = STRIPE_COLORS[Math.min(9, Math.floor(norm * 10))];
        return `<div class="stripe-bar" style="background:${col}" data-yr="${yr}" data-val="${avgs[idx].toFixed(1)}" data-anom="${anom >= 0 ? '+' : ''}${anom.toFixed(2)}"></div>`;
      }).join('');

      $$('.stripe-bar', container).forEach((bar) => {
        bar.addEventListener('mouseenter', () => {
          $('#stripesHoverTip').textContent = `${bar.dataset.yr}年: ${bar.dataset.val}°C (${bar.dataset.anom}°C)`;
        });
      });
    } catch (err) {
      if (err.name !== 'AbortError') deltaEl.textContent = '档案读取超时';
    }
  }

  /* ----------------------------------------------------------
     5. 极值榜单与双变量计算
     ---------------------------------------------------------- */
  function enrichStationBivariate(features) {
    for (const f of features) {
      const p = f.properties;
      const t = Number(p.temp) ?? 15;
      const s = Number(p.soil_moisture) ?? 0.25;
      const tTier = t < 10 ? 0 : t <= 24 ? 1 : 2;
      const sTier = s < 0.16 ? 0 : s <= 0.30 ? 1 : 2;
      p._bvColor = BV_MATRIX[sTier][tTier];
      p._bvLabel = ['极旱', '适中', '湿润'][sTier] + ' · ' + ['低温', '温和', '高温'][tTier];
      if (tTier === 2 && sTier === 0) p._bvLabel = '⚠️ 复合干热极值';
    }
  }

  function buildGraticule() {
    const features = [];
    for (let lon = -180; lon <= 180; lon += 15) {
      const coords = [];
      for (let lat = -85; lat <= 85; lat += 5) coords.push([lon, lat]);
      features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: {} });
    }
    for (let lat = -75; lat <= 75; lat += 15) {
      const coords = [];
      for (let lon = -180; lon <= 180; lon += 5) coords.push([lon, lat]);
      features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: {} });
    }
    return { type: 'FeatureCollection', features };
  }

  function renderExtremesAndRanking() {
    const list = state.stationsAll;
    if (!list.length) return;

    const byTempDesc = [...list].sort((a, b) => b.properties.temp - a.properties.temp);
    const byTempAsc = [...list].sort((a, b) => a.properties.temp - b.properties.temp);
    const byDry = [...list].sort((a, b) => a.properties.soil_moisture - b.properties.soil_moisture);
    const byFlood = [...list].sort((a, b) => b.properties.discharge_ratio - a.properties.discharge_ratio);

    const setCard = (id, valStr, feat) => {
      const el = $(id);
      if (!el || !feat) return;
      const p = feat.properties;
      el.querySelector('.ext-val').textContent = valStr;
      el.querySelector('.ext-place').textContent = `${p.name} · ${p.basin}`;
      el.onclick = () => flyAndProbe(feat);
    };

    setCard('#extHot', `${byTempDesc[0].properties.temp} °C`, byTempDesc[0]);
    setCard('#extCold', `${byTempAsc[0].properties.temp} °C`, byTempAsc[0]);
    setCard('#extDry', `${byDry[0].properties.soil_moisture} m³/m³`, byDry[0]);
    setCard('#extFlood', `${byFlood[0].properties.discharge_ratio} ×`, byFlood[0]);

    const filtered = list.filter((f) => state.scope === 'all' || f.properties.scope === state.scope);
    const sorted = filtered.sort((a, b) => b.properties.temp - a.properties.temp);

    const container = $('#stationList');
    container.innerHTML = sorted.slice(0, 35).map((f, idx) => {
      const p = f.properties;
      const badge = p.scope === 'china' ? '🇨🇳' : '🌐';
      return `
        <button type="button" class="st-row" data-sid="${esc(p.id)}">
          <span class="st-rank">${String(idx + 1).padStart(2, '0')}</span>
          <span class="st-info">
            <strong>${badge} ${esc(p.name)} <span style="font-weight:400;color:var(--text-muted)">${esc(p._bvLabel)}</span></strong>
            <small>${esc(p.continent)} · ${esc(p.basin)}</small>
          </span>
          <span class="st-metric" style="border-left:3px solid ${p._bvColor}">${p.temp}°C</span>
        </button>
      `;
    }).join('');

    $$('.st-row', container).forEach((btn) => {
      btn.addEventListener('click', () => {
        const feat = state.stationsAll.find((f) => f.properties.id === btn.dataset.sid);
        if (feat) flyAndProbe(feat);
      });
    });
  }

  function flyAndProbe(feat) {
    const [lon, lat] = feat.geometry.coordinates;
    const p = feat.properties;
    map.flyTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), 4.8), pitch: 18, duration: 1200 });
    probeLocation(lon, lat, `${p.name} · ${p.basin}`, p._bvLabel);
  }

  /* ----------------------------------------------------------
     6. 地理气候剖面仪
     ---------------------------------------------------------- */
  async function runTransect(p1, p2, title) {
    openRightPanel();
    state.chartTab = 'transect';
    $$('#chartTabs .ctab').forEach((b) => b.classList.toggle('active', b.dataset.ctab === 'transect'));

    const line = turf.lineString([p1, p2]);
    const totalKm = turf.length(line, { units: 'kilometers' });
    const steps = 12;
    const samplePts = [];
    for (let i = 0; i < steps; i++) {
      const dist = (totalKm * i) / (steps - 1);
      const pt = turf.along(line, dist, { units: 'kilometers' });
      pt.properties = { distKm: Math.round(dist) };
      samplePts.push(pt);
    }

    map.getSource('transect-src')?.setData({ type: 'FeatureCollection', features: [line, ...samplePts] });
    $('#probeTitle').textContent = title;
    $('#probeCoords').textContent = `全长 ${Math.round(totalKm)} km · 12 采样点`;
    $('#probeTag').textContent = '地理剖面切片';
    $('#chartStatus').textContent = '采样 DEM 与气象...';

    try {
      const lats = samplePts.map((pt) => pt.geometry.coordinates[1].toFixed(3)).join(',');
      const lons = samplePts.map((pt) => pt.geometry.coordinates[0].toFixed(3)).join(',');
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,soil_moisture_0_to_1cm`);
      const arr = await res.json();
      state.lastTransectData = {
        dists: samplePts.map((pt) => `${pt.properties.distKm}km`),
        elevs: arr.map((item) => Math.round(item.elevation ?? 0)),
        temps: arr.map((item) => item.current?.temperature_2m ?? 0),
        soils: arr.map((item) => item.current?.soil_moisture_0_to_1cm != null ? Number((item.current.soil_moisture_0_to_1cm * 100).toFixed(1)) : 0)
      };
      $('#chartStatus').textContent = '剖面采样完成';
      renderProbeChart();
    } catch (_) {
      $('#chartStatus').textContent = '剖面采样超时';
    }
  }

  /* ----------------------------------------------------------
     7. 地图初始化
     ---------------------------------------------------------- */
  function buildStyle() {
    return {
      version: 8,
      glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
      sources: {
        'esri-dark': {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 16
        },
        'esri-sat': {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 16
        },
        'graticule-src': { type: 'geojson', data: buildGraticule() },
        'gdacs-src': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
        'stations-src': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
        'transect-src': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
        'probe-src': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }
      },
      layers: [
        { id: 'bg-fill', type: 'background', paint: { 'background-color': '#050b14' } },
        {
          id: 'basemap-dark',
          type: 'raster',
          source: 'esri-dark',
          layout: { visibility: 'visible' },
          paint: { 'raster-opacity': 0.9, 'raster-brightness-max': 0.65, 'raster-contrast': 0.2 }
        },
        {
          id: 'basemap-sat',
          type: 'raster',
          source: 'esri-sat',
          layout: { visibility: 'none' },
          paint: { 'raster-opacity': 0.85, 'raster-brightness-max': 0.78 }
        },
        {
          id: 'graticule-line',
          type: 'line',
          source: 'graticule-src',
          paint: { 'line-color': 'rgba(56, 189, 248, 0.13)', 'line-width': 0.7 }
        },
        {
          id: 'gdacs-points',
          type: 'circle',
          source: 'gdacs-src',
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['coalesce', ['get', 'alertscore'], 1], 1, 7, 2, 10, 3, 13.5],
            'circle-color': [
              'match', ['get', 'eventtype'],
              'DR', '#f59e0b',
              'FL', '#38bdf8',
              'WF', '#ef4444',
              'TC', '#c084fc',
              '#94a3b8'
            ],
            'circle-opacity': 0.88,
            'circle-stroke-width': 2,
            'circle-stroke-color': 'rgba(255,255,255,0.75)'
          }
        },
        {
          id: 'station-points',
          type: 'circle',
          source: 'stations-src',
          filter: ['any', ['<=', ['get', 'tier'], 1], ['>=', ['zoom'], 3.2]],
          paint: {
            'circle-radius': [
              'interpolate', ['linear'], ['zoom'],
              1.5, ['case', ['==', ['get', 'tier'], 1], 5.5, 3.2],
              4.5, ['case', ['==', ['get', 'tier'], 1], 8.5, 6],
              8, 11
            ],
            'circle-color': ['get', '_bvColor'],
            'circle-opacity': 0.94,
            'circle-stroke-color': ['case', ['>', ['get', 'discharge_ratio'], 1.8], '#38bdf8', '#050b14'],
            'circle-stroke-width': ['case', ['>', ['get', 'discharge_ratio'], 1.8], 3, 1.5]
          }
        },
        {
          id: 'station-labels',
          type: 'symbol',
          source: 'stations-src',
          filter: ['any',
            ['all', ['==', ['get', 'tier'], 1], ['>=', ['zoom'], 2.4]],
            ['>=', ['zoom'], 4.2]
          ],
          layout: {
            'text-field': ['format', ['get', 'name'], { 'font-scale': 0.95 }, ' ', {}, ['concat', ['to-string', ['get', 'temp']], '°C'], { 'font-scale': 0.82, 'text-color': '#bae6fd' }],
            'text-size': 12,
            'text-offset': [0, 1.35],
            'text-anchor': 'top',
            'text-allow-overlap': false
          },
          paint: {
            'text-color': '#f8fafc',
            'text-halo-color': 'rgba(5, 11, 20, 0.92)',
            'text-halo-width': 1.6
          }
        },
        {
          id: 'transect-line',
          type: 'line',
          source: 'transect-src',
          filter: ['==', ['geometry-type'], 'LineString'],
          paint: { 'line-color': '#2dd4bf', 'line-width': 3.5, 'line-dasharray': [2, 1.2] }
        },
        {
          id: 'transect-pts',
          type: 'circle',
          source: 'transect-src',
          filter: ['==', ['geometry-type'], 'Point'],
          paint: { 'circle-radius': 4.5, 'circle-color': '#2dd4bf', 'circle-stroke-width': 1.5, 'circle-stroke-color': '#050b14' }
        },
        {
          id: 'probe-ring',
          type: 'circle',
          source: 'probe-src',
          paint: {
            'circle-radius': 14,
            'circle-color': 'rgba(56, 189, 248, 0.18)',
            'circle-stroke-width': 2.5,
            'circle-stroke-color': '#38bdf8'
          }
        }
      ]
    };
  }

  function initMap() {
    map = new maplibregl.Map({
      container: 'map',
      style: buildStyle(),
      center: BOOKMARKS.global.center,
      zoom: BOOKMARKS.global.zoom,
      maxPitch: 65,
      attributionControl: false
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    map.on('movestart', () => WindEngine.clear());
    map.on('error', (e) => { if (e && e.error) console.warn('MapLibre:', e.error.message || e.error); });

    map.once('style.load', async () => {
      try {
        map.setProjection({ type: state.projection });
      } catch (_) {
        state.projection = 'mercator';
      }
      bindMapInteractions();
      await loadSnapshots();
      WindEngine.start();
      loadRainViewer();
    });
  }

  async function loadSnapshots() {
    try {
      const [gRes, sRes, wRes] = await Promise.all([
        fetch('./data/gdacs_snapshot.geojson'),
        fetch('./data/climate_stations.geojson'),
        fetch('./data/wind_grid.json')
      ]);
      const [gData, sData, wData] = await Promise.all([gRes.json(), sRes.json(), wRes.json()]);
      state.gdacsAll = Array.isArray(gData?.features) ? gData.features : [];
      state.stationsAll = Array.isArray(sData?.features) ? sData.features : [];
      state.windGrid = wData;
      enrichStationBivariate(state.stationsAll);

      map.getSource('gdacs-src')?.setData({ type: 'FeatureCollection', features: state.gdacsAll });
      map.getSource('stations-src')?.setData({ type: 'FeatureCollection', features: state.stationsAll });
      $('#bigCount').textContent = state.gdacsAll.length;
      renderExtremesAndRanking();
    } catch (err) {
      console.error('加载本地快照失败:', err);
    }
  }

  /* ----------------------------------------------------------
     8. 地球听诊器与实时诊断
     ---------------------------------------------------------- */
  function runTurfScan(lon, lat) {
    const pt = turf.point([lon, lat]);
    let nearbyEvents = 0;
    let closestEvent = null;
    let minEventDist = Infinity;

    for (const f of state.gdacsAll) {
      const d = turf.distance(pt, f, { units: 'kilometers' });
      if (d <= 500) nearbyEvents++;
      if (d < minEventDist) { minEventDist = d; closestEvent = f; }
    }

    let nearestSt = null;
    let minStDist = Infinity;
    for (const st of state.stationsAll) {
      const d = turf.distance(pt, st, { units: 'kilometers' });
      if (d < minStDist) { minStDist = d; nearestSt = st; }
    }

    const evHtml = nearbyEvents > 0
      ? `500 km 内存在 <strong>${nearbyEvents}</strong> 起 GDACS 极端灾害`
      : `500 km 内暂无 GDACS 在案灾害`;
    const clHtml = closestEvent
      ? `；最近灾害为 <strong>${esc(closestEvent.properties.eventtype)}</strong>（约 ${Math.round(minEventDist)} km）`
      : '';
    const stHtml = nearestSt
      ? `<br>最近基准站：<strong>${esc(nearestSt.properties.name)}</strong>（${Math.round(minStDist)} km，${nearestSt.properties.temp}°C）`
      : '';
    $('#turfRes').innerHTML = `${evHtml}${clHtml}${stHtml}`;
  }

  async function probeLocation(lon, lat, title = '自定义经纬探测点', tag = '全球任意点诊断') {
    openRightPanel();
    const latStr = `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}`;
    const lonStr = `${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;

    $('#probeTitle').textContent = title;
    $('#probeCoords').textContent = `${latStr}, ${lonStr}`;
    $('#probeTag').textContent = tag;
    $('#chartStatus').textContent = '拉取 14 日遥测...';

    map.getSource('probe-src')?.setData({
      type: 'FeatureCollection',
      features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: {} }]
    });

    runTurfScan(lon, lat);
    loadWarmingStripes(lon, lat);

    if (probeAbort) probeAbort.abort();
    probeAbort = new AbortController();

    try {
      const wUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=temperature_2m,apparent_temperature,wind_speed_10m,soil_moisture_0_to_1cm&daily=temperature_2m_max,precipitation_sum,et0_fao_evapotranspiration&past_days=7&forecast_days=7&timezone=auto`;
      const fUrl = `https://flood-api.open-meteo.com/v1/flood?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&daily=river_discharge,river_discharge_mean&past_days=7&forecast_days=7`;

      const [wRes, fRes] = await Promise.all([
        fetch(wUrl, { signal: probeAbort.signal }),
        fetch(fUrl, { signal: probeAbort.signal })
      ]);
      const [w, fl] = await Promise.all([wRes.json(), fRes.json()]);

      const curTemp = w?.current?.temperature_2m;
      const appTemp = w?.current?.apparent_temperature;
      const curSoil = w?.current?.soil_moisture_0_to_1cm;
      const curWind = w?.current?.wind_speed_10m ?? 0;
      const precipSum = (w?.daily?.precipitation_sum || []).slice(0, 7).reduce((a, b) => a + (b || 0), 0);
      const et0Sum = (w?.daily?.et0_fao_evapotranspiration || []).slice(0, 7).reduce((a, b) => a + (b || 0), 0);
      const balance = precipSum - et0Sum;

      const disArr = fl?.daily?.river_discharge || [];
      const meanArr = fl?.daily?.river_discharge_mean || [];
      const curDis = disArr[6] ?? disArr[0] ?? null;
      const meanDis = meanArr[6] ?? meanArr[0] ?? 1;
      const disRatio = (curDis != null && meanDis > 0.1) ? curDis / meanDis : 1.0;

      $('#kpiTemp').textContent = curTemp != null ? `${curTemp.toFixed(1)} °C` : '--';
      $('#footTemp').textContent = appTemp != null ? `体感 ${appTemp.toFixed(1)} °C · 风速 ${curWind} km/h` : '--';
      $('#stateTemp').textContent = curTemp >= 32 ? '高温' : curTemp <= 0 ? '严寒' : '温和';

      $('#kpiSoil').textContent = curSoil != null ? `${curSoil.toFixed(3)}` : '海域';
      $('#stateSoil').textContent = curSoil == null ? '海洋' : curSoil < 0.15 ? '偏旱' : curSoil > 0.36 ? '饱和' : '正常';

      $('#kpiBalance').textContent = `${balance >= 0 ? '+' : ''}${balance.toFixed(1)} mm`;
      $('#stateBal').textContent = balance < -15 ? '亏缺' : balance > 20 ? '盈余' : '平衡';

      $('#kpiFlood').textContent = curDis != null ? `${curDis.toFixed(1)} m³/s` : '无河网';
      $('#footFlood').textContent = curDis != null ? `均值比 ${disRatio.toFixed(2)}×` : '非陆地集水区';
      $('#stateFlood').textContent = disRatio > 1.8 ? '偏高' : disRatio < 0.5 ? '偏枯' : '平稳';
      $('#chartStatus').textContent = 'LIVE 14D';

      state.lastProbeData = {
        dates: w?.daily?.time || [],
        tMax: w?.daily?.temperature_2m_max || [],
        precip: w?.daily?.precipitation_sum || [],
        discharge: disArr,
        radar: [
          Math.min(100, Math.max(5, ((curTemp ?? 15) + 20) * 1.6)),
          Math.min(100, Math.max(5, curSoil != null ? (1 - curSoil / 0.5) * 100 : 20)),
          Math.min(100, Math.max(5, disRatio * 35)),
          Math.min(100, Math.max(5, precipSum * 1.4)),
          Math.min(100, Math.max(5, curWind * 2.5))
        ]
      };
      if (state.chartTab === 'transect') {
        state.chartTab = 'series';
        $$('#chartTabs .ctab').forEach((b) => b.classList.toggle('active', b.dataset.ctab === 'series'));
      }
      renderProbeChart();
    } catch (err) {
      if (err.name !== 'AbortError') $('#chartStatus').textContent = '遥测离线';
    }
  }

  function renderProbeChart() {
    if (!probeChart) probeChart = echarts.init($('#probeChart'));

    if (state.chartTab === 'transect') {
      const td = state.lastTransectData;
      if (!td) {
        runTransect(TRANSECT_PRESETS.yangtze.p1, TRANSECT_PRESETS.yangtze.p2, TRANSECT_PRESETS.yangtze.name);
        return;
      }
      probeChart.setOption({
        backgroundColor: 'transparent',
        tooltip: { trigger: 'axis', backgroundColor: 'rgba(9,18,33,0.95)', textStyle: { color: '#f8fafc', fontSize: 12 } },
        legend: { data: ['海拔(m)', '气温(°C)', '土壤湿度(%)'], textStyle: { color: '#cbd5e1', fontSize: 11 }, top: 0 },
        grid: { left: 42, right: 38, top: 28, bottom: 24 },
        xAxis: { type: 'category', data: td.dists, axisLabel: { color: '#94a3b8', fontSize: 10.5 } },
        yAxis: [
          { type: 'value', name: '海拔m', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, axisLabel: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(148,163,184,0.1)' } } },
          { type: 'value', name: '°C/%', nameTextStyle: { color: '#fbbf24', fontSize: 10 }, axisLabel: { color: '#fbbf24', fontSize: 10 }, splitLine: { show: false } }
        ],
        series: [
          { name: '海拔(m)', type: 'line', smooth: true, areaStyle: { color: 'rgba(148,163,184,0.22)' }, lineStyle: { color: '#94a3b8', width: 1.5 }, data: td.elevs },
          { name: '气温(°C)', type: 'line', yAxisIndex: 1, smooth: true, lineStyle: { color: '#fbbf24', width: 2.2 }, itemStyle: { color: '#fbbf24' }, data: td.temps },
          { name: '土壤湿度(%)', type: 'line', yAxisIndex: 1, smooth: true, lineStyle: { color: '#2dd4bf', width: 2, type: 'dashed' }, itemStyle: { color: '#2dd4bf' }, data: td.soils }
        ]
      }, true);
      return;
    }

    if (!state.lastProbeData) return;
    const d = state.lastProbeData;

    if (state.chartTab === 'radar') {
      probeChart.setOption({
        backgroundColor: 'transparent',
        tooltip: { trigger: 'item' },
        radar: {
          radius: '64%',
          indicator: [
            { name: '热浪指数', max: 100 },
            { name: '表土干旱度', max: 100 },
            { name: '洪峰距平', max: 100 },
            { name: '7日降水强度', max: 100 },
            { name: '风场活跃度', max: 100 }
          ],
          axisName: { color: '#cbd5e1', fontSize: 11.5 },
          splitLine: { lineStyle: { color: 'rgba(148,163,184,0.22)' } },
          splitArea: { areaStyle: { color: ['rgba(56,189,248,0.03)', 'rgba(56,189,248,0.08)'] } }
        },
        series: [{
          type: 'radar',
          data: [{
            value: d.radar.map((v) => Math.round(v)),
            name: '五维水热异常指纹',
            areaStyle: { color: 'rgba(56, 189, 248, 0.28)' },
            lineStyle: { color: '#38bdf8', width: 2 },
            itemStyle: { color: '#2dd4bf' }
          }]
        }]
      }, true);
      return;
    }

    const shortDates = d.dates.map((s) => s.slice(5));
    probeChart.setOption({
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', backgroundColor: 'rgba(9,18,33,0.95)', borderColor: 'rgba(56,189,248,0.35)', textStyle: { color: '#f8fafc', fontSize: 12 } },
      legend: { data: ['最高气温(°C)', '降水(mm)', '河道径流(m³/s)'], textStyle: { color: '#cbd5e1', fontSize: 11.5 }, top: 0 },
      grid: { left: 38, right: 42, top: 30, bottom: 24 },
      xAxis: { type: 'category', data: shortDates, axisLabel: { color: '#94a3b8', fontSize: 11 } },
      yAxis: [
        { type: 'value', name: '°C/mm', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, axisLabel: { color: '#94a3b8', fontSize: 11 }, splitLine: { lineStyle: { color: 'rgba(148,163,184,0.1)' } } },
        { type: 'value', name: 'm³/s', nameTextStyle: { color: '#38bdf8', fontSize: 10 }, axisLabel: { color: '#38bdf8', fontSize: 11 }, splitLine: { show: false } }
      ],
      series: [
        { name: '最高气温(°C)', type: 'line', smooth: true, data: d.tMax, itemStyle: { color: '#fbbf24' }, lineStyle: { width: 2.2 } },
        { name: '降水(mm)', type: 'bar', data: d.precip, itemStyle: { color: 'rgba(45, 212, 191, 0.65)' } },
        { name: '河道径流(m³/s)', type: 'line', yAxisIndex: 1, smooth: true, data: d.discharge, itemStyle: { color: '#38bdf8' }, lineStyle: { width: 1.8, type: 'dashed' } }
      ]
    }, true);
  }

  /* ----------------------------------------------------------
     9. 事件绑定
     ---------------------------------------------------------- */
  function bindMapInteractions() {
    const showPopup = (lngLat, html) => {
      if (popup) popup.remove();
      popup = new maplibregl.Popup({ closeButton: true, maxWidth: '300px' }).setLngLat(lngLat).setHTML(html).addTo(map);
    };

    map.on('click', 'station-points', (e) => {
      if (state.drawingTransect) return;
      e.originalEvent._handled = true;
      const f = e.features[0];
      const p = f.properties;
      const [lon, lat] = f.geometry.coordinates;
      showPopup(e.lngLat, `
        <div style="font-weight:700;font-size:15px;margin-bottom:5px;color:#fff;">${esc(p.name)} · ${esc(p.basin)}</div>
        <div style="color:#fbbf24;margin-bottom:4px;">${esc(p._bvLabel)}</div>
        <div>实时气温：<b>${p.temp}°C</b> · 土壤湿度：<b>${p.soil_moisture} m³/m³</b></div>
      `);
      probeLocation(lon, lat, `${p.name} · ${p.basin}`, p._bvLabel);
    });

    map.on('click', 'gdacs-points', (e) => {
      if (state.drawingTransect) return;
      e.originalEvent._handled = true;
      const f = e.features[0];
      const p = f.properties;
      const [lon, lat] = f.geometry.coordinates;
      const meta = HAZARD_META[p.eventtype] || { label: p.eventtype, icon: '⚠' };
      let reportUrl = '#';
      try { const u = typeof p.url === 'string' ? JSON.parse(p.url) : p.url; if (u?.report) reportUrl = u.report; } catch (_) {}

      showPopup(e.lngLat, `
        <div style="font-weight:700;font-size:14.5px;margin-bottom:4px;">${meta.icon} ${esc(meta.label)} [${esc(p.alertlevel)}]</div>
        <div style="color:#cbd5e1;margin-bottom:6px;">${esc(p.name || p.eventname)}</div>
        <a href="${esc(reportUrl)}" target="_blank" rel="noopener" style="color:#38bdf8;font-weight:600;">查看 UN/JRC 官方报告 ↗</a>
      `);
      probeLocation(lon, lat, p.eventname || meta.label, `GDACS ${p.alertlevel}`);
    });

    map.on('click', (e) => {
      const { lng, lat } = e.lngLat;
      if (state.drawingTransect) {
        state.drawPoints.push([lng, lat]);
        if (state.drawPoints.length === 1) {
          $('#chartStatus').textContent = '已选起点，请再点选终点...';
          map.getSource('transect-src')?.setData({
            type: 'FeatureCollection',
            features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: {} }]
          });
        } else {
          const [p1, p2] = state.drawPoints;
          state.drawingTransect = false;
          state.drawPoints = [];
          $('#drawTransectBtn').classList.remove('drawing');
          $('#drawTransectBtn').textContent = '✏️ 手绘两点';
          map.getCanvas().style.cursor = '';
          runTransect(p1, p2, '自定义手绘气候剖面');
        }
        return;
      }
      if (e.originalEvent._handled) return;
      probeLocation(lng, lat, '自定义经纬探测点', '全球任意点诊断');
    });

    ['station-points', 'gdacs-points'].forEach((layer) => {
      map.on('mouseenter', layer, () => { if (!state.drawingTransect) map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', layer, () => { if (!state.drawingTransect) map.getCanvas().style.cursor = ''; });
    });
  }

  function bindUI() {
    $$('#regionNav .nav-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        $$('#regionNav .nav-chip').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const bm = BOOKMARKS[btn.dataset.bm];
        if (!bm || !map) return;
        if (bm.proj !== state.projection) {
          state.projection = bm.proj;
          map.setProjection({ type: bm.proj });
          $('#projToggle').textContent = bm.proj === 'globe' ? '🌐 3D 地球' : '🗺️ 平面墨卡托';
        }
        map.flyTo({ center: bm.center, zoom: bm.zoom, pitch: bm.pitch, duration: 1300 });
      });
    });

    $('#toggleLeft').addEventListener('click', closeLeftPanel);
    $('#reopenLeft').addEventListener('click', openLeftPanel);
    $('#toggleRight').addEventListener('click', closeRightPanel);
    $('#reopenRight').addEventListener('click', openRightPanel);

    $$('#scopeTabs .scope-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        $$('#scopeTabs .scope-tab').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.scope = btn.dataset.scope;
        renderExtremesAndRanking();
      });
    });

    $$('#chartTabs .ctab').forEach((btn) => {
      btn.addEventListener('click', () => {
        $$('#chartTabs .ctab').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.chartTab = btn.dataset.ctab;
        renderProbeChart();
      });
    });

    $$('#transectBtns .tr-btn[data-tr]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pre = TRANSECT_PRESETS[btn.dataset.tr];
        if (!pre) return;
        $$('#transectBtns .tr-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        map.flyTo({ center: pre.center, zoom: pre.zoom, duration: 1100 });
        runTransect(pre.p1, pre.p2, pre.name);
      });
    });

    $('#drawTransectBtn').addEventListener('click', () => {
      state.drawingTransect = !state.drawingTransect;
      state.drawPoints = [];
      const btn = $('#drawTransectBtn');
      btn.classList.toggle('drawing', state.drawingTransect);
      btn.textContent = state.drawingTransect ? '📍 请在地球点2个点' : '✏️ 手绘两点';
      map.getCanvas().style.cursor = state.drawingTransect ? 'crosshair' : '';
    });

    $('#clearTransectBtn').addEventListener('click', () => {
      state.drawingTransect = false;
      state.drawPoints = [];
      $('#drawTransectBtn').classList.remove('drawing');
      $('#drawTransectBtn').textContent = '✏️ 手绘两点';
      map.getCanvas().style.cursor = '';
      $$('#transectBtns .tr-btn').forEach((b) => b.classList.remove('active'));
      map.getSource('transect-src')?.setData({ type: 'FeatureCollection', features: [] });
    });

    // 底部各气象图层独立开关
    $('#windToggle').addEventListener('click', () => {
      state.windEnabled = !state.windEnabled;
      $('#windToggle').classList.toggle('active', state.windEnabled);
      $('#windCanvas').classList.toggle('off', !state.windEnabled);
      if (!state.windEnabled) WindEngine.clear();
    });

    $('#radarToggle').addEventListener('click', () => {
      state.radarEnabled = !state.radarEnabled;
      $('#radarToggle').classList.toggle('active', state.radarEnabled);
      if (map.getLayer('radar-layer')) map.setLayoutProperty('radar-layer', 'visibility', state.radarEnabled ? 'visible' : 'none');
    });

    $('#stationsToggle').addEventListener('click', () => {
      state.stationsEnabled = !state.stationsEnabled;
      $('#stationsToggle').classList.toggle('active', state.stationsEnabled);
      const vis = state.stationsEnabled ? 'visible' : 'none';
      if (map.getLayer('station-points')) map.setLayoutProperty('station-points', 'visibility', vis);
      if (map.getLayer('station-labels')) map.setLayoutProperty('station-labels', 'visibility', vis);
    });

    $('#hazardsToggle').addEventListener('click', () => {
      state.hazardsEnabled = !state.hazardsEnabled;
      $('#hazardsToggle').classList.toggle('active', state.hazardsEnabled);
      if (map.getLayer('gdacs-points')) map.setLayoutProperty('gdacs-points', 'visibility', state.hazardsEnabled ? 'visible' : 'none');
    });

    // 雷达帧动画播放
    $('#radarPlayBtn').addEventListener('click', () => {
      if (!state.radarFrames.length) return;
      state.radarPlaying = !state.radarPlaying;
      const btn = $('#radarPlayBtn');
      btn.classList.toggle('playing', state.radarPlaying);
      if (state.radarPlaying) {
        if (!state.radarEnabled) $('#radarToggle').click();
        btn.textContent = '⏸ 暂停雷达';
        state.radarTimer = setInterval(() => {
          state.radarIndex = (state.radarIndex + 1) % state.radarFrames.length;
          applyRadarFrame(state.radarIndex);
        }, 900);
      } else {
        clearInterval(state.radarTimer);
        btn.textContent = '▶ 雷达动画';
      }
    });

    $('#projToggle').addEventListener('click', () => {
      state.projection = state.projection === 'globe' ? 'mercator' : 'globe';
      map.setProjection({ type: state.projection });
      $('#projToggle').textContent = state.projection === 'globe' ? '🌐 3D 地球' : '🗺️ 平面墨卡托';
    });

    $('#baseToggle').addEventListener('click', () => {
      const order = ['dark', 'satellite', 'none'];
      const next = order[(order.indexOf(state.basemap) + 1) % order.length];
      state.basemap = next;
      map.setLayoutProperty('basemap-dark', 'visibility', next === 'dark' ? 'visible' : 'none');
      map.setLayoutProperty('basemap-sat', 'visibility', next === 'satellite' ? 'visible' : 'none');
      $('#baseToggle').textContent = next === 'dark' ? '🗺️ 深海暗色' : next === 'satellite' ? '🛰️ 卫星影像' : '🌌 纯净网格';
    });

    $('#refreshBtn').addEventListener('click', async () => {
      const btn = $('#refreshBtn');
      btn.disabled = true;
      btn.textContent = '⏳ 同步中...';
      await Promise.all([loadSnapshots(), loadRainViewer()]);
      btn.disabled = false;
      btn.textContent = '✓ 已同步';
      setTimeout(() => { btn.textContent = '🔄 实时同步'; }, 1800);
    });

    $('#applyTdt').addEventListener('click', () => {
      const tk = $('#tdtToken').value.trim();
      if (!tk) return;
      const tdtUrl = `https://t0.tianditu.gov.cn/cva_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=cva&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${encodeURIComponent(tk)}`;
      if (map.getLayer('tdt-cva')) map.removeLayer('tdt-cva');
      if (map.getSource('tdt-cva-src')) map.removeSource('tdt-cva-src');
      map.addSource('tdt-cva-src', { type: 'raster', tiles: [tdtUrl], tileSize: 256 });
      map.addLayer({ id: 'tdt-cva', type: 'raster', source: 'tdt-cva-src', paint: { 'raster-opacity': 0.92 } }, 'gdacs-points');
      $('#notesDialog').close();
    });

    const dlg = $('#notesDialog');
    $('#openNotes').addEventListener('click', () => dlg.showModal());
    $('#closeNotes').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

    const setMobile = (which) => {
      $('#leftPanel').classList.toggle('mobile-show', which === 'left');
      $('#rightPanel').classList.toggle('mobile-show', which === 'right');
      $('#mBtnLeft').classList.toggle('active', which === 'left');
      $('#mBtnMap').classList.toggle('active', which === 'map');
      $('#mBtnRight').classList.toggle('active', which === 'right');
      if (which === 'right' && probeChart) setTimeout(() => probeChart.resize(), 260);
    };
    $('#mBtnLeft').addEventListener('click', () => setMobile('left'));
    $('#mBtnMap').addEventListener('click', () => setMobile('map'));
    $('#mBtnRight').addEventListener('click', () => setMobile('right'));

    window.addEventListener('resize', () => { if (probeChart) probeChart.resize(); });
  }

  bindUI();
  initMap();
})();
