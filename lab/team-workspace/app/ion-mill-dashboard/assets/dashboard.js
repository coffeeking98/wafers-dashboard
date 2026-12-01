async function startDashboard() {
  const response = await fetch("/api/operations-layout", { cache: "no-store" });
  if (response.status === 401) {
    window.location.replace("/login");
    return;
  }
  if (!response.ok) throw new Error("Demo fleet request failed");
  const demo = await response.json();
  function renderCounts() {
    const counts = { ...demo, alerts: demo.counts.priority + demo.counts.watch };
    document.querySelectorAll("[data-lab-count]").forEach((element) => {
      element.textContent = counts[element.dataset.labCount];
    });
  }
  renderCounts();
  document.addEventListener("fleetupdate", renderCounts);
  function renderAlarmKpi() {
    document.querySelector("#lab-delivery-rate").textContent = String(demo.activeAlarms ?? 0);
    const latency = document.querySelector("#lab-latency");
    if (latency) latency.textContent = wafersLabCopy[wafersLab.language()].labLatency(demo.alarmsLast24h ?? 0);
  }
  renderAlarmKpi();
  document.addEventListener("fleetupdate", renderAlarmKpi);

(() => {
  const root = document.querySelector("#equipment-heatmap");
  const find = (selector) => root.querySelector(selector);
  const statuses = { normal: "정상", watch: "관찰 강화", priority: "우선 점검", hold: "판단 보류" };
  const faultKeys = {
    "low-pressure": "labFaultLow",
    "high-pressure": "labFaultHigh",
    "helium-leak": "labFaultLeak",
    "cooling-loss": "labFaultCooling",
  };
  const { normal: normalLimit, watch: watchLimit, priority: priorityLimit } = demoPressureLimits;
  const chart = find("#ehp-trend");
  const detail = find(".ehp-detail");
  const floorScroll = find(".ehp-floor-scroll");
  const equipmentList = find("#ops-equipment-list");
  const equipmentModes = root.querySelectorAll("[data-equipment-mode]");
  const filterBar = find("#lab-module-filters");
  const search = find("#lab-module-search");
  const results = find("#lab-module-result");
  const triageList = document.querySelector("#lab-triage-list");
  const triageSummary = document.querySelector("#lab-triage-summary");
  const records = [];
  const filterButtons = new Map();
  const alertEntries = [];
  const reviewed = new Set();
  try {
    const saved = JSON.parse(wafersLab.read("reviewed") ?? "[]");
    if (Array.isArray(saved)) saved.forEach((id) => reviewed.add(id));
  } catch {}
  let activeFilter = "all";
  let selected = null;

  equipmentModes.forEach(button => button.addEventListener("click", () => {
    const showList = button.dataset.equipmentMode === "list";
    equipmentList.hidden = !showList;
    floorScroll.hidden = showList;
    equipmentModes.forEach(mode => mode.setAttribute("aria-pressed", String(mode === button)));
    refreshFilter();
  }));

  function format(value, decimals = 2) {
    return value.toFixed(decimals).replace("-", "−");
  }

  function makeModule(record) {
    const button = document.createElement("button");
    const score = record.status === "hold" ? "보류" : record.score.toFixed(2);
    button.type = "button";
    button.className = "ehp-module";
    button.dataset.module = record.id;
    button.dataset.status = record.status;
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-label", `${record.id}, ${statuses[record.status]}${record.status === "hold" ? "" : `, 위험 점수 ${score}`}`);
    const name = document.createElement("span");
    name.textContent = record.module;
    const value = document.createElement("small");
    value.textContent = score;
    button.append(name, value);
    record.button = button;
    button.addEventListener("click", () => select(record));
    return button;
  }

  function renderFloor() {
    let initial;
    const requested = new URLSearchParams(location.search).get("module") ?? "03M01";
    const modulesByTool = buildDemoModules(demo);
    for (let number = 1; number <= demo.toolCount; number++) {
      const toolId = String(number).padStart(2, "0");
      const modules = modulesByTool.slice((number - 1) * demo.modulesPerTool, number * demo.modulesPerTool);
      const tool = document.createElement("div");
      tool.className = "ehp-tool";
      const highlighted = modules.find((record) => record.fault);
      if (highlighted) tool.dataset.status = highlighted.status;

      const label = document.createElement("h3");
      label.className = "ehp-tool-name";
      label.textContent = `TOOL ${toolId}`;
      const core = document.createElement("div");
      core.className = "ehp-tool-core";
      core.setAttribute("aria-hidden", "true");
      const group = document.createElement("div");
      group.className = "ehp-modules";
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", `TOOL ${toolId}`);
      for (const record of modules) {
        records.push(record);
        group.append(makeModule(record));
        if (record.id === requested) initial = record;
      }
      tool.append(label, core, group);
      find(number <= Math.ceil(demo.toolCount / 2) ? "#ehp-row-top" : "#ehp-row-bottom").append(tool);
    }
    select(initial ?? records[0]);
  }

  
  let detailMessages = { ...wafersLabCopy.ko };

  const detailStatusKeys = {
    normal: "moduleStatusNormal",
    watch: "moduleStatusWatch",
    priority: "moduleStatusPriority",
    hold: "moduleStatusHold",
  };

  document.addEventListener("dashboardlanguagechange", (event) => {
    detailMessages = event.detail;
    detail.lang = document.documentElement.lang;
    refreshLabels();
    refreshFilter();
    if (selected) select(selected);
  });

  function statusLabel(record) {
    return detailMessages[detailStatusKeys[record.status]] ?? statuses[record.status];
  }

  function refreshLabels() {
    filterBar.setAttribute("aria-label", detailMessages.labFilterGroup);
    search.placeholder = detailMessages.labSearch;
    search.setAttribute("aria-label", detailMessages.labSearch);
    for (const [status, button] of filterButtons) {
      button.firstElementChild.textContent = status === "all"
        ? detailMessages.labAll
        : detailMessages[detailStatusKeys[status]] ?? statuses[status];
    }
    for (const record of records) {
      const held = record.status === "hold";
      const score = held ? detailMessages.labHoldScore : record.score.toFixed(2);
      record.button.querySelector("small").textContent = score;
      const scoreLabel = held ? "" : `, ${detailMessages.labRiskScore} ${score}`;
      record.button.setAttribute("aria-label", `${record.id}, ${statusLabel(record)}${scoreLabel}`);
    }
    for (const { record, status, fault, open, mark, checked } of alertEntries) {
      status.textContent = statusLabel(record);
      fault.textContent = detailMessages[faultKeys[record.fault]];
      open.textContent = detailMessages.labTriageShow;
      open.setAttribute("aria-label", record.id + " · " + detailMessages.labTriageShow);
      checked.textContent = detailMessages.labTriageViewed;
      mark.setAttribute("aria-label", record.id + " · " + detailMessages.labTriageViewed);
    }
    refreshReviewedCount();
  }

  function refreshFilter() {
    const query = search.value.trim().toUpperCase().replace(/[\s-]/g, "");
    const matches = records.filter((record) => {
      const idMatches = record.id.includes(query) || ("TOOL" + record.tool).includes(query);
      const statusMatches = activeFilter === "all" || record.status === activeFilter;
      const matched = idMatches && statusMatches;
      record.button.disabled = !matched;
      return matched;
    });
    for (const [status, button] of filterButtons) {
      button.setAttribute("aria-pressed", String(status === activeFilter));
    }
    results.textContent = matches.length
      ? detailMessages.labMatchCount(matches.length, records.length)
      : detailMessages.labNoModules;
    if (selected?.button.disabled && matches.length) {
      select(matches[0]);
      if (!floorScroll.hidden) revealOnFloor(matches[0]);
    }
    if (!equipmentList.hidden) {
      equipmentList.replaceChildren();
      for (const record of matches) {
        const row = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "lab-action";
        button.dataset.module = record.id;
        button.setAttribute("aria-pressed", String(record === selected));
        const module = document.createElement("strong");
        module.textContent = record.id;
        const status = document.createElement("span");
        status.textContent = statusLabel(record);
        button.append(module, status);
        button.addEventListener("click", () => select(record));
        row.append(button);
        equipmentList.append(row);
      }
    }
  }

  function revealOnFloor(record) {
    const viewport = floorScroll.getBoundingClientRect();
    const module = record.button.getBoundingClientRect();
    if (module.left < viewport.left) {
      floorScroll.scrollLeft += module.left - viewport.left - 8;
    } else if (module.right > viewport.right) {
      floorScroll.scrollLeft += module.right - viewport.right + 8;
    }
  }

  function buildFilters() {
    for (const status of ["all", "priority", "watch", "normal", "hold"]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "lab-filter";
      const count = document.createElement("strong");
      count.textContent = status === "all" ? demo.total : demo.counts[status];
      button.append(document.createElement("span"), count);
      button.addEventListener("click", () => {
        activeFilter = status;
        refreshFilter();
      });
      filterButtons.set(status, button);
      filterBar.append(button);
    }
    search.addEventListener("input", refreshFilter);
  }

  function refreshReviewedCount() {
    const checked = alertEntries.filter(({ record }) => reviewed.has(record.id)).length;
    triageSummary.textContent = detailMessages.labReviewedCount(checked, alertEntries.length);
  }

  function buildTriage() {
    const flagged = records.filter((record) => record.fault);
    flagged.sort((a, b) => Number(b.status === "priority") - Number(a.status === "priority") || b.score - a.score);
    for (const record of flagged) {
      const entry = document.createElement("li");
      entry.className = "lab-triage-entry";
      entry.dataset.status = record.status;
      entry.dataset.reviewed = String(reviewed.has(record.id));
      const heading = document.createElement("header");
      const id = document.createElement("strong");
      id.textContent = record.id;
      const status = document.createElement("span");
      heading.append(id, status);
      const fault = document.createElement("p");
      const actions = document.createElement("footer");
      const open = document.createElement("button");
      open.type = "button";
      open.className = "lab-action";
      open.addEventListener("click", () => {
        location.assign(`/equipment?module=${encodeURIComponent(record.id)}`);
      });
      const label = document.createElement("label");
      const mark = document.createElement("input");
      mark.type = "checkbox";
      mark.checked = reviewed.has(record.id);
      mark.addEventListener("change", () => {
        if (mark.checked) reviewed.add(record.id);
        else reviewed.delete(record.id);
        entry.dataset.reviewed = String(mark.checked);
        wafersLab.write("reviewed", JSON.stringify(Array.from(reviewed)));
        refreshReviewedCount();
      });
      const checked = document.createElement("span");
      label.append(mark, checked);
      actions.append(open, label);
      entry.append(heading, fault, actions);
      triageList.append(entry);
      alertEntries.push({ record, status, fault, open, mark, checked });
    }
  }

  function select(record) {
    selected?.button.setAttribute("aria-pressed", "false");
    selected = record;
    equipmentList.querySelectorAll("button").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.module === record.id));
    });
    const workLink = find("[data-equipment-work]");
    workLink.hidden = !record.fault;
    workLink.href = `/maintenance-work?module=${encodeURIComponent(record.id)}`;
    record.button.setAttribute("aria-pressed", "true");
    detail.dataset.status = record.status;
    find("#ehp-detail-title").textContent =
      `${record.id} · ${detailMessages.moduleDetailPressure ?? "냉각 손실 위험도"}`;

    const badge = find("#ehp-detail-status");
    badge.textContent =
      detailMessages[detailStatusKeys[record.status]] ?? statuses[record.status];
    badge.dataset.status = record.status;
    // 실데이터: 큰 숫자 = P1(6h) 확률, 보조 = P2(24h) 확률
    const pct = (value) => value == null ? "—" : (value * 100).toFixed(1) + "%";
    find("#ehp-pressure").textContent = pct(record.p1_prob ?? null);
    const unit = find("#ehp-pressure-unit");
    unit.hidden = record.p2_prob == null;
    unit.textContent = `· 24시간 안 ${pct(record.p2_prob)}`;
    find("#ehp-chart-area").hidden = false;
    loadTrend(record);
    loadAlarmCard(record);
    maintenanceLog?.setTool(record.id, record.alarm?.alarm_id ?? null);
    const descriptions = {
      hold: "30분 넘게 가동을 멈춰서 판단을 잠시 쉬고 있어요.",
      normal: "위험이 낮아요. 정상 가동 중이에요.",
      "low-pressure": "냉각 압력이 하한 점검 임계값 아래로 내려갔습니다.",
      "high-pressure": "냉각 압력이 상한 관찰 임계값을 넘었습니다.",
      "helium-leak": "냉각 압력은 정상 범위입니다. 별도 헬륨 누설 신호에 따른 관찰 예시입니다.",
      "cooling-loss": "냉각 고장 위험이 높아 경보가 켜져 있어요. 아래 '점검할 것'을 확인하세요.",
    };
    const noteKey = record.fault ?? record.status;
    find("#ehp-detail-note").textContent =
      detailMessages.moduleDetailNotes?.[noteKey] ?? descriptions[noteKey];
    renderTrend();
  }

  // 위험도 추이: 대시보드 서버 → core API /api/tools/{id}/predictions (최근 24h, 10분 간격)
  const trendCache = new Map();

  // 정비 기록 패널 (maintenance-log.js): 장비 배치도·상세 아래
  const maintenanceLog = window.wafersMaintenanceLog?.mount(root);
  let replay = null; // replay.js 핸들: minutes() = null(장비별 마지막 시점) 또는 재생 경과(분)

  // ── 알람 카드: 활성 경보의 원인 부위·권장 조치 (core /api/alarms/{id}) ──
  const alarmCache = new Map();
  const alarmCard = document.createElement("div");
  alarmCard.className = "ehp-alarm-card";
  alarmCard.hidden = true;
  alarmCard.style.cssText = "margin-top:12px;padding:12px 14px;border:1px solid var(--status);border-radius:10px;display:grid;gap:10px";
  find("#ehp-detail-note").after(alarmCard);

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const tierLabel = {
    P1_new: "6시간 안에 냉각 고장 가능성",
    P1_escalation: "6시간 안에 냉각 고장 가능성 (위험 높아짐)",
    P2_new: "24시간 안에 냉각 고장 가능성",
  };

  async function loadAlarmCard(record) {
    const alarmId = record.alarm?.alarm_id;
    if (!alarmId) {
      alarmCard.hidden = true;
      return;
    }
    if (!alarmCache.has(alarmId)) {
      alarmCache.set(alarmId, fetch(`/api/alarms/${alarmId}`, { cache: "no-store" })
        .then((response) => response.ok ? response.json() : null)
        .catch(() => null));
    }
    const data = await alarmCache.get(alarmId);
    if (selected !== record || !data) return;
    renderAlarmCard(data);
  }

  function renderAlarmCard({ alarm, subsystems, causes, parent }) {
    const pct = (v, d = 1) => v == null ? "—" : `${(v * 100).toFixed(d)}%`;
    const top = subsystems.filter((s) => s.risk_share_pct >= 1).slice(0, 3);
    const risks = causes.filter((c) => c.direction === "risk").slice(0, 5);
    const protective = causes.filter((c) => c.direction === "protective").slice(0, 2);
    const fired = alarm.fired_ts.slice(11, 16);
    const value = (v) => v == null ? "—" : Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2);
    alarmCard.innerHTML = `
      <header style="display:flex;justify-content:space-between;gap:8px;align-items:baseline;flex-wrap:wrap">
        <strong>🔔 ${escapeHtml(alarm.tool_id)} · ${escapeHtml(tierLabel[alarm.alarm_tier] ?? alarm.alarm_tier)}</strong>
        <span style="font-variant-numeric:tabular-nums">${pct(alarm.alarm_prob)} <small style="opacity:.7">/ 기준 ${pct(alarm.threshold_used)}</small></span>
      </header>
      <p style="margin:0;font-size:.85em;opacity:.8">경보 시각 ${escapeHtml(fired)} · 12시간 동안 유지
        · 판단 근거: 과거 고장 기록 ${Math.round(alarm.history_abs_share_pct ?? 0)}% / 센서 ${Math.round(alarm.sensor_abs_share_pct ?? 0)}%</p>
      <section>
        <h3 style="margin:0 0 6px;font-size:.9em">의심되는 부위</h3>
        <ul style="list-style:none;margin:0;padding:0;display:grid;gap:6px">
          ${top.map((s) => `<li>
            <div style="display:flex;justify-content:space-between;font-size:.9em"><span>${escapeHtml(s.subsystem)}</span><span>${s.risk_share_pct.toFixed(1)}%</span></div>
            <div style="height:6px;border-radius:3px;background:rgb(var(--c-on-surface-muted) / .25)"><div style="height:100%;width:${Math.min(100, s.risk_share_pct)}%;border-radius:3px;background:var(--status)"></div></div>
          </li>`).join("")}
        </ul>
      </section>
      <section>
        <h3 style="margin:0 0 6px;font-size:.9em">점검할 것</h3>
        <ol style="margin:0;padding-left:18px;display:grid;gap:4px;font-size:.9em">
          ${top.filter((s) => s.top_action).map((s) => `<li>${escapeHtml(s.top_action)}</li>`).join("")}
        </ol>
      </section>
      <details>
        <summary style="cursor:pointer;font-size:.9em">자세히 보기 (위험 요인 ${risks.length} · 안심 요인 ${protective.length})</summary>
        <table style="width:100%;margin-top:6px;font-size:.82em;border-collapse:collapse">
          <thead><tr style="text-align:left;opacity:.7"><th>항목</th><th>값</th><th style="text-align:right">영향</th></tr></thead>
          <tbody>
            ${[...risks, ...protective].map((c) => `<tr>
              <td>${c.direction === "risk" ? "▲" : "▽"} ${escapeHtml(c.feature_kr)}</td>
              <td style="font-variant-numeric:tabular-nums">${value(c.feature_value)}</td>
              <td style="text-align:right;font-variant-numeric:tabular-nums">${c.direction === "risk" ? "+" : "−"}${c.abs_share_pct.toFixed(1)}%</td>
            </tr>`).join("")}
          </tbody>
        </table>
      </details>`;
    alarmCard.hidden = false;
  }

  async function loadTrend(record) {
    const replayMinutes = replay?.minutes() ?? null;
    const key = `${record.id}:${replayMinutes}`;
    if (!trendCache.has(key)) {
      const replay = replayMinutes === null ? "" : `&replay_minutes=${replayMinutes}`;
      trendCache.set(key, fetch(`/api/tools/${encodeURIComponent(record.id)}/predictions?hours=24${replay}`, { cache: "no-store" })
        .then((response) => response.ok ? response.json() : null)
        .catch(() => null));
    }
    const trend = await trendCache.get(key);
    if (selected !== record) return;
    record.trend = trend;
    renderTrend();
  }

  function renderTrend() {
    const trend = selected?.trend;
    if (!trend) {
      chart.innerHTML = "";
      return;
    }
    const width = chart.clientWidth;
    const height = chart.clientHeight;
    if (width < 130 || height < 90) return;

    const end = Date.parse(trend.as_of);
    const span = trend.hours * 3600 * 1000;
    const values = trend.points.flatMap((p) => [p.p1, p.p2]).filter((v) => v != null);
    const max = Math.min(1, Math.max(0.4, trend.thr_p2 * 1.4, ...values.map((v) => v * 1.1)));
    const left = 34, right = width - 11, top = 10, bottom = height - 24;
    const y = (value) => top + (max - value) / max * (bottom - top);
    const x = (ts) => left + (right - left) * Math.max(0, Math.min(1, 1 - (end - ts) / span));
    const pct = (value) => `${Math.round(value * 100)}%`;

    chart.setAttribute("viewBox", `0 0 ${width} ${height}`);
    const last = trend.points.at(-1);
    chart.setAttribute("aria-label", detailMessages.labChartDescription(selected.id, last?.p1 == null ? "—" : pct(last.p1)));

    const grid = [];
    const stepValue = max > 0.6 ? 0.25 : 0.1;
    for (let value = 0; value <= max + 1e-9; value += stepValue) {
      grid.push(`<line x1="${left}" x2="${right}" y1="${y(value)}" y2="${y(value)}" class="ehp-grid-line"/>
        <text x="${left - 5}" y="${y(value) + 3.5}" text-anchor="end">${pct(value)}</text>`);
    }
    // 관찰선 = P2(24h) 임계, 점검선 = P1(6h) 임계
    const limits = [[trend.thr_p2, "watch"], [trend.thr_p1, "priority"]];
    const markers = limits.map(([limit, name]) => {
      find(`#ehp-${name}-label`).textContent = `${(limit * 100).toFixed(1)}%`;
      return `<line x1="${left}" x2="${right}" y1="${y(limit)}" y2="${y(limit)}" class="ehp-limit ehp-limit-${name}"/>`;
    });
    const alarmMarks = trend.alarms.map((alarm) => {
      const ax = x(Date.parse(alarm.fired_ts));
      return `<line x1="${ax}" x2="${ax}" y1="${top}" y2="${bottom}" stroke="rgb(var(--c-accent-red))" stroke-width="1" stroke-dasharray="2 3"><title>${alarm.alarm_tier}</title></line>`;
    });
    const hours = trend.hours;
    const labels = [1, 0.75, 0.5, 0.25, 0].map((fraction, index) => {
      const anchor = index === 0 ? "start" : index === 4 ? "end" : "middle";
      const text = fraction === 0 ? (detailMessages.moduleChartNow ?? "지금") : `−${Math.round(hours * fraction)}h`;
      return `<text x="${x(end - span * fraction)}" y="${height - 7}" text-anchor="${anchor}">${text}</text>`;
    });
    // 10분 이상 끊긴 구간은 선을 분리
    const line = (key) => {
      const segments = [];
      let current = [];
      let prev = null;
      for (const point of trend.points) {
        const ts = Date.parse(point.ts);
        if (point[key] == null || (prev !== null && ts - prev > trend.step_minutes * 60 * 1000 * 1.5)) {
          if (current.length) segments.push(current);
          current = [];
        }
        if (point[key] != null) current.push(`${x(ts).toFixed(2)},${y(point[key]).toFixed(2)}`);
        prev = ts;
      }
      if (current.length) segments.push(current);
      return segments.map((segment) => segment.join(" "));
    };
    const p2Lines = line("p2").map((points) =>
      `<polyline class="ehp-trace" points="${points}" style="stroke:rgb(var(--c-on-surface-muted));stroke-dasharray:4 3;opacity:.8"/>`);
    const p1Lines = line("p1").map((points) => `<polyline class="ehp-trace" points="${points}"/>`);
    chart.innerHTML = `<rect class="ehp-range" x="${left}" y="${y(trend.thr_p1)}" width="${right - left}" height="${y(0) - y(trend.thr_p1)}"/>
      ${grid.join("")}${markers.join("")}${alarmMarks.join("")}${labels.join("")}
      ${p2Lines.join("")}${p1Lines.join("")}
      ${last?.p1 == null ? "" : `<circle cx="${x(Date.parse(last.ts))}" cy="${y(last.p1)}" r="3.2" fill="var(--status)"/>`}`;
  }

  // ── 재생(A안): 미리 계산된 예측·경보를 장비별 테스트 시작 + 경과 시간으로 재생 ──
  function applyFleet(next) {
    Object.assign(demo, next);
    for (const record of records) {
      const c = next.cases[record.id] ?? {};
      Object.assign(record, {
        status: c.status ?? "normal",
        fault: c.fault ?? null,
        score: c.score ?? 0,
        p1_prob: c.p1_prob ?? null,
        p2_prob: c.p2_prob ?? null,
        alarm: c.alarm ?? null,
        trend: null,
      });
      record.button.dataset.status = record.status;
    }
    root.querySelectorAll(".ehp-tool").forEach((tool) => {
      const flagged = records.find((r) => r.fault && tool.contains(r.button));
      if (flagged) tool.dataset.status = flagged.status;
      else delete tool.dataset.status;
    });
    for (const [status, button] of filterButtons) {
      button.querySelector("strong").textContent = status === "all" ? demo.total : demo.counts[status];
    }
    triageList.replaceChildren();
    alertEntries.length = 0;
    buildTriage();
    refreshLabels();
    refreshFilter();
    trendCache.clear();
    if (selected) select(selected);
    document.dispatchEvent(new CustomEvent("fleetupdate"));
  }

  renderFloor();
  detail.tabIndex = -1;
  buildFilters();
  buildTriage();
  refreshLabels();
  refreshFilter();
  new ResizeObserver(renderTrend).observe(chart);

  // 한 페이지 구성: 설비 화면에 정비 기록 → 운영 알림 → 위험도 추이·상태 분포를 이어서 배치
  if (document.documentElement.dataset.workspaceView === "equipment") {
    const telemetry = document.querySelector("#telemetry");
    const triage = document.querySelector("#triage");
    root.after(triage, telemetry);
    triage.dataset.workspacePanel = "equipment";
    telemetry.dataset.workspacePanel = "equipment";
  }

  // 재생 막대: 상단 헤더 한 줄 (replay.js, 모든 화면 공용)
  replay = window.wafersReplay.mount({
    header: document.querySelector("header.lab-header"),
    endpoint: "/api/operations-layout",
    onUpdate: applyFleet,
    onSelect: (id) => {
      const target = records.find((r) => r.id === id);
      if (!target) return;
      if (document.documentElement.dataset.workspaceView !== "equipment") {
        location.assign(`/equipment?module=${encodeURIComponent(id)}`);
        return;
      }
      select(target);
      detail.scrollIntoView({ behavior: "smooth", block: "start" });
    },
  });
})();



