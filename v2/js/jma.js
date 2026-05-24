/**
 * BTSS v2 - 気象庁 API クライアント
 *
 * ⚠️  file:// プロトコルから直接開くと CORS エラーになります。
 *    start.bat でローカルサーバーを起動してアクセスしてください。
 */

const JMA = (() => {

  /* ── 警報データ取得 ── */
  async function fetchWarnings(prefCode) {
    const url = `${CONFIG.JMA.WARNING}${prefCode}.json`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  /* ── 天気予報取得 ── */
  async function fetchForecast(prefCode) {
    const url = `${CONFIG.JMA.FORECAST}${prefCode}.json`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  /* ── 警報JSONを解析して発令中のものを返す ── */
  function parseActiveWarnings(data) {
    if (!data?.areaTypes) return [];
    const active = [];
    for (const at of data.areaTypes) {
      if (!at.areas) continue;
      for (const area of at.areas) {
        const issued = (area.warnings || []).filter(
          w => w.status && w.status !== '解除' && w.status !== ''
        );
        if (issued.length === 0) continue;
        const isHeavy = issued.some(w =>
          CONFIG.WARNING_CODES.HEAVY.includes(w.code)
        );
        active.push({
          areaName: area.name,
          areaCode: area.code,
          warnings:  issued,
          level:     isHeavy ? 'emergency' : 'warning',
          coords:    CONFIG.IBARAKI_AREA_COORDS[area.name] || null,
        });
      }
    }
    return active;
  }

  /* ── 発令中の最高レベルを返す ── */
  function getOverallLevel(activeWarnings) {
    if (activeWarnings.length === 0) return 'normal';
    return activeWarnings.some(a => a.level === 'emergency') ? 'emergency' : 'warning';
  }

  /* ── 天気予報から今日の概要を返す ── */
  function parseTodayForecast(data) {
    try {
      const t = data[0];
      const ts = t.timeSeries?.[0];
      const area = ts?.areas?.[0];
      return {
        office:     t.publishingOffice,
        reportTime: t.reportDatetime,
        weathers:   area?.weathers   || [],
        times:      ts?.timeDefines  || [],
        area:       area?.area?.name || '',
      };
    } catch (_) { return null; }
  }

  /* ── 外部公開 ── */
  return { fetchWarnings, fetchForecast, parseActiveWarnings, getOverallLevel, parseTodayForecast };

})();
