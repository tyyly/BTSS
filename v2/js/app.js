/**
 * BTSS v2 - メインアプリケーション
 */

const APP = (() => {

  let _mapReady = false;
  let _jmaWarnings = [];   // 発令中の警報（気象庁APIから）
  let _jmaForecast = null; // 天気予報
  let _jmaConnected = false;
  let _damageCount = 89;
  let _countdown = 47;

  /* ────────────────────────────────────────────
     1. 気象庁 API 統合
  ──────────────────────────────────────────── */

  async function loadJmaData() {
    const statusEl = document.getElementById('jmaStatus');
    const panelEl  = document.getElementById('jmaPanel');
    if (statusEl) statusEl.textContent = '接続中...';

    try {
      const [warnData, foreData] = await Promise.all([
        JMA.fetchWarnings(CONFIG.JMA.CODES.IBARAKI),
        JMA.fetchForecast(CONFIG.JMA.CODES.IBARAKI),
      ]);

      _jmaWarnings  = JMA.parseActiveWarnings(warnData);
      _jmaForecast  = JMA.parseTodayForecast(foreData);
      _jmaConnected = true;

      if (statusEl) {
        statusEl.textContent = '● 接続中';
        statusEl.style.color = 'var(--green)';
      }

      renderJmaPanel(_jmaWarnings, _jmaForecast, warnData?.reportDatetime);
      applyAlertLevel(JMA.getOverallLevel(_jmaWarnings));
      injectJmaChronoEntries(_jmaWarnings, warnData?.reportDatetime);
      if (_mapReady) MAP.updateJmaLayer(_jmaWarnings);
      // サイドバーの警報件数を更新
      document.dispatchEvent(new CustomEvent('btssJmaLoaded', { detail: _jmaWarnings }));
      // 地図の最終更新時刻
      const now = new Date();
      const pad = n => String(n).padStart(2,'0');
      const ts = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
      const jmaLU = document.getElementById('jmaLastUpdate');
      if (jmaLU) jmaLU.textContent = ts;
      const mapLU = document.getElementById('mapLastUpdate');
      if (mapLU) mapLU.textContent = ts;

    } catch (err) {
      console.warn('気象庁API取得失敗:', err.message);
      if (statusEl) {
        statusEl.textContent = '× 接続失敗（モックデータ使用）';
        statusEl.style.color = 'var(--red)';
      }
      if (panelEl) panelEl.innerHTML = `
        <div class="jma-error">
          <div style="color:var(--amber);font-weight:700;margin-bottom:6px;">⚠ 気象庁API 取得失敗</div>
          <div style="font-size:12px;color:var(--text-secondary);line-height:1.7;">
            ローカルファイル (file://) から開いている場合、<br>
            ブラウザのCORS制限により接続できません。<br>
            <b>start.bat</b> でローカルサーバーを起動してください。
          </div>
        </div>`;
    }
  }

  function renderJmaPanel(warnings, forecast, reportTime) {
    const el = document.getElementById('jmaPanel');
    if (!el) return;

    const dt = reportTime
      ? new Date(reportTime).toLocaleString('ja-JP', { month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit' })
      : '—';

    let warningHtml = '';
    if (warnings.length === 0) {
      warningHtml = `<div class="jma-row-ok">現在、茨城県に有効な警報・注意報はありません</div>`;
    } else {
      warnings.slice(0, 8).forEach(aw => {
        const isHeavy = aw.level === 'emergency';
        const names = aw.warnings.map(w => w.name).join(' / ');
        warningHtml += `
          <div class="jma-warning-row ${isHeavy ? 'heavy' : 'light'}">
            <span class="jma-area">${aw.areaName}</span>
            <span class="jma-names">${names}</span>
          </div>`;
      });
      if (warnings.length > 8) {
        warningHtml += `<div class="jma-more">他 ${warnings.length - 8} 地域</div>`;
      }
    }

    let weatherHtml = '';
    if (forecast) {
      const today = forecast.weathers[0] || '';
      const todayShort = today.replace(/　/g,'').slice(0, 20);
      weatherHtml = `
        <div class="jma-forecast-row">
          <span style="color:var(--text-muted);font-size:11px;">本日 天気概況 — ${forecast.area}</span>
          <span style="color:var(--text-secondary);font-size:12px;">${todayShort}</span>
        </div>`;
    }

    el.innerHTML = `
      <div class="jma-header-row">
        <span class="jma-source-badge">気象庁 リアルタイム</span>
        <span style="font-size:11px;color:var(--text-muted);font-family:var(--mono)">更新: ${dt}</span>
      </div>
      ${warningHtml}
      ${weatherHtml}`;
  }

  /* ── 警報に応じてアラートバッジを更新 ── */
  function applyAlertLevel(level) {
    const badge = document.getElementById('alertBadge');
    const text  = document.getElementById('alertText');
    if (!badge || !text) return;
    badge.className = `alert-badge level-${level}`;
    if (level === 'emergency') {
      text.textContent = '警戒レベル 4 — 警報発令中（茨城県）';
    } else if (level === 'warning') {
      text.textContent = '警戒レベル 3 — 注意報発令中（茨城県）';
    } else {
      text.textContent = '警戒レベル 1 — 平常時';
    }
  }

  /* ── 警報をクロノロジに追加 ── */
  function injectJmaChronoEntries(warnings, reportTime) {
    if (warnings.length === 0) return;
    const list = document.getElementById('chronoList');
    if (!list) return;

    const dt = reportTime ? new Date(reportTime) : new Date();
    const t = `${String(dt.getHours()).padStart(2,'0')}:${String(dt.getMinutes()).padStart(2,'0')}`;

    const heavy   = warnings.filter(w => w.level === 'emergency');
    const lighter = warnings.filter(w => w.level === 'warning');

    const entries = [];
    if (heavy.length > 0) {
      const areas = heavy.slice(0,3).map(w => w.areaName).join('・');
      const names = [...new Set(heavy.flatMap(w => w.warnings.map(x => x.name)))].slice(0,3).join('、');
      entries.push({ color:'red', tag:'red', label:'気象庁警報', text:`【実データ】${areas} で ${names} が発令中。` });
    }
    if (lighter.length > 0) {
      const areas = lighter.slice(0,3).map(w => w.areaName).join('・');
      const names = [...new Set(lighter.flatMap(w => w.warnings.map(x => x.name)))].slice(0,3).join('、');
      entries.push({ color:'amber', tag:'amber', label:'気象庁注意報', text:`【実データ】${areas} で ${names} が発令中。` });
    }

    entries.forEach(e => {
      const li = document.createElement('li');
      li.className = 'chrono-item';
      li.innerHTML = `
        <span class="chrono-time">${t}</span>
        <div class="chrono-dot ${e.color}"></div>
        <div class="chrono-content">
          <span class="chrono-tag ${e.tag}">${e.label}</span>
          <div class="chrono-text">${e.text}</div>
        </div>`;
      list.insertBefore(li, list.firstChild);
    });
  }

  /* ────────────────────────────────────────────
     2. UI初期化
  ──────────────────────────────────────────── */

  function initTabs() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', function() {
        const tab = this.dataset.tab;
        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
        this.classList.add('active');
        document.getElementById(`tab-${tab}`)?.classList.add('active');
        if (tab === 'map' && !_mapReady) {
          setTimeout(() => {
            MAP.init('leafletMap', _jmaWarnings);
            _mapReady = true;
          }, 100);
        }
      });
    });
  }

  function initClock() {
    function tick() {
      const now = new Date();
      const pad = n => String(n).padStart(2,'0');
      const el = document.getElementById('systemTime');
      if (el) el.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
      const dateEl = document.getElementById('footerDate');
      if (dateEl) dateEl.textContent =
        `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
    }
    tick();
    setInterval(tick, 1000);
  }

  function initHourChart() {
    const data = [1,0,2,1,3,2,4,5,8,12,15,9,7,11,14,18,16,10,8,6,4,3,2,1];
    const max = Math.max(...data);
    const chart = document.getElementById('hourChart');
    const labels = document.getElementById('hourLabels');
    if (!chart) return;
    data.forEach((v, i) => {
      const pct = max > 0 ? (v / max) * 100 : 0;
      const bar = document.createElement('div');
      bar.className = `hour-bar ${pct > 60 ? 'bar-high' : pct > 30 ? 'bar-mid' : 'bar-low'}`;
      bar.style.height = Math.max(pct, 4) + '%';
      bar.title = `${i}時: ${v}件`;
      chart.appendChild(bar);
    });
    if (labels) {
      [0,4,8,12,16,20].forEach(i => {
        const s = document.createElement('div');
        s.className = 'hour-label'; s.style.flex = '4';
        s.textContent = `${i}時`;
        labels.appendChild(s);
      });
    }
  }

  function initChrono() {
    const list = document.getElementById('chronoList');
    if (!list) return;
    DATA.CHRONO_INITIAL.slice().reverse().forEach(e => {
      const li = document.createElement('li');
      li.className = 'chrono-item';
      li.innerHTML = `
        <span class="chrono-time">${e.time}</span>
        <div class="chrono-dot ${e.color}"></div>
        <div class="chrono-content">
          <span class="chrono-tag ${e.color}">${e.tag}</span>
          <div class="chrono-text">${e.text}</div>
        </div>`;
      list.appendChild(li);
    });
  }

  function initDamageReports() {
    const feed = document.getElementById('damageFeed');
    if (!feed) return;
    const sevMap = { critical:'重大', moderate:'中程度', minor:'軽微' };
    DATA.DAMAGE_REPORTS.forEach(r => {
      const item = document.createElement('div');
      item.className = 'report-item';
      const bgCol = r.sev === 'critical' ? 'rgba(239,68,68,0.15)'
                  : r.sev === 'moderate' ? 'rgba(245,158,11,0.15)'
                  : 'rgba(34,197,94,0.15)';
      item.innerHTML = `
        <div class="report-type-icon" style="background:${bgCol};">${r.icon}</div>
        <div class="report-body">
          <div class="report-location">${r.loc}</div>
          <div class="report-type-text">${r.type} — ${r.desc}</div>
          <div class="report-meta">
            <span class="report-time">${r.time}</span>
            <span class="severity-badge ${r.sev}">${sevMap[r.sev]}</span>
          </div>
        </div>`;
      feed.appendChild(item);
    });
  }

  function initStaffTable() {
    const tbody = document.getElementById('staffTableBody');
    if (!tbody) return;
    const statusLabel = { safe:'安全確認済', support:'要支援', unanswered:'未回答' };
    const statusClass = { safe:'safe', support:'support', unanswered:'unanswered' };
    DATA.SAFETY_STAFF.forEach(s => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${s.name}</td><td>${s.dept}</td>
        <td><span class="status-badge ${statusClass[s.status]}">
          ${s.status==='safe'?'●':s.status==='support'?'▲':'—'} ${statusLabel[s.status]}
        </span></td>
        <td style="font-family:var(--mono);font-size:12px;color:${s.status==='unanswered'?'var(--text-muted)':'inherit'}">${s.time}</td>
        <td style="font-size:12px;color:${s.status==='unanswered'?'var(--text-muted)':s.status==='support'?'var(--red)':'var(--text-secondary)'}">${s.loc}</td>`;
      tbody.appendChild(tr);
    });
  }

  function initShelterCards() {
    const grid = document.getElementById('shelterGrid');
    if (!grid) return;
    const statusLabel = { open:'開設中', prep:'準備中', closed:'閉鎖' };
    DATA.SHELTERS_TAB.forEach(s => {
      const pct = s.max > 0 ? Math.min((s.cur / s.max) * 100, 100) : 0;
      const fillClass = pct >= 100 ? 'over' : pct >= 70 ? 'high' : pct >= 40 ? 'mid' : 'low';
      const dots = (n, filled) =>
        Array.from({length:5}, (_,i) =>
          `<div class="supply-dot ${i < filled ? 'filled' : 'empty'}"></div>`
        ).join('');
      const extra = s.cur > s.max ? ' ⚠ 超過' : '';
      const cardBorder = s.cur > s.max ? 'border-color:rgba(239,68,68,0.35)' : '';
      const div = document.createElement('div');
      div.className = 'shelter-card';
      div.style.cssText = cardBorder;
      div.innerHTML = `
        <div class="shelter-header">
          <div class="shelter-name">${s.name}</div>
          <span class="shelter-status ${s.status}">${statusLabel[s.status]}</span>
        </div>
        <div class="capacity-section">
          <div class="capacity-header">
            <span class="capacity-current" style="${s.cur>s.max?'color:var(--red)':''}">${s.cur}名${extra}</span>
            <span class="capacity-max">/ ${s.max}名</span>
          </div>
          <div class="capacity-bar"><div class="capacity-fill ${fillClass}" style="width:${pct}%"></div></div>
        </div>
        <div class="supply-row"><span class="supply-name">食料</span><div class="supply-dots">${dots(5,s.supplies[0])}</div></div>
        <div class="supply-row"><span class="supply-name">水</span><div class="supply-dots">${dots(5,s.supplies[1])}</div></div>
        <div class="supply-row"><span class="supply-name">毛布</span><div class="supply-dots">${dots(5,s.supplies[2])}</div></div>
        <button class="btn-detail">詳細 / 管理画面 →</button>`;
      grid.appendChild(div);
    });
  }

  /* ── 定期更新 ── */
  function startTimers() {
    // KPIカウンター
    setInterval(() => {
      _damageCount += Math.random() > 0.6 ? 1 : 0;
      const el = document.getElementById('kpiDamage');
      if (el) el.textContent = _damageCount;
    }, 8000);
    // カウントダウン
    setInterval(() => {
      _countdown = Math.max(0, _countdown - 1);
      if (_countdown === 0) _countdown = 60;
      const s = String(_countdown % 60).padStart(2,'0');
      const m = String(Math.floor(_countdown / 60)).padStart(2,'0');
      const el = document.getElementById('countdown');
      if (el) el.textContent = `${m}:${s}`;
    }, 1000);
    // JMA定期再取得
    setInterval(loadJmaData, CONFIG.REFRESH_MS);
  }

  /* ── 送信ボタン ── */
  function initSendButton() {
    const btn = document.getElementById('btnSend');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const orig = btn.innerHTML;
      btn.innerHTML = '✓ 送信完了 — 150名へ配信しました';
      btn.style.background = 'var(--green)';
      setTimeout(() => { btn.innerHTML = orig; btn.style.background = ''; }, 3000);
    });
  }

  /* ── 星評価 ── */
  function initStarRating() {
    let current = 3;
    document.querySelectorAll('.star').forEach(s => {
      s.addEventListener('click', function() {
        current = parseInt(this.dataset.val);
        document.querySelectorAll('.star').forEach(x =>
          x.classList.toggle('active', parseInt(x.dataset.val) <= current));
      });
    });
  }

  /* ── ステータス表示 ── */
  function showConnectionStatus(connected) {
    const el = document.getElementById('jmaConnectionStatus');
    if (!el) return;
    el.textContent = connected ? '気象庁 接続中' : '気象庁 未接続（モック）';
    el.style.color = connected ? 'var(--green)' : 'var(--amber)';
  }

  /* ────────────────────────────────────────────
     3. エントリポイント
  ──────────────────────────────────────────── */

  async function init() {
    initClock();
    initTabs();
    initHourChart();
    initChrono();
    initDamageReports();
    initStaffTable();
    initShelterCards();
    initSendButton();
    initStarRating();
    startTimers();
    // 気象庁データを非同期で取得
    await loadJmaData();
    showConnectionStatus(_jmaConnected);
  }

  return { init };

})();

// ── 起動
document.addEventListener('DOMContentLoaded', APP.init);
