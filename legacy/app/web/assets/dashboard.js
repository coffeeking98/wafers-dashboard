async function startDashboard() {
  const response = await fetch("/api/operations-layout", { cache: "no-store" });
  if (response.status === 401) {
    window.location.replace("/login");
    return;
  }
  if (!response.ok) throw new Error("Demo fleet request failed");
  const demo = await response.json();

(() => {
  const root = document.querySelector("#equipment-heatmap");
  const find = (selector) => root.querySelector(selector);
  const statuses = { normal: "정상", watch: "관찰 강화", priority: "우선 점검", hold: "장비 대기 중" };
  const chart = find("#ehp-trend");
  const detail = find(".ehp-detail");
  const isEquipmentView = document.documentElement.dataset.workspaceView === "equipment";
  const accountRole = document.body.dataset.accountRole;
  const isMaintenanceAccount = accountRole === "maintenance";
  const canViewCutaway = isMaintenanceAccount || accountRole === "admin";
  const records = [];
  let selected = null;

  function makeModule(record) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ehp-module";
    button.dataset.module = record.id;
    button.dataset.status = record.status;
    button.setAttribute("aria-pressed", "false");
    button.textContent = record.module;
    record.button = button;
    button.addEventListener("click", () => select(record));
    return button;
  }

  function renderFloor() {
    let initial;
    const left = find("#ehp-floor-left");
    const right = find("#ehp-floor-right");
    const split = Math.ceil(demo.toolCount / 2);
    const requested = new URLSearchParams(location.search).get("module") ?? "03M01";
    const modulesByTool = buildDemoModules(demo);
    for (let number = 1; number <= demo.toolCount; number++) {
      const toolId = String(number).padStart(2, "0");
      const modules = modulesByTool.slice((number - 1) * demo.modulesPerTool, number * demo.modulesPerTool);
      const tool = document.createElement("li");
      tool.className = "ehp-tool";

      const label = document.createElement("span");
      label.className = "ehp-tool-name";
      label.textContent = `식각 - ${toolId}`;
      const buttons = modules.map((record) => {
        records.push(record);
        if (record.id === requested) initial = record;
        return makeModule(record);
      });
      tool.append(...buttons.slice(0, 1), label, ...buttons.slice(1));
      (number <= split ? left : right).append(tool);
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
    refreshStatusSummary();
    if (selected) select(selected);
  });

  function statusLabel(record) {
    return detailMessages[detailStatusKeys[record.status]] ?? statuses[record.status];
  }

  function refreshLabels() {
    for (const record of records) {
      record.button.setAttribute("aria-label", `${record.id}, ${statusLabel(record)}`);
    }
  }

  const statusSummary = document.querySelector(".equipment-status-summary");
  const statusTriggers = statusSummary.querySelectorAll("[data-status-summary]");
  const statusPopover = statusSummary.querySelector("#equipment-status-popover");
  const statusTitle = statusSummary.querySelector("#equipment-status-popover-title");
  const statusList = statusSummary.querySelector("#equipment-status-modules");
  const statusEmpty = statusSummary.querySelector("#equipment-status-empty");
  let openStatusTrigger = null;

  function refreshStatusSummary() {
    if (!isEquipmentView) return;
    find("#ehp-running-count").textContent =
    records.filter((record) => record.status !== "hold").length;

    for (const trigger of statusTriggers) {
      const matches = records.filter((record) => record.status === trigger.dataset.statusSummary);
      trigger.querySelector("[data-status-count]").textContent = matches.length;
      if (trigger !== openStatusTrigger) continue;

      statusTitle.textContent = detailMessages.labStatusModules(trigger.querySelector("span").textContent);
      const focused = statusList.contains(document.activeElement) ? document.activeElement.dataset.module : null;
      const scrollTop = statusList.scrollTop;
      const rows = matches.map((record) => {
        const item = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.module = record.id;
        if (record === selected) button.setAttribute("aria-current", "true");
        const score = document.createElement("span");
        score.textContent = record.score.toFixed(2);
        button.append(record.id, score);
        item.append(button);
        return item;
      });
      statusList.replaceChildren(...rows);
      statusList.scrollTop = scrollTop;
      statusEmpty.hidden = matches.length !== 0;
      if (focused) {
        const replacement = rows.find((item) => item.firstElementChild.dataset.module === focused)?.firstElementChild;
        (replacement ?? statusPopover).focus({ preventScroll: true });
      }
    }
  }

  function closeStatusPopover(restoreFocus = false) {
    const trigger = openStatusTrigger;
    trigger.setAttribute("aria-expanded", "false");
    openStatusTrigger = null;
    statusPopover.hidden = true;
    if (restoreFocus) trigger.focus();
  }

  if (isEquipmentView) {
    for (const trigger of statusTriggers) {
      trigger.addEventListener("click", () => {
        if (trigger === openStatusTrigger) {
          closeStatusPopover(true);
          return;
        }
        if (openStatusTrigger) closeStatusPopover();
        openStatusTrigger = trigger;
        trigger.setAttribute("aria-expanded", "true");
        statusPopover.hidden = false;
        refreshStatusSummary();
        statusList.scrollTop = 0;
        (statusList.querySelector("button") ?? statusPopover).focus({ preventScroll: true });
      });
    }

    statusList.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-module]");
      if (!button) return;
      const record = records.find((item) => item.id === button.dataset.module);
      closeStatusPopover();
      select(record);

      detail.focus({ preventScroll: true });
      if (matchMedia("(max-width: 900px)").matches) detail.scrollIntoView({ block: "start" });
    });

    document.addEventListener("click", (event) => {
      if (openStatusTrigger && !statusSummary.contains(event.target)) closeStatusPopover();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || event.defaultPrevented || !openStatusTrigger) return;
      event.preventDefault();
      closeStatusPopover(true);
    });
  }

  function select(record) {
    selected?.button.setAttribute("aria-pressed", "false");
    selected = record;
    const workLink = find("[data-equipment-work]");
    if (workLink) {
      workLink.hidden = !isMaintenanceAccount || !record.fault;
      workLink.href = `/maintenance-work?module=${encodeURIComponent(record.id)}`;
    }
    record.button.setAttribute("aria-pressed", "true");
    detail.dataset.status = record.status;
    find("#ehp-detail-title").textContent =
      `${record.id} · ${detailMessages.moduleDetailPressure ?? "냉각 손실 위험도"}`;

    const badge = find("#ehp-detail-status");
    badge.textContent = statusLabel(record);
    badge.dataset.status = record.status;
    // 실데이터: 큰 숫자 = P1(6h) 확률, 보조 = P2(24h) 확률
    const pct = (value) => value == null ? "—" : (value * 100).toFixed(1) + "%";
    find("#ehp-pressure").textContent = pct(record.p1_prob ?? null);
    const unit = find("#ehp-pressure-unit");
    unit.hidden = record.p2_prob == null;
    unit.textContent = `· 24시간 중 ${pct(record.p2_prob)}`;
    find("#ehp-chart-area").hidden = false;
    loadTrend(record);
    loadAlarmCard(record);
    maintenanceLog?.setTool(record.id, record.alarm?.alarm_id ?? null);
    const descriptions = {
      hold: "30분 이상 가동 중지 중 | 판단 일시 정지.",
      normal: "위험도 낮음 | 정상 가동 중.",
        "low-pressure": "냉각 압력 하한 임계값 아래로 하강 중",
        "high-pressure": "냉각 압력 상한 임계값 이상으로 상승 중",
        "helium-leak": "냉각 압력 정상 범위 | 헬륨 누설 신호에 따른 관찰 예시",
        "cooling-loss": "냉각 고장 위험 높음 경보 발생 | '점검할 것' 확인 필요.",
    };
    const noteKey = record.fault ?? record.status;
    find("#ehp-detail-note").textContent =
      detailMessages.moduleDetailNotes?.[noteKey] ?? descriptions[noteKey];
    renderTrend();
  }

  // 위험도 추이: 대시보드 서버 → core API /api/tools/{id}/predictions (최근 24h, 10분 간격)
  const trendCache = new Map();

  const maintenanceLog = isEquipmentView
    ? window.wafersMaintenanceLog?.mount(root, { readOnly: accountRole === "admin" })
    : null;

  let replay = null; // replay.js 핸들: minutes() = null(장비별 마지막 시점) 또는 재생 경과(분)

  // 활성 경보의 원인 부위와 권장 조치 (core /api/alarms/{id})
  const alarmCache = new Map();
  const alarmDetails = find("#equipment-alarm-details");
  const alarmSummary = alarmDetails.querySelector("[data-alarm-summary]");
  const alarmBody = alarmDetails.querySelector("[data-alarm-body]");
  const cutaway = find("#ehp-cutaway");
  const cutawayFrame = find("#ehp-cutaway-frame");
  const cutawayTitle = find("#ehp-cutaway-title");
  const cutawayNote = find("#ehp-cutaway-note");
  let currentAlarmKey = null;
  let cutawayDiagnosis = null;

  function updateCutaway() {
    const alertModule = selected?.status === "watch" || selected?.status === "priority";
    const visible = canViewCutaway && isEquipmentView && alertModule
      && !alarmDetails.hidden && alarmDetails.open && cutawayDiagnosis;
    cutaway.hidden = !visible;
    if (!visible) {
      if (cutawayFrame.hasAttribute("src")) {
        cutawayFrame.removeAttribute("src");
        cutawayFrame.style.removeProperty("height");
      }
      return;
    }

    const { suspect } = cutawayDiagnosis;
    cutawayTitle.textContent = `${selected.id} · 설비 절면도`;
    cutawayFrame.title = cutawayTitle.textContent;
    const params = new URLSearchParams({ embed: "1", view: "alarm", lang: wafersLab.language() });
    if (suspect) {
      params.set("part", SUBSYSTEM_PART[suspect.subsystem]);
      params.set("desc", suspect.subsystem);
      cutawayNote.textContent = `추정 점검 부위 · ${suspect.subsystem}`;
    } else {
      cutawayNote.textContent = "이 경보에서 강조할 수 있는 부위가 없습니다.";
    }
    const src = `./ion-mill.html?${params}`;
    if (cutawayFrame.getAttribute("src") !== src) cutawayFrame.src = src;
  }

  alarmDetails.addEventListener("toggle", updateCutaway);
  window.addEventListener("message", (event) => {
    if (cutaway.hidden || event.source !== cutawayFrame.contentWindow || event.origin !== location.origin) return;
    const message = event.data;
    if (message?.type === "ion-mill:resize" && Number.isFinite(message.height)) {
      cutawayFrame.style.height = `${Math.max(300, Math.min(600, message.height))}px`;
    }
    if (message?.type === "ion-mill:close") {
      alarmDetails.open = false;
      alarmDetails.querySelector("summary").focus();
    }
  });

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const tierLabel = {
    P1_new: "6H 냉각 고장 위험",
    P1_escalation: "6H 냉각 고장 위험 상승",
    P2_new: "24H 냉각 고장 위험",
  };
  const alarmProbability = (value) => value == null ? "—" : `${(value * 100).toFixed(1)}%`;

  function renderAlarmSummary(alarm) {
    const tier = tierLabel[alarm.alarm_tier] ?? alarm.alarm_tier;
    alarmSummary.textContent = [
      detailMessages.labAlarmActive,
      tier,
      alarm.alarm_prob == null ? null : alarmProbability(alarm.alarm_prob),
    ].filter(Boolean).join(" · ");
  }

  async function loadAlarmCard(record) {
    const alarmId = record.alarm?.alarm_id;
    const key = alarmId ? `${record.id}:${alarmId}` : null;
    if (key === currentAlarmKey) {
      updateCutaway();
      return;
    }
    currentAlarmKey = key;
    cutawayDiagnosis = null;
    alarmDetails.open = false;
    alarmDetails.hidden = !alarmId;
    alarmSummary.textContent = "";
    alarmBody.textContent = "";
    updateCutaway();
    if (!alarmId) return;

    renderAlarmSummary(record.alarm);
    alarmBody.textContent = detailMessages.labAlarmLoading;
    if (!alarmCache.has(alarmId)) {
      alarmCache.set(alarmId, fetch(`/api/alarms/${encodeURIComponent(alarmId)}`, { cache: "no-store" })
        .then((response) => response.ok ? response.json() : null)
        .catch(() => null));
    }
    const data = await alarmCache.get(alarmId);
    if (currentAlarmKey !== key) return;
    if (!data) {
      alarmCache.delete(alarmId);
      alarmBody.textContent = detailMessages.labAlarmLoadError;
      return;
    }
    renderAlarmCard(data);
    cutawayDiagnosis = {
      suspect: data.subsystems.find((source) => source.group === "sensor"
        && source.risk_share_pct > 0 && Object.hasOwn(SUBSYSTEM_PART, source.subsystem)),
    };
    updateCutaway();
  }

  function renderAlarmCard({ alarm, subsystems, causes }) {
    renderAlarmSummary(alarm);
    const top = subsystems.filter((s) => s.risk_share_pct >= 1).slice(0, 3);
    const risks = causes.filter((c) => c.direction === "risk").slice(0, 5);
    const protective = causes.filter((c) => c.direction === "protective").slice(0, 2);
    const fired = alarm.fired_ts.slice(11, 16);
    const value = (v) => v == null ? "—" : Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2);
    alarmBody.innerHTML = `
      <p class="equipment-alarm-threshold">경보 확률 ${alarmProbability(alarm.alarm_prob)} · 기준 ${alarmProbability(alarm.threshold_used)}</p>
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
      <section>
        <h3 style="margin:0;font-size:.9em">위험 요인 ${risks.length} · 안심 요인 ${protective.length}</h3>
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
      </section>`;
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
    refreshLabels();
    refreshStatusSummary();
    trendCache.clear();
    if (selected) select(selected);
    document.dispatchEvent(new CustomEvent("fleetupdate"));
  }

  renderFloor();
  detail.tabIndex = -1;
  refreshLabels();
  refreshStatusSummary();
  new ResizeObserver(renderTrend).observe(chart);

  // 재생 막대: 상단 헤더 한 줄 (replay.js, 모든 화면 공용)
  replay = window.wafersReplay.mount({
    header: document.querySelector("header.lab-header"),
    endpoint: "/api/operations-layout",
    onUpdate: applyFleet,
    onSelect: (id) => {
      const target = records.find((r) => r.id === id);
      if (!target) return;
      if (!isEquipmentView) {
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
if (document.documentElement.dataset.workspaceView === "overview") renderFleetPie();


(() => {
    const translations = {
      en: {
        enterprise: "Enterprise",
        operations: "Operation",
        overview: "Overview",
        last24h: "Last 24 Hours",
        last7d: "Last 7 Days",
        last30d: "Last 30 Days",
        totalEquipment: "Total Equipment",
        equipmentMonitoring: "Equipment Monitoring",
        moduleStatusNormal: "Normal",
        moduleStatusWatch: "Increased Monitoring",
        moduleStatusPriority: "Priority Inspection",
        moduleStatusHold: "Assessment Pending",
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
        equipmentStatus: "Equipment Status",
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

      },
      ko: {
        enterprise: "운영 팀",
        operations: "운영 관리",
        overview: "운영 현황",
        last24h: "최근 24시간",
        last7d: "최근 7일",
        last30d: "최근 30일",
        totalEquipment: "전체 장비",
        equipmentMonitoring: "설비 모니터링",
        moduleStatusNormal: "정상",
        moduleStatusWatch: "관찰 강화",
        moduleStatusPriority: "우선 점검",
        moduleStatusHold: "장비 대기 중",
        moduleDetailPressure: "냉각 고장 위험",
        moduleDetailDeviation: "6H 이내 장비 고장 확률",
        moduleChartNormalRange: "안전 구간",
        moduleChartWatch: "24시간 경보선",
        moduleChartInspect: "6시간 경보선",
        moduleChartNow: "지금",
        moduleDetailNotes: {
          hold: "30분 이상 가동 중지 중 | 판단 일시 정지.",
          normal: "위험도 낮음. 정상 가동 중.",
          "low-pressure": "냉각 압력 하한 점검 임계값 아래로 내려갔습니다.",
          "high-pressure": "냉각 압력이 상한 관찰 임계값 이상으로 상승 중 | ",
          "helium-leak": "냉각 압력 정상 범위 | 헬륨 누설 신호에 따른 관찰 예시",
          "cooling-loss": "냉각 고장 위험 높음 경보 발생 | '점검할 것' 확인 필요.",
        },
        demodata: "테스트 데이터",
        equipmentStatus: "설비 상태",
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

      },
    };

    const language = wafersLab.language();
    const messages = { ...translations[language], ...wafersLabCopy[language] };
    const kpis = document.querySelector(".lab-kpis");

    function renderKpis() {
      const counts = {
        total: demo.total,
        monitored: demo.monitored,
        alerts: demo.counts.priority + demo.counts.watch,
      };
      for (const element of kpis.querySelectorAll("[data-lab-count]")) {
        element.textContent = counts[element.dataset.labCount];
      }
      kpis.querySelector("#lab-tool-summary").textContent = messages.labTools(demo.toolCount);
      kpis.querySelector("#lab-coverage").textContent = messages.labCoverage(Math.round(100 * demo.monitored / demo.total));
      kpis.querySelector("#lab-priority-summary").textContent = messages.labPriorityCount(demo.counts.priority);
      kpis.querySelector("#lab-delivery-rate").textContent = String(demo.activeAlarms ?? 0);
      kpis.querySelector("#lab-latency").textContent = messages.labLatency(demo.alarmsLast24h ?? 0);
    }

    if (kpis) {
      renderKpis();
      document.addEventListener("fleetupdate", renderKpis);
    }

    document.documentElement.lang = language;
    for (const element of document.querySelectorAll("[data-i18n]")) {
      const text = messages[element.dataset.i18n];
      if (text !== undefined) element.textContent = text;
    }
    document.dispatchEvent(new CustomEvent("dashboardlanguagechange", { detail: messages }));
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
