(() => {
  const messages = {
    ko: {
      skip: "본문으로 이동", brand: "설비·정비팀", navigation: "정비 화면",
      demoMaintainer: "정비 담당자", logout: "로그아웃", queue: "설비 목록",
      layout: "장비 배치도", heading: "설비·정비 대시보드",
      demo: "테스트 데이터", timeWindow: "최근 24시간", theme: "화면 테마",
      themeLight: "라이트 테마", themeDark: "다크 테마",
      loading: "정비 데이터를 불러오는 중입니다.", loadError: "정비 데이터를 불러오지 못했습니다. 페이지를 새로고침해 주세요.",
      summary: "점검 요약", priority: "우선 점검", priorityHint: "임계값 이탈",
      watch: "관찰 강화", watchHint: "추이 관찰 필요", progress: "조치 중",
      progressHint: "정비 진행 중", hold: "판단 보류", holdHint: "30분 이상 비가동",
      waiting: "조치 대기", workspace: "점검 목록과 장비 배치도", views: "설비 보기",
      search: "설비 또는 모듈 ID 검색", filters: "점검 상태 필터", all: "전체",
      mapScroll: "설비 배치도 스크롤 영역", legend: "장비 상태 범례", normal: "정상",
      pressure: "6시간 안에 냉각 고장이 날 확률", trend: "최근 24시간 고장 위험 변화", normalRange: "안전 구간",
      watchLimit: "24시간 경보선", priorityLimit: "6시간 경보선",
      component: "의심되는 부위", openCutaway: "절개도 열기", cutaway: "이온 밀 챔버 절개도", close: "닫기",
      aisle: "이온 밀 공정 통로", now: "현재", empty: "조건에 맞는 모듈이 없습니다.",
      detected: "감지", risk: "위험 점수",
      queueCount: (shown, total) => `모듈 ${shown} / ${total}개`,
      mapCount: (tools, modules) => `설비 ${tools}대 · 모듈 ${modules}개 · 숫자는 위험 확률(0–1)`,
      chartDescription: (id, value) => `${id} 최근 24시간 냉각 손실 위험 확률, 현재 P1 ${value}`,
      issues: { normal: "위험도 정상", hold: "비가동 · 판단 보류", "cooling-loss": "냉각 고장 위험", "low-pressure": "냉각 압력 저하", "high-pressure": "냉각 압력 상승", "helium-leak": "헬륨 누설 의심" },
      notes: {
        normal: "위험이 낮아요. 정상 가동 중이에요.",
        hold: "30분 넘게 가동을 멈춰서 판단을 잠시 쉬고 있어요.",
        "cooling-loss": "냉각 고장 위험이 높아 경보가 켜져 있어요.",
        "low-pressure": "냉각 압력이 하한 점검 임계값을 벗어났습니다. 냉각 회로의 압력 센서를 우선 확인하세요.",
        "high-pressure": "냉각 압력이 상한 관찰 임계값을 넘었습니다. 추이를 관찰하고 냉각 펌프를 확인하세요.",
        "helium-leak": "냉각 압력은 정상 범위입니다. 헬륨 누설 의심 신호가 발생해 밀봉 링을 확인해야 합니다.",
      },
      components: { "low-pressure": "압력 센서", "high-pressure": "냉각 펌프", "helium-leak": "밀봉 링" },
    },
    en: {
      skip: "Skip to content", brand: "Maintenance Team", navigation: "Maintenance navigation",
      demoMaintainer: "Maintainer", logout: "Log out", queue: "Equipment List",
      layout: "Equipment Layout", heading: "Equipment Maintenance",
      demo: "Test data", timeWindow: "Last 24 hours", theme: "Display theme",
      themeLight: "Light theme", themeDark: "Dark theme",
      loading: "Loading maintenance data.", loadError: "Maintenance data could not be loaded. Refresh the page to try again.",
      summary: "Inspection summary", priority: "Priority", priorityHint: "Inspection threshold crossed",
      watch: "Watch", watchHint: "Trend monitoring needed", progress: "In Progress",
      progressHint: "Maintenance underway", hold: "On Hold", holdHint: "Idle for 30+ minutes",
      waiting: "Awaiting action", workspace: "Inspection queue and equipment layout", views: "Equipment views",
      search: "Search tool or module ID", filters: "Filter by inspection status", all: "All",
      mapScroll: "Scrollable equipment map", legend: "Equipment status key", normal: "Normal",
      pressure: "6h cooling-loss probability (P1)", trend: "24-hour risk trend", normalRange: "Below P1 threshold",
      watchLimit: "P2 threshold", priorityLimit: "P1 threshold",
      component: "Likely cause", openCutaway: "Open cutaway", cutaway: "Ion Mill Chamber Cutaway", close: "Close",
      aisle: "Ion mill bay aisle", now: "Now", empty: "No modules match these filters.",
      detected: "Detected", risk: "Risk score",
      queueCount: (shown, total) => `${shown} of ${total} modules`,
      mapCount: (tools, modules) => `${tools} tools · ${modules} modules · Numbers show risk probability (0–1)`,
      chartDescription: (id, value) => `${id} cooling-loss risk over the last 24 hours, currently P1 ${value}`,
      issues: { normal: "Risk normal", hold: "Idle · assessment pending", "cooling-loss": "Cooling loss risk", "low-pressure": "Low cooling pressure", "high-pressure": "High cooling pressure", "helium-leak": "Suspected helium leak" },
      notes: {
        normal: "Predicted risk is below the alarm thresholds.",
        hold: "Idle for 30+ minutes since the last etch, so the model withholds judgment.",
        "cooling-loss": "The model predicts cooling-loss risk and an alarm is active.",
        "low-pressure": "Cooling pressure fell below the lower inspection threshold. Check the cooling circuit pressure sensor first.",
        "high-pressure": "Cooling pressure crossed the upper watch threshold. Monitor the trend and check the cooling pump.",
        "helium-leak": "Cooling pressure is in range. Inspect the sealing ring for a suspected helium leak.",
      },
      components: { "low-pressure": "Pressure sensor", "high-pressure": "Cooling pump", "helium-leak": "Sealing ring" },
    },
  };
  const byId = (id) => document.getElementById(id);
  const search = byId("queue-search");
  const queue = byId("maintenance-queue");
  const map = byId("maintenance-map");
  const dialog = byId("maintenance-cutaway");
  const tabs = [...document.querySelectorAll("[data-view]")];
  const filters = document.querySelectorAll("[data-filter]");
  const themeButtons = document.querySelectorAll("[data-theme-choice]");
  const statusOrder = { priority: 0, watch: 1, hold: 2, normal: 3 };
  let language = wafersLab.language();
  let records = [];
  let queueRecords = [];
  let selected;
  let filter = "all";
  let frame;

  const copy = (key) => messages[language][key];
  const recordKey = (record) => record.fault ?? record.status;
  const pressureText = (value) => `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(2)}`;
  const normalizeSearch = (value) => value.toUpperCase().replace(/[\s-]+/g, "");

  function applyLanguage() {
    document.documentElement.lang = language;
    document.title = `WAFERS — ${copy("heading")}`;
    const languageButton = byId("maintenance-language");
    languageButton.textContent = language === "ko" ? "English" : "한국어";
    languageButton.lang = language === "ko" ? "en" : "ko";
    document.querySelectorAll("[data-copy]").forEach((element) => {
      element.textContent = copy(element.dataset.copy);
    });
    document.querySelectorAll("[data-copy-aria]").forEach((element) => {
      element.setAttribute("aria-label", copy(element.dataset.copyAria));
    });
    search.placeholder = copy("search");
    if (selected) {
      const mapScroll = map.parentElement;
      const scrollLeft = mapScroll.scrollLeft;
      renderQueue();
      renderMap();
      mapScroll.scrollLeft = scrollLeft;
      renderDetails();
    }
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    themeButtons.forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.themeChoice === theme));
    });
  }

  function renderQueue() {
    const term = normalizeSearch(search.value);
    const matches = queueRecords.filter((record) => {
      const matchesFilter = filter === "all" || record.status === filter;
      return matchesFilter && (record.id.includes(term) || `TOOL${record.tool}`.includes(term));
    });
    byId("queue-count").textContent = copy("queueCount")(matches.length, queueRecords.length);
    queue.replaceChildren();
    if (!matches.length) {
      const empty = document.createElement("li");
      empty.className = "empty-row";
      empty.textContent = copy("empty");
      queue.append(empty);
      return;
    }
    for (const record of matches) {
      const row = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "queue-row";
      button.dataset.id = record.id;
      button.dataset.tone = record.status;
      button.setAttribute("aria-pressed", String(record === selected));
      const id = document.createElement("strong");
      id.textContent = record.id;
      const meta = document.createElement("span");
      meta.className = "queue-meta";
      const issue = document.createElement("span");
      issue.textContent = copy("issues")[recordKey(record)];
      meta.append(issue);
      if (record.detectedAt) {
        const time = document.createElement("small");
        time.textContent = `${copy("detected")} ${record.detectedAt}`;
        meta.append(time);
      }
      const badges = document.createElement("span");
      badges.className = "queue-badges";
      const badge = document.createElement("span");
      badge.className = "status-badge";
      badge.dataset.tone = record.status;
      badge.textContent = copy(record.status);
      badges.append(badge);
      button.append(id, meta, badges);
      row.append(button);
      queue.append(row);
    }
  }

  function renderMap() {
    const tools = Map.groupBy(records, (record) => record.tool);
    const entries = [...tools];
    const split = Math.ceil(entries.length / 2);
    byId("map-summary").textContent = copy("mapCount")(tools.size, records.length);
    map.replaceChildren();
    const aisle = document.createElement("div");
    aisle.className = "bay-aisle";
    aisle.textContent = copy("aisle");
    for (const group of [entries.slice(0, split), entries.slice(split)]) {
      if (!group.length) break;
      const row = document.createElement("div");
      row.className = "tool-row";
      for (const [tool, modules] of group) {
        const cell = document.createElement("div");
        cell.className = "tool-cell";
        cell.dataset.tool = tool;
        const title = document.createElement("strong");
        title.textContent = `TOOL ${tool}`;
        const buttons = document.createElement("div");
        buttons.className = "tool-modules";
        for (const record of modules) {
          const button = document.createElement("button");
          const score = record.status === "hold" ? "–" : record.score.toFixed(2);
          button.type = "button";
          button.className = "map-button";
          button.dataset.id = record.id;
          button.dataset.tone = record.status;
          button.setAttribute("aria-label", `${record.id}, ${copy(record.status)}, ${copy("risk")} ${score}`);
          button.append(record.module);
          const number = document.createElement("small");
          number.textContent = score;
          button.append(number);
          buttons.append(button);
        }
        cell.append(title, buttons);
        row.append(cell);
      }
      if (map.childElementCount) map.append(aisle);
      map.append(row);
    }
    updateSelection();
  }

  function updateSelection() {
    for (const panel of [queue, map]) {
      panel.querySelectorAll("[data-id]").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.id === selected.id));
      });
    }
    map.querySelectorAll("[data-tool]").forEach((cell) => {
      cell.dataset.selected = String(cell.dataset.tool === selected.tool);
    });
  }

  // 위험도 추이 (core /api/tools/{id}/predictions) · 알람 원인 (core /api/alarms/{id})
  const trendCache = new Map();
  const alarmCache = new Map();
  const cached = (cache, key, url) => {
    if (!cache.has(key)) {
      cache.set(key, fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null));
    }
    return cache.get(key);
  };
  const pct = (v, d = 1) => (v == null ? "–" : `${(v * 100).toFixed(d)}%`);

  async function renderChart(record) {
    const chart = byId("pressure-chart");
    const minutes = replay?.minutes() ?? null;
    const query = minutes === null ? "" : `&replay_minutes=${minutes}`;
    const trend = await cached(trendCache, `${record.id}:${minutes}`,
      `/api/tools/${encodeURIComponent(record.id)}/predictions?hours=24${query}`);
    if (selected !== record) return;
    if (!trend) { chart.innerHTML = ""; return; }
    chart.innerHTML = riskTrendMarkup(trend, { width: 470, height: 199, left: 40, right: 456, top: 14, bottom: 161 }, copy("now"));
    const last = trend.points.at(-1);
    chart.setAttribute("aria-label", copy("chartDescription")(record.id, pct(last?.p1, 0)));
    byId("watch-value").textContent = pct(trend.thr_p2);
    byId("priority-value").textContent = pct(trend.thr_p1);
    byId("normal-value").textContent = `< ${pct(trend.thr_p1)}`;
  }

  async function renderComponent(record) {
    const card = byId("inspection-component");
    const alarmId = record.alarm?.alarm_id;
    card.hidden = true;
    record.cutaway = null;
    if (!alarmId) return;
    const data = await cached(alarmCache, alarmId, `/api/alarms/${alarmId}`);
    if (selected !== record || !data) return;
    const risky = data.subsystems.filter((s) => s.risk_share_pct > 0);
    const top = risky[0];
    if (!top) return;
    const sensorTop = risky.find((s) => s.group === "sensor") ?? top;
    record.cutaway = { part: SUBSYSTEM_PART[sensorTop.subsystem] ?? "sensor", subsystem: sensorTop.subsystem };
    byId("component-value").textContent = `${top.subsystem} · ${top.risk_share_pct.toFixed(1)}%`;
    const note = copy("notes")["cooling-loss"];
    byId("module-note").textContent = top.top_action ? `${note} → ${top.top_action}` : note;
    card.hidden = false;
  }

  function renderDetails() {
    const record = selected;
    const key = recordKey(record);
    const severity = byId("severity-badge");
    const live = record.p1_prob !== undefined;

    byId("module-heading").textContent = record.id;
    severity.dataset.tone = record.status;
    severity.textContent = copy(record.status);
    const workLink = document.querySelector("[data-equipment-work]");
    workLink.hidden = !record.fault;
    workLink.href = `/maintenance-work?module=${encodeURIComponent(record.id)}`;
    byId("module-issue").textContent = copy("issues")[key] ?? key;
    byId("pressure-reading").dataset.tone = record.status;
    byId("pressure-value").textContent = live ? pct(record.p1_prob) : "–";
    const unit = byId("pressure-unit");
    unit.hidden = !live || record.p2_prob == null;
    unit.textContent = ` · 24시간 안 ${pct(record.p2_prob)}`;
    byId("maintenance-graph").hidden = !live;
    byId("module-note").textContent = copy("notes")[key] ?? "";
    maintenanceLog?.setTool(record.id, record.alarm?.alarm_id ?? null);
    if (live) {
      renderChart(record);
      renderComponent(record);
    } else {
      byId("inspection-component").hidden = true;
    }
  }

  function setView(view) {
    tabs.forEach((tab) => {
      const active = tab.dataset.view === view;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      byId(tab.getAttribute("aria-controls")).hidden = !active;
    });
  }

  function setFilter(value) {
    filter = value;
    filters.forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.filter === value));
    });
    renderQueue();
  }

  function selectFrom(event) {
    const button = event.target.closest("button[data-id]");
    if (!button) return;
    selected = records.find((record) => record.id === button.dataset.id);
    updateSelection();
    renderDetails();
    if (matchMedia("(max-width: 53rem)").matches) byId("module-heading").focus();
  }

  function closeCutaway() {
    dialog.close();
    frame?.remove();
    frame = undefined;
    byId("open-cutaway").focus();
  }

  let replay = null;
  // 정비 기록 패널 (maintenance-log.js): 설비 목록·상세 아래
  const maintenanceLog = document.documentElement.dataset.workspaceView === "equipment"
    ? window.wafersMaintenanceLog?.mount(byId("maintenance-main"))
    : null;

  function applyFleet(fleet) {
    const keep = selected?.id;
    records = buildDemoModules(fleet);
    queueRecords = [...records].sort((a, b) => (
      statusOrder[a.status] - statusOrder[b.status] || (b.detectedAt ?? "").localeCompare(a.detectedAt ?? "")
    ));
    const requested = keep ?? new URLSearchParams(location.search).get("module");
    selected = records.find((record) => record.id === requested) ?? queueRecords[0];
    trendCache.clear();
    const mapScroll = map.parentElement;
    const scrollLeft = mapScroll.scrollLeft;
    renderQueue();
    renderMap();
    mapScroll.scrollLeft = scrollLeft;
    renderDetails();
    byId("data-feedback").hidden = true;
    byId("maintenance-workspace").hidden = false;
  }

  function start() {
    // 재생 막대는 상단 헤더 한 줄 (모든 화면 공용). 설비 화면에서는 첫 조회도 재생 막대가 담당.
    const equipmentView = document.documentElement.dataset.workspaceView === "equipment";
    replay = window.wafersReplay.mount({
      header: document.querySelector("header.workspace-header"),
      endpoint: "/api/maintenance-layout",
      onUpdate: equipmentView ? applyFleet : null,
      onSelect: (id) => {
        if (!equipmentView) {
          location.assign(`/equipment?module=${encodeURIComponent(id)}`);
          return;
        }
        selected = records.find((record) => record.id === id) ?? selected;
        updateSelection();
        renderDetails();
        byId("module-details").scrollIntoView({ behavior: "smooth", block: "start" });
      },
    });
  }

  applyLanguage();
  applyTheme(document.documentElement.dataset.theme);
  byId("maintenance-language").addEventListener("click", () => {
    language = language === "ko" ? "en" : "ko";
    wafersLab.write("language", language);
    applyLanguage();
    document.dispatchEvent(new Event("workspace-language"));
  });
  themeButtons.forEach((button) => button.addEventListener("click", () => {
    const theme = button.dataset.themeChoice;
    wafersLab.write("theme", theme);
    applyTheme(theme);
  }));
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => setView(tab.dataset.view));
    tab.addEventListener("keydown", (event) => {
      const destinations = { ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 };
      if (!Object.hasOwn(destinations, event.key)) return;
      event.preventDefault();
      const next = tabs[destinations[event.key]];
      setView(next.dataset.view);
      next.focus();
    });
  });
  filters.forEach((button) => button.addEventListener("click", () => setFilter(button.dataset.filter)));
  search.addEventListener("input", renderQueue);
  queue.addEventListener("click", selectFrom);
  map.addEventListener("click", selectFrom);
  byId("open-cutaway").addEventListener("click", () => {
    const cutaway = selected.cutaway;
    if (!cutaway) return;
    byId("cutaway-description").textContent = `${selected.id} · ${cutaway.subsystem}`;
    frame = document.createElement("iframe");
    frame.title = copy("cutaway");
    frame.src = `./ion-mill.html?${new URLSearchParams({ embed: "1", part: cutaway.part, desc: cutaway.subsystem, lang: language })}`;
    const frameContainer = byId("cutaway-frame");
    frameContainer.replaceChildren(frame);
    dialog.showModal();
  });
  for (const eventType of ["submit", "cancel"]) {
    dialog.addEventListener(eventType, (event) => {
      event.preventDefault();
      closeCutaway();
    });
  }
  window.addEventListener("message", (event) => {
    if (!frame || event.source !== frame.contentWindow || event.origin !== location.origin) return;
    const message = event.data;
    if (message?.type === "ion-mill:close") closeCutaway();
    if (message?.type === "ion-mill:resize" && Number.isFinite(message.height)) {
      frame.style.height = `${Math.max(300, Math.min(650, message.height))}px`;
    }
  });
  window.addEventListener("pagehide", (event) => {
    if (event.persisted) document.body.style.visibility = "hidden";
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });

  start();
})();
