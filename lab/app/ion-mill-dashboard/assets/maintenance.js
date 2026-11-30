(() => {
  const messages = {
    ko: {
      skip: "본문으로 이동", brand: "설비 정비", navigation: "정비 화면",
      demoOperator: "데모 운영자", logout: "로그아웃", queue: "점검 대기열",
      layout: "장비 배치도", operations: "운영 현황", heading: "설비·정비 대시보드",
      demo: "데모 데이터", timeWindow: "최근 24시간", theme: "화면 테마",
      themeLight: "라이트 테마", themeDark: "다크 테마",
      loading: "정비 데이터를 불러오는 중입니다.", loadError: "정비 데이터를 불러오지 못했습니다. 페이지를 새로고침해 주세요.",
      summary: "점검 요약", priority: "우선 점검", priorityHint: "임계값 이탈",
      watch: "관찰 강화", watchHint: "추이 관찰 필요", progress: "조치 중",
      progressHint: "정비 진행 중", hold: "판단 보류", holdHint: "계측 데이터 부족",
      waiting: "조치 대기", workspace: "점검 목록과 장비 배치도", views: "설비 보기",
      search: "설비 또는 모듈 ID 검색", filters: "점검 상태 필터", all: "전체",
      mapScroll: "설비 배치도 스크롤 영역", legend: "장비 상태 범례", normal: "정상",
      pressure: "냉각 압력 편차", trend: "최근 24시간 압력 추이", normalRange: "정상 범위",
      watchLimit: "관찰 임계값", priorityLimit: "점검 임계값",
      component: "점검 대상", openCutaway: "절개도 열기", cutaway: "이온 밀 챔버 절개도", close: "닫기",
      aisle: "이온 밀 공정 통로", now: "현재", empty: "조건에 맞는 모듈이 없습니다.",
      detected: "감지", risk: "위험 점수",
      queueCount: (shown, total) => `점검 대상 모듈 ${shown} / ${total}개`,
      mapCount: (tools, modules) => `설비 ${tools}대 · 모듈 ${modules}개 · 숫자는 데모 위험 점수(0–1)`,
      chartDescription: (id, pressure) => `${id} 최근 24시간 냉각 압력 추이, 현재 ${pressure} 시그마`,
      issues: { normal: "냉각 압력 정상", hold: "냉각 압력 데이터 부족", "low-pressure": "냉각 압력 저하", "high-pressure": "냉각 압력 상승", "helium-leak": "헬륨 누설 의심" },
      notes: {
        normal: "현재 냉각 압력이 같은 레시피·스텝의 정상 범위에 있습니다.",
        hold: "냉각 압력 표본이 부족합니다. 센서 데이터 수집 상태를 확인하세요.",
        "low-pressure": "냉각 압력이 하한 점검 임계값을 벗어났습니다. 냉각 회로의 압력 센서를 우선 확인하세요.",
        "high-pressure": "냉각 압력이 상한 관찰 임계값을 넘었습니다. 추이를 관찰하고 냉각 펌프를 확인하세요.",
        "helium-leak": "냉각 압력은 정상 범위입니다. 헬륨 누설 의심 신호가 발생해 밀봉 링을 확인해야 합니다.",
      },
      components: { "low-pressure": "압력 센서", "high-pressure": "냉각 펌프", "helium-leak": "밀봉 링" },
    },
    en: {
      skip: "Skip to content", brand: "Equipment Maintenance", navigation: "Maintenance navigation",
      demoOperator: "Demo operator", logout: "Log out", queue: "Inspection Queue",
      layout: "Equipment Layout", operations: "Operations Overview", heading: "Equipment Maintenance",
      demo: "Demo data", timeWindow: "Last 24 hours", theme: "Display theme",
      themeLight: "Light theme", themeDark: "Dark theme",
      loading: "Loading maintenance data.", loadError: "Maintenance data could not be loaded. Refresh the page to try again.",
      summary: "Inspection summary", priority: "Priority", priorityHint: "Inspection threshold crossed",
      watch: "Watch", watchHint: "Trend monitoring needed", progress: "In Progress",
      progressHint: "Maintenance underway", hold: "On Hold", holdHint: "Insufficient sensor data",
      waiting: "Awaiting action", workspace: "Inspection queue and equipment layout", views: "Equipment views",
      search: "Search tool or module ID", filters: "Filter by inspection status", all: "All",
      mapScroll: "Scrollable equipment map", legend: "Equipment status key", normal: "Normal",
      pressure: "Cooling pressure deviation", trend: "24-hour pressure trend", normalRange: "Normal range",
      watchLimit: "Watch threshold", priorityLimit: "Inspection threshold",
      component: "Component to inspect", openCutaway: "Open cutaway", cutaway: "Ion Mill Chamber Cutaway", close: "Close",
      aisle: "Ion mill bay aisle", now: "Now", empty: "No modules match these filters.",
      detected: "Detected", risk: "Risk score",
      queueCount: (shown, total) => `${shown} of ${total} modules in queue`,
      mapCount: (tools, modules) => `${tools} tools · ${modules} modules · Numbers show demo risk scores (0–1)`,
      chartDescription: (id, pressure) => `${id} cooling pressure over the last 24 hours, currently ${pressure} sigma`,
      issues: { normal: "Cooling pressure normal", hold: "Insufficient pressure data", "low-pressure": "Low cooling pressure", "high-pressure": "High cooling pressure", "helium-leak": "Suspected helium leak" },
      notes: {
        normal: "Cooling pressure is within the normal range for this recipe and step.",
        hold: "Cooling pressure samples are missing. Check sensor data collection.",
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
  const sidebarViews = document.querySelectorAll("[data-sidebar-view]");
  const filters = document.querySelectorAll("[data-filter]");
  const themeButtons = document.querySelectorAll("[data-theme-choice]");
  const statusOrder = { priority: 0, watch: 1, hold: 2 };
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
      const matchesFilter = filter === "all" || (filter === "progress" ? record.work === filter : record.status === filter);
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
      for (const status of [record.status, record.work].filter(Boolean)) {
        const badge = document.createElement("span");
        badge.className = "status-badge";
        badge.dataset.tone = status;
        badge.textContent = copy(status);
        badges.append(badge);
      }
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

  function renderChart(record) {
    const chart = byId("pressure-chart");
    const { normal, watch, priority } = demoPressureLimits;
    const upper = record.fault === "high-pressure";
    const sign = upper ? 1 : -1;
    const lowerBound = upper ? -1 : -3;
    const upperBound = upper ? 3 : 1;
    const left = 33;
    const right = 456;
    const top = 14;
    const bottom = 161;
    const y = (value) => bottom - (value - lowerBound) / (upperBound - lowerBound) * (bottom - top);
    const x = (fraction) => left + fraction * (right - left);
    const line = (value, className) => `<line class="${className}" x1="${left}" x2="${right}" y1="${y(value)}" y2="${y(value)}"/>`;
    const ticks = Array.from({ length: 5 }, (_, index) => {
      const value = upperBound - index;
      return `${line(value, "grid-line")}<text x="23" y="${y(value) + 4}" text-anchor="end">${value}</text>`;
    });
    const times = ["−24 h", "−18 h", "−12 h", "−6 h", copy("now")];
    const timesMarkup = times.map((label, index) => {
      const anchor = index === 0 ? "start" : index === times.length - 1 ? "end" : "middle";
      return `<text x="${x(index / (times.length - 1))}" y="187" text-anchor="${anchor}">${label}</text>`;
    });
    const points = record.series.map((value, index) => {
      return `${x(index / (record.series.length - 1)).toFixed(1)},${y(value).toFixed(1)}`;
    }).join(" ");
    chart.innerHTML = `
      <rect class="normal-band" x="${left}" y="${y(normal)}" width="${right - left}" height="${y(-normal) - y(normal)}"/>
      ${ticks.join("")}
      ${line(watch * sign, "watch-line")}
      ${line(priority * sign, "priority-line")}
      <polyline class="trend-line" points="${points}"/>
      <circle class="trend-end" cx="${right}" cy="${y(record.pressure)}" r="4"/>
      ${timesMarkup.join("")}`;
    chart.setAttribute("aria-label", copy("chartDescription")(record.id, pressureText(record.pressure)));
    byId("watch-value").textContent = `${pressureText(watch * sign)} σ`;
    byId("priority-value").textContent = `${pressureText(priority * sign)} σ`;
  }

  function renderDetails() {
    const record = selected;
    const key = recordKey(record);
    const severity = byId("severity-badge");
    const work = byId("work-badge");
    const hasReading = Number.isFinite(record.pressure);
    const component = copy("components")[record.fault];

    byId("module-heading").textContent = record.id;
    severity.dataset.tone = record.status;
    severity.textContent = copy(record.status);
    work.hidden = !record.work;
    work.dataset.tone = record.work ?? "";
    work.textContent = copy(record.work) ?? "";
    byId("module-issue").textContent = copy("issues")[key];
    byId("pressure-reading").dataset.tone = record.status;
    byId("pressure-value").textContent = hasReading ? pressureText(record.pressure) : "–";
    byId("pressure-unit").hidden = !hasReading;
    byId("maintenance-graph").hidden = !hasReading;
    if (hasReading) renderChart(record);
    byId("module-note").textContent = copy("notes")[key];
    byId("inspection-component").hidden = !component;
    byId("component-value").textContent = component ?? "";
  }

  function setView(view) {
    tabs.forEach((tab) => {
      const active = tab.dataset.view === view;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      byId(tab.getAttribute("aria-controls")).hidden = !active;
    });
    sidebarViews.forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.sidebarView === view));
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

  async function start() {
    const feedback = byId("data-feedback");
    try {
      const response = await fetch("/api/demo-layout", { cache: "no-store" });
      if (response.status === 401) {
        location.replace("/login");
        return;
      }
      if (!response.ok) throw new Error("Demo fleet unavailable");
      const fleet = await response.json();
      records = buildDemoModules(fleet);
      queueRecords = records.filter((record) => record.status !== "normal").sort((a, b) => (
        statusOrder[a.status] - statusOrder[b.status] || (b.detectedAt ?? "").localeCompare(a.detectedAt ?? "")
      ));
      selected = records.find((record) => record.id === "04M02") ?? queueRecords[0] ?? records[0];
      const counts = { ...fleet.counts, progress: records.filter((record) => record.work === "progress").length };
      document.querySelectorAll("[data-count]").forEach((element) => {
        element.textContent = counts[element.dataset.count];
      });
      renderQueue();
      renderMap();
      renderDetails();
      feedback.hidden = true;
      byId("maintenance-summary").hidden = false;
      byId("maintenance-workspace").hidden = false;
    } catch {
      feedback.dataset.copy = "loadError";
      feedback.dataset.error = "";
      feedback.textContent = copy("loadError");
    }
  }

  applyLanguage();
  applyTheme(document.documentElement.dataset.theme);
  byId("maintenance-language").addEventListener("click", () => {
    language = language === "ko" ? "en" : "ko";
    wafersLab.write("language", language);
    applyLanguage();
  });
  themeButtons.forEach((button) => button.addEventListener("click", () => {
    const theme = button.dataset.themeChoice;
    wafersLab.write("theme", theme);
    applyTheme(theme);
  }));
  sidebarViews.forEach((button) => button.addEventListener("click", () => setView(button.dataset.sidebarView)));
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
  document.querySelectorAll("[data-summary-filter]").forEach((button) => button.addEventListener("click", () => {
    setView("queue");
    search.value = "";
    setFilter(button.dataset.summaryFilter);
  }));
  search.addEventListener("input", renderQueue);
  queue.addEventListener("click", selectFrom);
  map.addEventListener("click", selectFrom);
  byId("open-cutaway").addEventListener("click", () => {
    const component = copy("components")[selected.fault];
    if (!component) return;
    byId("cutaway-description").textContent = `${selected.id} · ${component}`;
    frame = document.createElement("iframe");
    frame.title = copy("cutaway");
    frame.src = `./ion-mill.html?${new URLSearchParams({ embed: "1", fault: selected.fault, lang: language })}`;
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
