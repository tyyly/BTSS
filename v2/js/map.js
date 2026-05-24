/**
 * BTSS v2 - 地図モジュール (Leaflet)
 */

const MAP = (() => {

  let _map = null;
  let _initialized = false;
  let _layers = {};

  /* ── アイコン定義 ── */
  function makeIcon(bg, border, symbol, glow) {
    return L.divIcon({
      html: `<div style="background:${bg};border:2px solid ${border};width:18px;height:18px;
               display:flex;align-items:center;justify-content:center;font-size:10px;color:#fff;
               font-weight:bold;box-shadow:0 0 8px ${glow};">${symbol}</div>`,
      className:'', iconSize:[18,18], iconAnchor:[9,9],
    });
  }

  const ICONS = {
    shelterReal: makeIcon('#f59e0b','#d97706','★','rgba(245,158,11,0.6)'), // 実データ：金
    shelterMock: makeIcon('#22c55e','#16a34a','⌂','rgba(34,197,94,0.6)'),  // モック：緑
    camera:      makeIcon('#3b82f6','#2563eb','●','rgba(59,130,246,0.6)'),
    incident:    makeIcon('#f59e0b','#d97706','!','rgba(245,158,11,0.6)'),
    safeOk:      makeIcon('#22c55e','#16a34a','人','rgba(34,197,94,0.5)'),
    safeSup:     makeIcon('#ef4444','#dc2626','人','rgba(239,68,68,0.5)'),
    safeNA:      makeIcon('#475569','#334155','人','rgba(0,0,0,0.2)'),
    jmaWarn:     makeIcon('#ef4444','#b91c1c','⚠','rgba(239,68,68,0.7)'),  // 気象庁警報
    jmaAdv:      makeIcon('#f59e0b','#b45309','⚠','rgba(245,158,11,0.7)'), // 気象庁注意報
  };

  /* ── レイヤー生成 ── */
  function buildShelterLayer() {
    const lg = L.layerGroup();
    // 茨城：実データ（金色★）
    DATA.IBARAKI_REAL_SHELTERS.forEach(s => {
      L.marker(s.pos, { icon: ICONS.shelterReal })
        .bindPopup(`<b>${s.name}</b><br><small>${s.city}</small><br>
          収容: ${s.cap}<br>
          <span style="color:#f59e0b;font-size:11px;font-weight:700;">★ 国土地理院 実データ</span>`)
        .addTo(lg);
    });
    // 全国：モック（緑⌂）
    DATA.MOCK_NATIONAL_SHELTERS.forEach(s => {
      L.marker(s.pos, { icon: ICONS.shelterMock })
        .bindPopup(`<b>${s.name}</b><br><small>${s.city}</small><br>
          収容: ${s.cap}<br>
          <span style="color:#64748b;font-size:11px;">モックデータ</span>`)
        .addTo(lg);
    });
    return lg;
  }

  function buildCameraLayer() {
    const lg = L.layerGroup();
    DATA.CAMERAS.forEach((pos, i) => {
      L.marker(pos, { icon: ICONS.camera })
        .bindPopup(`<b>監視カメラ #${i + 1}</b><br>状態: 正常稼働中`)
        .addTo(lg);
    });
    return lg;
  }

  function buildIncidentLayer() {
    const lg = L.layerGroup();
    DATA.MOCK_INCIDENTS.forEach((inc, i) => {
      L.marker(inc.pos, { icon: ICONS.incident })
        .bindPopup(`<b>インシデント #${i + 1}</b><br>${inc.text}<br>
          <span style="color:${inc.sev==='重大'?'#ef4444':'#f59e0b'};font-weight:700;">${inc.sev}</span>`)
        .addTo(lg);
    });
    return lg;
  }

  function buildHazardLayer() {
    const lg = L.layerGroup();
    const r = (c,f) => ({color:c,fillColor:f||c,fillOpacity:0.10,weight:1.5,dashArray:'6,4'});
    // 茨城
    L.circle([36.400,140.500],{radius:18000,...r('#ef4444')}).addTo(lg);
    L.circle([36.300,140.580],{radius:12000,...r('#ef4444')}).addTo(lg);
    L.circle([36.040,140.320],{radius:20000,...r('#f59e0b')}).addTo(lg);
    L.circle([36.220,139.900],{radius:15000,...r('#f59e0b')}).addTo(lg);
    L.circle([36.700,140.700],{radius:10000,...r('#ef4444')}).addTo(lg);
    // 全国
    L.circle([43.200,141.500],{radius:35000,...r('#f59e0b')}).addTo(lg);
    L.circle([38.300,141.000],{radius:28000,...r('#f59e0b')}).addTo(lg);
    L.circle([35.900,139.900],{radius:45000,...r('#ef4444')}).addTo(lg);
    L.circle([35.200,136.850],{radius:32000,...r('#ef4444')}).addTo(lg);
    L.circle([34.000,135.500],{radius:30000,...r('#f59e0b')}).addTo(lg);
    L.circle([34.350,132.500],{radius:22000,...r('#ef4444')}).addTo(lg);
    L.circle([32.850,130.750],{radius:28000,...r('#ef4444')}).addTo(lg);
    L.circle([31.580,130.640],{radius:15000,...r('#ef4444')}).addTo(lg);
    L.circle([26.400,127.800],{radius:40000,...r('#f59e0b')}).addTo(lg);
    return lg;
  }

  function buildSafetyLayer() {
    const lg = L.layerGroup();
    DATA.SAFETY_STAFF.forEach(s => {
      const icon = s.status === 'safe' ? ICONS.safeOk :
                   s.status === 'support' ? ICONS.safeSup : ICONS.safeNA;
      const statusLabel = s.status === 'safe' ? '安全確認済' :
                          s.status === 'support' ? '要支援' : '未回答';
      L.marker(s.pos, { icon })
        .bindPopup(`<b>${s.name}</b><br>${s.dept}<br>
          ステータス: <b style="color:${s.status==='safe'?'#22c55e':s.status==='support'?'#ef4444':'#888'}">${statusLabel}</b>`)
        .addTo(lg);
    });
    return lg;
  }

  /* ── 気象庁 警報レイヤー（API結果から動的生成）── */
  function buildJmaLayer(activeWarnings) {
    const lg = L.layerGroup();
    activeWarnings.forEach(aw => {
      const icon = aw.level === 'emergency' ? ICONS.jmaWarn : ICONS.jmaAdv;
      const popupBody = aw.warnings.map(w => `・${w.name}`).join('<br>');
      if (aw.coords) {
        L.marker(aw.coords, { icon })
          .bindPopup(`<b>⚠ ${aw.areaName}</b><br>${popupBody}<br>
            <span style="color:#ef4444;font-size:11px;font-weight:700;">気象庁 リアルタイム</span>`)
          .addTo(lg);
      }
    });
    return lg;
  }

  /* ── レイヤー切替 ── */
  function setupToggle(id, layer) {
    const el = document.getElementById(id);
    if (!el) return;
    const color = el.dataset.color || '#3b82f6';
    const chk = el.querySelector('.layer-checkbox');
    el.addEventListener('click', e => {
      if (e.target === chk) return;
      if (_map.hasLayer(layer)) {
        _map.removeLayer(layer);
        chk.style.cssText = `border-color:${color};background:transparent;color:transparent`;
        el.classList.remove('active-layer');
      } else {
        _map.addLayer(layer);
        chk.style.cssText = `border-color:${color};background:${color};color:#fff`;
        chk.textContent = '✓';
        el.classList.add('active-layer');
      }
    });
  }

  /* ── 初期化 ── */
  function init(containerId, activeWarnings = []) {
    if (_initialized) return;
    _initialized = true;

    _map = L.map(containerId, {
      center: CONFIG.MAP.JAPAN_CENTER,
      zoom:   CONFIG.MAP.JAPAN_ZOOM,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution:'© OpenStreetMap © CARTO', subdomains:'abcd', maxZoom:19,
    }).addTo(_map);

    _layers.shelter  = buildShelterLayer();
    _layers.camera   = buildCameraLayer();
    _layers.incident = buildIncidentLayer();
    _layers.hazard   = buildHazardLayer();
    _layers.safety   = buildSafetyLayer();
    _layers.jma      = buildJmaLayer(activeWarnings);

    // デフォルト表示
    [_layers.shelter, _layers.camera, _layers.incident, _layers.hazard, _layers.jma]
      .forEach(l => l.addTo(_map));

    setupToggle('toggle-shelter',  _layers.shelter);
    setupToggle('toggle-camera',   _layers.camera);
    setupToggle('toggle-hazard',   _layers.hazard);
    setupToggle('toggle-incident', _layers.incident);
    setupToggle('toggle-safety',   _layers.safety);
    setupToggle('toggle-jma',      _layers.jma);
  }

  /* ── JMAレイヤーを更新（再fetch後に呼ぶ）── */
  function updateJmaLayer(activeWarnings) {
    if (!_map) return;
    if (_layers.jma) _map.removeLayer(_layers.jma);
    _layers.jma = buildJmaLayer(activeWarnings);
    _layers.jma.addTo(_map);
    // toggleのチェックボックスも更新
    const el = document.getElementById('toggle-jma');
    if (el) {
      const chk = el.querySelector('.layer-checkbox');
      if (chk) { chk.textContent = '✓'; chk.style.background = el.dataset.color; }
      el.classList.add('active-layer');
    }
  }

  /* ── 茨城県ズーム ── */
  function flyToIbaraki() {
    _map?.flyTo(CONFIG.MAP.IBARAKI_CENTER, CONFIG.MAP.IBARAKI_ZOOM, { duration: 1.2 });
  }

  return { init, updateJmaLayer, flyToIbaraki };

})();
