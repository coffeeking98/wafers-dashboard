// 장비 모듈 레코드 + 위험도 추이 차트 공용 함수.
// 실데이터(fleet.mode === "live")는 서버 값만 쓰고, 데모 모드(WAFERS_DATA_SOURCE=demo)일 때만 예시 값을 채운다.
const demoPressureLimits = Object.freeze({ normal: 0.6, watch: 1.2, priority: 2 });

function buildDemoModules(fleet) {
  const live = fleet.mode === "live";
  return Array.from({ length: fleet.toolCount * fleet.modulesPerTool }, (_, index) => {
    const toolNumber = Math.floor(index / fleet.modulesPerTool) + 1;
    const moduleNumber = (index % fleet.modulesPerTool) + 1;
    const tool = String(toolNumber).padStart(2, "0");
    const module = "M" + String(moduleNumber).padStart(2, "0");
    const seed = fleet.modulesPerTool * toolNumber + moduleNumber - 1;
    const id = tool + module;
    const record = live
      ? { id, tool, module, status: "normal", fault: null, score: 0, pressure: null, alarm: null, ...fleet.cases[id] }
      : {
        id, tool, module, status: "normal",
        score: 0.06 + (seed * 7 % 13) / 100,
        pressure: Number((Math.sin(seed * 2.39) * 0.26).toFixed(2)),
        ...fleet.cases[id],
      };
    record.series = live || record.pressure === null ? [] : demoPressureSeries(record, seed);
    return record;
  });
}

function demoPressureSeries(record, seed) {
  const pressureFault = record.fault === "high-pressure" || record.fault === "low-pressure";
  return Array.from({ length: 97 }, (_, index) => {
    if (index === 96) return record.pressure;
    const fraction = index / 96;
    const noise = Math.sin(index * 1.67 + seed * 0.83) * 0.19
      + Math.sin(index * 2.59 + seed) * 0.12
      + Math.cos(index * 0.40) * 0.05;
    const drift = fraction ** (pressureFault ? 2.45 : 3);
    return noise * (1 - drift) + record.pressure * drift;
  });
}

// 위험도 추이 SVG 마크업 (P1 실선, P2 점선, 임계선, 경보 발령 세로선)
// trend: /api/tools/{id}/predictions 응답, box: {width,height,left,right,top,bottom}, nowLabel: "지금"
function riskTrendMarkup(trend, box, nowLabel = "now") {
  const { left, right, top, bottom, height } = box;
  const end = Date.parse(trend.as_of);
  const span = trend.hours * 3600 * 1000;
  const values = trend.points.flatMap((p) => [p.p1, p.p2]).filter((v) => v != null);
  const max = Math.min(1, Math.max(0.4, trend.thr_p2 * 1.4, ...values.map((v) => v * 1.1)));
  const y = (v) => top + (max - v) / max * (bottom - top);
  const x = (ts) => left + (right - left) * Math.max(0, Math.min(1, 1 - (end - ts) / span));
  const pct = (v) => `${Math.round(v * 100)}%`;
  const step = max > 0.6 ? 0.25 : 0.1;
  const grid = [];
  for (let v = 0; v <= max + 1e-9; v += step) {
    grid.push(`<line class="grid-line ehp-grid-line" x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}"/>
      <text x="${left - 5}" y="${y(v) + 3.5}" text-anchor="end">${pct(v)}</text>`);
  }
  const limits = `<line class="watch-line ehp-limit ehp-limit-watch" x1="${left}" x2="${right}" y1="${y(trend.thr_p2)}" y2="${y(trend.thr_p2)}"/>
    <line class="priority-line ehp-limit ehp-limit-priority" x1="${left}" x2="${right}" y1="${y(trend.thr_p1)}" y2="${y(trend.thr_p1)}"/>`;
  const alarms = trend.alarms.map((a) => {
    const ax = x(Date.parse(a.fired_ts));
    return `<line x1="${ax}" x2="${ax}" y1="${top}" y2="${bottom}" stroke="#EF4444" stroke-width="1" stroke-dasharray="2 3"><title>${a.alarm_tier}</title></line>`;
  }).join("");
  const labels = [1, 0.75, 0.5, 0.25, 0].map((f, i) => {
    const anchor = i === 0 ? "start" : i === 4 ? "end" : "middle";
    const text = f === 0 ? nowLabel : `−${Math.round(trend.hours * f)}h`;
    return `<text x="${x(end - span * f)}" y="${height - 7}" text-anchor="${anchor}">${text}</text>`;
  }).join("");
  const gap = trend.step_minutes * 60 * 1000 * 1.5;
  const series = (key) => {
    const segments = [];
    let current = [];
    let prev = null;
    for (const p of trend.points) {
      const ts = Date.parse(p.ts);
      if (p[key] == null || (prev !== null && ts - prev > gap)) {
        if (current.length) segments.push(current);
        current = [];
      }
      if (p[key] != null) current.push(`${x(ts).toFixed(1)},${y(p[key]).toFixed(1)}`);
      prev = ts;
    }
    if (current.length) segments.push(current);
    return segments.map((s) => s.join(" "));
  };
  const p2 = series("p2").map((pts) => `<polyline fill="none" points="${pts}" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3" opacity=".55"/>`).join("");
  const p1 = series("p1").map((pts) => `<polyline class="trend-line ehp-trace" fill="none" points="${pts}"/>`).join("");
  const last = trend.points.at(-1);
  const dot = last?.p1 == null ? "" : `<circle class="trend-end" cx="${x(Date.parse(last.ts))}" cy="${y(last.p1)}" r="3.5" fill="var(--status, currentColor)"/>`;
  const band = `<rect class="normal-band ehp-range" x="${left}" y="${y(trend.thr_p1)}" width="${right - left}" height="${y(0) - y(trend.thr_p1)}"/>`;
  return `${band}${grid.join("")}${limits}${alarms}${labels}${p2}${p1}${dot}`;
}

// 경보 원인 부위 → 절면도 부품 (ion-mill.html parts key)
const SUBSYSTEM_PART = {
  "진공·가스 계통 변동이상": "gauge",
  "연속 고부하·소모품/PM 경과": "source",
  "냉각압력 PM기준 드리프트": "sensor",
  "냉각유량 변동·제어이상": "flow",
  "회전 기구부 변동이상": "holder", // 회전·틸트는 받침대 부품으로 표시
  "최근 고장 재발이력": "sensor",
};