function renderFleetPie() {
                const chart = document.querySelector("#fleet-status-chart");
                const series = chart.querySelector("#fleet-status-series");
                const description = chart.querySelector("#fleet-status-description");
                const segments = [
                  { key: "labPieNormal", count: demo.counts.normal, color: "accent-green", x: 8, y: 169, elbow: 94 },
                  { key: "labPieHold", count: demo.counts.hold, color: "on-surface-muted", x: 8, y: 35, elbow: 112 },
                  { key: "labPieWatch", count: demo.counts.watch, color: "accent-amber", x: 322, y: 61, elbow: 246 },
                  { key: "labPiePriority", count: demo.counts.priority, color: "accent-red", x: 322, y: 119, elbow: 262, offset: 7 },
                ].filter((segment) => segment.count > 0);
                const total = demo.total;
                document.querySelector("#fleet-status-total").textContent = demo.toolCount;
                const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
                const cx = 163, cy = 102, radius = 62;
                let startAngle = -12;

                function vector(angle, length) {
                  const radians = angle * Math.PI / 180;
                  return [Math.cos(radians) * length, Math.sin(radians) * length];
                }

                series.innerHTML = segments.map((segment) => {
                  const { key, count, color, x, y, elbow, offset = 0 } = segment;
                  const label = wafersLabCopy.ko[key];
                  const share = count / total;
                  const sweep = share * 360;
                  const mid = startAngle + sweep / 2;
                  const [dx, dy] = vector(mid, offset);
                  const [startX, startY] = vector(startAngle, radius);
                  startAngle += sweep;
                  const [endX, endY] = vector(startAngle, radius);
                  const [edgeX, edgeY] = vector(mid, radius + offset);
                  const [bendX, bendY] = vector(mid, radius + offset + 13);
                  const anchor = x < cx ? "start" : "end";
                  const ink = `rgb(var(--c-${color}))`;

                  return `<g>
                    <path d="M ${cx + dx} ${cy + dy} l ${startX} ${startY} a ${radius} ${radius} 0 ${sweep > 180 ? 1 : 0} 1 ${endX - startX} ${endY - startY} Z"
                          fill="${ink}" stroke="rgb(var(--c-panel))" stroke-width="1.5"/>
                    <polyline points="${cx + edgeX},${cy + edgeY} ${cx + bendX},${cy + bendY} ${elbow},${y} ${x},${y}"
                              fill="none" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>
                    <circle cx="${x}" cy="${y}" r="2.5" fill="${ink}"/>
                    <text x="${x}" y="${y - 8}" text-anchor="${anchor}" fill="rgb(var(--c-on-surface))"
                          font-size="19" font-weight="700">${percent.format(share)}</text>
                    <text x="${x}" y="${y + 16}" text-anchor="${anchor}" fill="rgb(var(--c-on-surface-variant))"
                          font-size="12"><tspan data-i18n="${key}">${label}</tspan> · ${count}</text>
                  </g>`;
                }).join("");

                const labels = series.querySelectorAll("[data-i18n]");
                function describeFleet() {
                  description.textContent = segments.map(({ count }, index) =>
                    `${labels[index].textContent} · ${count} (${percent.format(count / total)})`
                  ).join(", ");
                }

                if (!renderFleetPie.bound) {
                  document.addEventListener("dashboardlanguagechange", () => renderFleetPie.describe());
                  document.addEventListener("fleetupdate", renderFleetPie);
                  renderFleetPie.bound = true;
                }
                renderFleetPie.describe = describeFleet;
                describeFleet();
              }
renderFleetPie();


(function () {
      var root = document.documentElement;           // <html> 요소
      var buttons = document.querySelectorAll('[data-theme-btn]'); // 테마 버튼들

      function applyTheme(theme) {
        root.setAttribute('data-theme', theme);      // CSS 변수 세트 교체 → 전체 색 변경
        wafersLab.write("theme", theme);
        buttons.forEach(function (btn) {
          btn.setAttribute('aria-pressed', String(btn.dataset.themeBtn === theme)); // 현재 테마 버튼만 활성 표시
        });
        document.dispatchEvent(new CustomEvent('themechange', { detail: { theme: theme } })); // 다른 스크립트(히트맵 등)용 알림
      }

      buttons.forEach(function (btn) {
        btn.addEventListener('click', function () { applyTheme(btn.dataset.themeBtn); }); // 클릭 시 해당 테마 적용
      });

      applyTheme(root.getAttribute('data-theme') || 'dark'); // 초기 상태를 버튼 표시에 동기화
    })();


(() => {
    const translations = {
      en: {
        enterprise: "Enterprise",
        operations: "Operation",
        overview: "Overview",
        equipment: "Equipment Layout",
        last24h: "Last 24 Hours",
        last7d: "Last 7 Days",
        last30d: "Last 30 Days",
        totalEquipment: "Total Equipment",
        equipmentMonitoring: "Equipment Monitoring",
        moduleStatusNormal: "Normal",
        moduleStatusWatch: "Increased Monitoring",
        moduleStatusPriority: "Priority Inspection",
        moduleStatusHold: "Assessment Pending",
        moduleRiskScoreNote: "Number on each module · risk probability (0–1)",
        moduleDetailPressure: "Cooling Failure Risk",
        moduleDetailDeviation: "Chance of cooling failure within 6 hours",
        moduleChartNormalRange: "Safe zone",
        moduleChartWatch: "24h alarm line",
        moduleChartInspect: "6h alarm line",
        moduleChartNow: "Now",
        moduleDetailNotes: {
          hold: "Idle for 30+ minutes, so the assessment is paused.",
          normal: "Risk is low. Running normally.",
          "low-pressure": "Cooling pressure fell below the lower inspection threshold.",
          "high-pressure": "Cooling pressure exceeded the upper watch threshold.",
          "helium-leak": "Cooling pressure is within the normal range. A separate helium leak signal triggered monitoring.",
          "cooling-loss": "High cooling failure risk — an alarm is on. Check the items below.",
        },
        demodata: "Test data",
        ionmillprocessroute: "Ion-Mill-Process-Route",
        multiSeriesTelemetryTrend: "Fleet Risk Trend", thresholdLabel: "threshold",
        telemetrySummary24h: "Last 24 hours · fleet average / max 6h cooling-loss probability and alarms per hour",
        telemetrySummary7d: "7-day power load, thermal index, and harmonic vibration",
        telemetrySummary30d: "30-day power load, thermal index, and harmonic vibration",
        equipmentStatus: "Equipment Status",
        livefleetdistribution: "Live-Fleet distribution",
        running: "Running",
        standby: "Stand-By",
        warning: "Warning",
        critical: "Critical",
        activeEquipment: "Active Equipment",
        fleetTotalLabel: "Total equipment:",
        fleetTotalUnit: " units",
        warningEvents: "Warning Events",
        systemAvailability: "System Availability",
        health: "Cluster Health",
        ingestion: "Ingestion-Rate",
        nominal: "Nominal",
        VP: "VP Operations",
        logout: "Log out",
        load: "Avg P1 risk",
        thermal: "Max P1 risk",
        vibration: "Alarms / h",

      },
      ko: {
        enterprise: "운영 팀",
        operations: "운영 관리",
        overview: "운영 현황",
        equipment: "장비 배치도",
        last24h: "최근 24시간",
        last7d: "최근 7일",
        last30d: "최근 30일",
        totalEquipment: "전체 장비",
        equipmentMonitoring: "설비 모니터링",
        moduleStatusNormal: "정상",
        moduleStatusWatch: "관찰 강화",
        moduleStatusPriority: "우선 점검",
        moduleStatusHold: "판단 보류",
        moduleRiskScoreNote: "모듈 숫자 · 위험 확률(0–1)",
        moduleDetailPressure: "냉각 고장 위험",
        moduleDetailDeviation: "6시간 안에 냉각 고장이 날 확률",
        moduleChartNormalRange: "안전 구간",
        moduleChartWatch: "24시간 경보선",
        moduleChartInspect: "6시간 경보선",
        moduleChartNow: "지금",
        moduleDetailNotes: {
          hold: "30분 넘게 가동을 멈춰서 판단을 잠시 쉬고 있어요.",
          normal: "위험이 낮아요. 정상 가동 중이에요.",
          "low-pressure": "냉각 압력이 하한 점검 임계값 아래로 내려갔습니다.",
          "high-pressure": "냉각 압력이 상한 관찰 임계값을 넘었습니다.",
          "helium-leak": "냉각 압력은 정상 범위입니다. 별도 헬륨 누설 신호에 따른 관찰 예시입니다.",
          "cooling-loss": "냉각 고장 위험이 높아 경보가 켜져 있어요. 아래 '점검할 것'을 확인하세요.",
        },
        demodata: "테스트 데이터",
        ionmillprocessroute: "이온 밀 공정 통로",
        multiSeriesTelemetryTrend: "설비 위험도 추이", thresholdLabel: "임계",
        telemetrySummary24h: "최근 24시간 · 전체 설비 평균/최대 6시간 냉각 손실 확률과 시간당 경보 수",
        telemetrySummary7d: "최근 7일 전력 부하, 열 지수 및 고조파 진동",
        telemetrySummary30d: "최근 30일 전력 부하, 열 지수 및 고조파 진동",
        equipmentStatus: "설비 상태",
        livefleetdistribution: "실시간 설비 분포",
        running: "가동 중",
        standby: "대기 중",
        warning: "주의 요망",
        critical: "긴급 조치 필요",
        activeEquipment: "가동 중인 설비",
        fleetTotalLabel: "총 설비:",
        fleetTotalUnit: "대",
        warningEvents: "주의 발생 이력",
        systemAvailability: "시스템 가용률",
        health: "운영체제 상태",
        ingestion: "데이터 전송 속도",
        nominal: "정상",
        VP: "운영 책임자",
        logout: "로그아웃",
        load: "평균 P1 위험",
        thermal: "최대 P1 위험",
        vibration: "시간당 경보",

      },
    };

    const button = document.querySelector("#language-toggle");
    let language = wafersLab.language();
      const telemetryRange = document.querySelector("#time-range");
const telemetrySummary = document.querySelector("#telemetry-summary");
const telemetryChart = document.querySelector("#telemetry-chart");

// 설비 위험도 추이 (실데이터): core /api/fleet/trend — 전체 설비 평균·최대 P1(6h) 확률과 시간당 경보 수
let telemetryData = null;
let telemetryKey = null;

async function loadTelemetry() {
  const replay = demo.replayMinutes ?? null;
  const key = String(replay);
  if (key === telemetryKey && telemetryData) return renderTelemetry();
  telemetryKey = key;
  const query = replay === null ? "" : `&replay_minutes=${replay}`;
  try {
    const response = await fetch(`/api/fleet/trend?hours=24&step_minutes=60${query}`, { cache: "no-store" });
    telemetryData = response.ok ? await response.json() : null;
  } catch {
    telemetryData = null;
  }
  renderTelemetry();
}

function renderTelemetry() {
  const messages = translations[language];
  telemetrySummary.textContent = messages.telemetrySummary24h;
  telemetryChart.setAttribute("aria-label", messages.telemetrySummary24h);
  const data = telemetryData;
  if (!data) return;
  const left = 36, right = 665, top = 20, bottom = 134;
  const points = data.points;
  const values = points.flatMap((p) => [p.p1_max, p.p1_avg]).filter((v) => v != null);
  const max = Math.min(1, Math.max(0.3, data.thr_p1 * 1.5, ...values.map((v) => v * 1.1)));
  const maxAlarms = Math.max(3, ...points.map((p) => p.alarms));
  const x = (i) => left + (right - left) * (points.length === 1 ? 1 : i / (points.length - 1));
  const y = (v) => bottom - (bottom - top) * (v / max);
  const pct = (v) => `${Math.round(v * 100)}%`;
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const v = max * f;
    return `<line x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}" style="stroke: rgb(var(--c-grid))" stroke-width="1"/>
      <text x="30" y="${y(v) + 3}" text-anchor="end" style="fill: rgb(var(--c-on-surface-muted))" font-family="Source Code Pro, monospace" font-size="9">${pct(v)}</text>`;
  }).join("");
  const barWidth = Math.max(2, (right - left) / points.length * 0.5);
  const bars = points.map((p, i) => p.alarms ? `<rect x="${x(i) - barWidth / 2}" y="${bottom - (bottom - top) * 0.6 * p.alarms / maxAlarms}" width="${barWidth}" height="${(bottom - top) * 0.6 * p.alarms / maxAlarms}" fill="#F59E0B" opacity=".55"><title>${p.alarms}</title></rect>` : "").join("");
  const line = (key, color, width, dash = "") => {
    const coords = points.map((p, i) => p[key] == null ? null : `${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).filter(Boolean);
    return coords.length ? `<polyline fill="none" stroke="${color}" stroke-width="${width}" ${dash ? `stroke-dasharray="${dash}"` : ""} points="${coords.join(" ")}"/>` : "";
  };
  const thr = `<line x1="${left}" x2="${right}" y1="${y(data.thr_p1)}" y2="${y(data.thr_p1)}" stroke="#EF4444" stroke-width="1" stroke-dasharray="3 3"/>
    <text x="${right}" y="${y(data.thr_p1) - 3}" text-anchor="end" fill="#EF4444" font-family="Source Code Pro, monospace" font-size="9">P1 ${messages.thresholdLabel} ${pct(data.thr_p1)}</text>`;
  const unit = language === "ko" ? "시간" : "h";
  const ticks = [24, 18, 12, 6, 0].map((h) => {
    const xi = left + (right - left) * (1 - h / 24);
    return `<text x="${xi}" y="156" text-anchor="middle" style="fill: rgb(var(--c-on-surface-muted))" font-family="Source Code Pro, monospace" font-size="9">${h === 0 ? messages.moduleChartNow : `−${h}${unit}`}</text>`;
  }).join("");
  telemetryChart.innerHTML = `${grid}${bars}${thr}${line("p1_avg", "#22C5C7", 2)}${line("p1_max", "#60A5FA", 1.75, "4 2")}<g id="telemetry-time-axis">${ticks}</g>`;
}

document.addEventListener("fleetupdate", loadTelemetry);
    function applyLanguage() {
      document.documentElement.lang = language;
      const messages = { ...translations[language], ...wafersLabCopy[language] };

      for (const element of document.querySelectorAll("[data-i18n]")) {
        const text = messages[element.dataset.i18n];
        if (text !== undefined) element.textContent = text;
      }

      button.textContent = language === "en" ? "한국어" : "English";
      button.lang = language === "en" ? "ko" : "en";
      document.querySelector("#lab-tool-summary").textContent = messages.labTools(demo.toolCount);
      document.querySelector("#lab-coverage").textContent = messages.labCoverage(Math.round(100 * demo.monitored / demo.total));
      document.querySelector("#lab-priority-summary").textContent = messages.labPriorityCount(demo.counts.priority);
      document.querySelector("#lab-latency").textContent = messages.labLatency(demo.alarmsLast24h ?? 0);
      if (telemetryData) renderTelemetry(); else loadTelemetry();
      document.dispatchEvent(new CustomEvent("dashboardlanguagechange", {
        detail: messages,
      }));
    }

    document.addEventListener("fleetupdate", () => {
      const messages = { ...translations[language], ...wafersLabCopy[language] };
      document.querySelector("#lab-coverage").textContent = messages.labCoverage(Math.round(100 * demo.monitored / demo.total));
      document.querySelector("#lab-priority-summary").textContent = messages.labPriorityCount(demo.counts.priority);
    });

    button.addEventListener("click", () => {
      language = language === "en" ? "ko" : "en";
      wafersLab.write("language", language);
      applyLanguage();
      document.dispatchEvent(new Event("workspace-language"));
    });

    applyLanguage();
  })();
}

startDashboard().catch((cause) => {
  console.error("운영 대시보드 초기화 오류", cause);
  const error = document.querySelector("#lab-error");
  if (wafersLab.language() === "en") {
    error.textContent = "Could not load demo data. Refresh the page to try again.";
  }
  error.hidden = false;
});

  window.addEventListener("pagehide", (event) => {
  if (event.persisted) {
    document.documentElement.style.visibility = "hidden";
  }
});

window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    window.location.reload();
  }
});
