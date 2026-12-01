(() => {
  const messages = {
    ko: {
      overview: "현황", equipment: "설비", work: "정비 업무", workLink: "정비 업무 보기",
      operationsHome: "결재와 운영 현황", maintenanceHome: "오늘의 업무",
      operationsEquipment: "설비 현황", maintenanceEquipment: "설비 목록 및 진단",
      review: "검토 필요", pending: "결재 대기", rejected: "반려",
      approved: "승인 · 정비 예정", completed: "정비 완료", returned: "가동 복귀",
      overdue: "검토 기한 초과", scheduled14: "14일 내 확정 정비", scheduled7: "7일 내 확정 정비",
      affected: "이상 감지 모듈", handover: "가동 복귀 확인 대기",
      urgent: "지금 처리할 설비", decisions: "검토할 요청", schedule: "확정 정비 일정",
      returns: "가동 복귀 확인", latest: "최근 이상 알림", returnedReasons: "반려 사유",
      plan: "정비 계획 · 결재", all: "전체", mine: "처리할 작업", closed: "가동 복귀",
      due: "검토 기한", scheduled: "정비 예정일", owner: "담당 계정", pressure: "경보 확률",
      details: "설비 상세 보기", history: "처리 이력", noHistory: "처리 이력이 없습니다.",
      today: "오늘", localTime: "한국 시간", none: "해당 항목이 없습니다.", emptySelection: "작업을 선택하면 상세가 표시됩니다.",
      loading: "정비 업무 데이터를 불러오는 중입니다.", loadError: "정비 업무 데이터를 불러오지 못했습니다.",
      note: "작업 내용", decisionNote: "검토 의견 (반려 시 필수)", optionalNote: "확인 메모 (선택)",
      submit: "결재 요청", approve: "승인", reject: "반려", complete: "정비 완료", restore: "가동 복귀 확인",
      saved: "처리 결과를 저장했습니다.", saveError: "처리 결과를 저장하지 못했습니다.",
      state_changed: "다른 변경이 반영됐습니다. 화면을 새로고침해 최신 상태를 확인하세요.",
      note_required: "작업 내용이나 반려 사유를 입력하세요.", schedule_required: "오늘 이후의 정비 예정일을 선택하세요.",
      invalid_role: "이 작업을 처리할 권한이 없습니다.", not_assigned: "담당 계정만 이 작업을 처리할 수 있습니다.",
      faults: { "low-pressure": "냉각 압력 저하", "high-pressure": "냉각 압력 상승", "helium-leak": "헬륨 누설 의심", "cooling-loss": "냉각 손실 위험" },
      parts: { "low-pressure": "압력 센서", "high-pressure": "냉각 펌프", "helium-leak": "밀봉 링", "cooling-loss": "냉각 계통" },
      part: "추정 원인 부위", requestNotes: "요청한 조치",
      suggested: { "low-pressure": "냉각 회로의 압력 센서를 점검합니다.", "high-pressure": "냉각 펌프와 냉각 회로를 점검합니다.", "helium-leak": "웨이퍼 냉각 회로의 밀봉 링을 점검합니다.", "cooling-loss": "냉각 계통을 점검합니다." },
    },
    en: {
      overview: "Overview", equipment: "Equipment", work: "Maintenance Work", workLink: "View maintenance work",
      operationsHome: "Approvals and Operations", maintenanceHome: "Today's Work",
      operationsEquipment: "Equipment Status", maintenanceEquipment: "Equipment and Diagnosis",
      review: "Needs Review", pending: "Awaiting Approval", rejected: "Returned for Revision",
      approved: "Approved · Scheduled", completed: "Maintenance Complete", returned: "Back in Service",
      overdue: "Overdue Reviews", scheduled14: "Scheduled in 14 Days", scheduled7: "Scheduled in 7 Days",
      affected: "Modules with Alerts", handover: "Awaiting Return to Service",
      urgent: "Equipment Needing Action", decisions: "Requests to Review", schedule: "Confirmed Schedule",
      returns: "Return to Service", latest: "Recent Equipment Alerts", returnedReasons: "Rejection Reasons",
      plan: "Maintenance Plans and Approvals", all: "All", mine: "Needs My Action", closed: "Closed",
      due: "Review Due", scheduled: "Maintenance Date", owner: "Assigned Account", pressure: "Alarm Probability",
      details: "View equipment", history: "Work History", noHistory: "No history yet.",
      today: "Today", localTime: "Korea time", none: "No matching items.", emptySelection: "Select a work order to see its details.",
      loading: "Loading maintenance work.", loadError: "Could not load maintenance work.",
      note: "Work notes", decisionNote: "Review notes (required to reject)", optionalNote: "Confirmation note (optional)",
      submit: "Request Approval", approve: "Approve", reject: "Reject", complete: "Complete Maintenance", restore: "Confirm Return to Service",
      saved: "Change saved.", saveError: "Could not save the change.",
      state_changed: "This order was updated. Refresh the page to see the current state.",
      note_required: "Enter work notes or a reason for rejection.", schedule_required: "Choose a maintenance date on or after today.",
      invalid_role: "Your role cannot perform this action.", not_assigned: "The assigned account must perform this action.",
      faults: { "low-pressure": "Low cooling pressure", "high-pressure": "High cooling pressure", "helium-leak": "Suspected helium leak", "cooling-loss": "Cooling loss risk" },
      parts: { "low-pressure": "Pressure sensor", "high-pressure": "Cooling pump", "helium-leak": "Sealing ring", "cooling-loss": "Cooling system" },
      part: "Likely Cause", requestNotes: "Requested Work",
      suggested: { "low-pressure": "Inspect the cooling circuit pressure sensor.", "high-pressure": "Inspect the cooling pump and circuit.", "helium-leak": "Inspect the wafer cooling circuit sealing ring.", "cooling-loss": "Inspect the cooling system." },
    },
  };

  const root = document.getElementById("workspace-content");
  const view = document.documentElement.dataset.workspaceView;
  const maintenance = document.body.dataset.workspaceRole === "maintenance";
  const params = new URLSearchParams(location.search);
  const filters = ["all", "mine", "pending", "rejected", "approved", "completed", "closed"];
  let filter = filters.includes(params.get("filter")) ? params.get("filter") : "all";
  let selectedId = params.get("module");
  let state;
  let loadFailed = false;
  let saving = false;
  let statusMessage = "";

  const labels = () => messages[wafersLab.language()];
  const t = key => labels()[key] ?? labels().saveError;
  const html = value => String(value ?? "").replace(/[&<>"']/g, character => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]
  ));
  const linkToEquipment = id => `/equipment?module=${encodeURIComponent(id)}`;
  const linkToWork = (id, group = "all") => {
    const query = new URLSearchParams();
    if (id) query.set("module", id);
    if (group !== "all") query.set("filter", group);
    return query.size ? `/maintenance-work?${query}` : "/maintenance-work";
  };
  const badge = order => `<span class="ws-pill" data-ws-tone="${html(order.status)}">${t(order.status)}</span>`;
  const empty = () => `<p class="ws-empty">${t("none")}</p>`;

  function calendarDate(offset) {
    const date = new Date(`${state.today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  }

  function updateHeadings() {
    const heading = ({
      overview: maintenance ? "maintenanceHome" : "operationsHome",
      equipment: maintenance ? "maintenanceEquipment" : "operationsEquipment",
      work: "work",
    })[view];
    document.querySelector("[data-workspace-title]").textContent = t(heading);
    document.title = `WAFERS — ${t(heading)}`;
    document.querySelectorAll("[data-workspace-label]").forEach(element => {
      element.textContent = t(element.dataset.workspaceLabel);
    });
    document.querySelectorAll("[data-workspace-link]").forEach(element => {
      if (element.dataset.workspaceLink === view) element.setAttribute("aria-current", "page");
    });
    document.querySelector("[data-equipment-work]").textContent = t("workLink");
  }

  function activeForRole(order) {
    if (maintenance) return order.owner === state.account && ["review", "rejected", "approved"].includes(order.status);
    return ["pending", "completed"].includes(order.status);
  }

  function row(order, active = false, clickable = false, scheduled = false) {
    return `<a class="ws-row" data-ws-tone="${html(order.severity)}" href="${html(linkToWork(order.module_id, clickable ? filter : "all"))}"${active ? ' aria-current="true"' : ""}${clickable ? ` data-ws-select="${html(order.module_id)}"` : ""}>
      <span><strong class="ws-id">${html(order.module_id)}</strong> · ${labels().faults[order.fault]}
        <span class="ws-muted">${t(scheduled ? "scheduled" : "due")} ${html(scheduled ? order.scheduled_on : order.due_on)}</span>
      </span>${badge(order)}</a>`;
  }

  function rows(orders, scheduled = false) {
    return orders.length ? `<ul class="ws-list">${orders.map(order => `<li>${row(order, false, false, scheduled)}</li>`).join("")}</ul>` : empty();
  }

  function panel(title, content) {
    return `<section class="ws-panel"><h2>${t(title)}</h2>${content}</section>`;
  }

  function calendar(orders) {
    return `<ol class="ws-calendar">${Array.from({ length: 14 }, (_, offset) => {
      const date = calendarDate(offset);
      const matches = orders.filter(order => order.scheduled_on === date);
      const text = offset === 0 ? t("today") : date.slice(5).replace("-", "/");
      return `<li ${offset === 0 ? "data-today" : ""}><time datetime="${date}">${text}</time>
        ${matches.map(order => `<a href="${linkToWork(order.module_id)}">${html(order.module_id)}</a>`).join("")}</li>`;
    }).join("")}</ol>`;
  }

  function overview() {
    const orders = state.orders;
    const scheduled = orders.filter(order => order.status === "approved" && order.scheduled_on >= state.today);
    const within = days => scheduled.filter(order => order.scheduled_on <= calendarDate(days - 1));
    const pending = orders.filter(order => order.status === "pending");
    const rejected = orders.filter(order => order.status === "rejected");
    const completed = orders.filter(order => order.status === "completed");
    const overdue = orders.filter(order => order.status === "review" && order.due_on < state.today);
    const kpis = maintenance
      ? [
        ["overdue", overdue.length, "danger", linkToWork(null, "mine")],
        ["rejected", rejected.length, "rejected", linkToWork(null, "rejected")],
        ["scheduled14", within(14).length, "approved", linkToWork(null, "approved")],
        ["pending", pending.length, "pending", linkToWork(null, "pending")],
      ]
      : [
        ["pending", pending.length, "pending", linkToWork(null, "pending")],
        ["affected", state.alerts.length, "danger", "/equipment"],
        ["scheduled7", within(7).length, "approved", linkToWork(null, "approved")],
        ["handover", completed.length, "completed", linkToWork(null, "completed")],
      ];
    const cards = `<div class="ws-kpis">${kpis.map(([key, count, tone, href]) =>
      `<a class="ws-card" data-ws-tone="${tone}" href="${html(href)}"><span class="ws-muted">${t(key)}</span><strong>${count}</strong></a>`
    ).join("")}</div>`;

    if (!maintenance) {
      return cards + `<div class="ws-split">${panel("decisions", rows(pending))}
        <div class="ws-stack">${panel("returns", rows(completed))}${panel("schedule", rows(within(7), true))}</div></div>`;
    }
    const reasons = rejected.map(order => {
      const latest = state.history.find(item => item.module_id === order.module_id && item.action === "reject");
      return `<li class="ws-row" data-ws-tone="rejected"><span><a class="ws-id" href="${linkToWork(order.module_id)}">${html(order.module_id)}</a>
        <span class="ws-muted">${html(latest?.note)}</span></span></li>`;
    });
    const alerts = state.alerts.map(alert => `<li><a class="ws-row" data-ws-tone="${html(alert.severity)}" href="${linkToEquipment(alert.module_id)}">
      <span><strong class="ws-id">${html(alert.module_id)}</strong> · ${labels().faults[alert.fault]}</span>
      <time class="ws-muted">${html(alert.time)}</time></a></li>`);
    return cards + `<div class="ws-split"><div class="ws-stack">${panel("urgent", rows(orders.filter(activeForRole)))}
      ${panel("returnedReasons", reasons.length ? `<ul class="ws-list">${reasons.join("")}</ul>` : empty())}</div>
      <div class="ws-stack">${panel("schedule", calendar(within(14)))}
      ${panel("latest", `<ul class="ws-list">${alerts.join("")}</ul>`)}</div></div>`;
  }

  function workForm(order) {
    if (!activeForRole(order)) return "";
    const actions = {
      review: ["submit"], rejected: ["submit"], approved: ["complete"],
      pending: ["approve", "reject"], completed: ["restore"],
    }[order.status];
    const submission = actions.includes("submit");
    const dateField = submission ? `<label>${t("scheduled")}<input type="date" name="schedule" min="${state.today}" value="${html(order.scheduled_on >= state.today ? order.scheduled_on : state.today)}" required></label>` : "";
    const label = order.status === "pending" ? "decisionNote" : order.status === "completed" ? "optionalNote" : "note";
    return `<form class="ws-form" data-ws-form>
      ${dateField}
      <label>${t(label)}<textarea name="note" maxlength="600" rows="3"${label === "note" ? " required" : ""}></textarea></label>
      <div class="ws-actions">${actions.map((action, index) => `<button class="ws-button" type="submit" value="${action}" ${index === 0 ? "data-primary" : ""}>${t(action)}</button>`).join("")}</div>
    </form>`;
  }

  function orderDetail(order) {
    if (!order) return `<aside class="ws-panel ws-empty">${t("emptySelection")}</aside>`;
    const log = state.history.filter(event => event.module_id === order.module_id);
    // 실데이터: 원인 부위·권장 조치는 경보 TreeSHAP 상위 위험 요인 (order.top_subsystem / top_action)
    const requestNote = log.find(event => event.action === "submit")?.note ?? order.top_action ?? labels().suggested[order.fault];
    const lastRejection = order.status === "rejected" ? log.find(event => event.action === "reject") : null;
    const pressure = order.alarm_prob != null
      ? `${(order.alarm_prob * 100).toFixed(1)}%${order.threshold_used != null ? ` / ${(order.threshold_used * 100).toFixed(1)}%` : ""}`
      : order.pressure == null ? "–" : `${order.pressure.toFixed(2).replace("-", "−")} σ`;
    const history = log.map(event => `<li><strong>${t(event.action)}</strong>
      <span class="ws-muted"> · ${html(event.actor)} · ${html(event.at.slice(0, 16).replace("T", " "))}</span>
      ${event.note ? `<p>${html(event.note)}</p>` : ""}</li>`);
    return `<article class="ws-panel" aria-labelledby="ws-detail-heading">
      <header class="ws-panel-head"><h2 id="ws-detail-heading" tabindex="-1"><span class="ws-id">${html(order.module_id)}</span> · ${labels().faults[order.fault]}</h2>${badge(order)}</header>
      <dl class="ws-reading">
        <div><dt class="ws-muted">${t("pressure")}</dt><dd><strong data-ws-tone="${html(order.severity)}">${pressure}</strong></dd></div>
        <div><dt class="ws-muted">${t("part")}</dt><dd>${html(order.top_subsystem ?? labels().parts[order.fault])}</dd></div>
        <div><dt class="ws-muted">${t("owner")}</dt><dd>${html(order.owner)}</dd></div>
        <div><dt class="ws-muted">${t("scheduled")}</dt><dd>${html(order.scheduled_on ?? "–")}</dd></div>
      </dl>
      <div class="ws-notice"><h3>${t("requestNotes")}</h3><p>${html(requestNote)}</p></div>
      <div class="ws-actions"><a class="ws-button" href="${linkToEquipment(order.module_id)}">${t("details")}</a></div>
      ${lastRejection ? `<div class="ws-notice" data-ws-tone="rejected"><h3>${t("returnedReasons")}</h3><p>${html(lastRejection.note)}</p></div>` : ""}
      ${workForm(order)}
      <p id="ws-action-feedback" role="status" class="ws-muted">${statusMessage ? t(statusMessage) : ""}</p>
      <h3>${t("history")}</h3>
      ${history.length ? `<ol class="ws-history">${history.join("")}</ol>` : `<p class="ws-muted">${t("noHistory")}</p>`}
    </article>`;
  }

  function showWork() {
    const orders = state.orders.filter(order => {
      if (filter === "all") return true;
      if (filter === "mine") return activeForRole(order);
      if (filter === "closed") return order.status === "returned";
      return order.status === filter;
    });
    const selected = orders.find(order => order.module_id === selectedId) ?? orders[0];
    selectedId = selected?.module_id;
    const tabs = filters.map(key => `<button type="button" class="ws-button" data-ws-filter="${key}" aria-pressed="${key === filter}">${t(key)}</button>`);
    return `<div class="ws-split">
      <section class="ws-panel"><div class="ws-panel-head"><h2>${t("plan")}</h2><span class="ws-muted">${state.today} · ${t("localTime")}</span></div>
      <div class="ws-filters">${tabs.join("")}</div>
      ${orders.length ? `<ul class="ws-list">${orders.map(order => `<li>${row(order, order === selected, true)}</li>`).join("")}</ul>` : empty()}</section>
      ${orderDetail(selected)}</div>`;
  }

  function render() {
    updateHeadings();
    if (view === "equipment") return;
    root.innerHTML = state
      ? (view === "overview" ? overview() : showWork())
      : `<p class="ws-panel" role="status">${t(loadFailed ? "loadError" : "loading")}</p>`;
  }

  function feedback(message) {
    const output = document.getElementById("ws-action-feedback");
    if (output) output.textContent = t(message);
  }

  async function load() {
    try {
      const response = await fetch("/api/work-orders", { cache: "no-store" });
      if (response.status === 401) return location.replace("/login");
      if (!response.ok) throw new Error("Work data unavailable");
      state = await response.json();
    } catch {
      loadFailed = true;
    }
    render();
  }

  root.addEventListener("click", event => {
    const button = event.target.closest("[data-ws-filter]");
    const entry = event.target.closest("[data-ws-select]");
    if (saving || (!button && !entry)) return;
    if (entry && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
    event.preventDefault();
    statusMessage = "";
    if (button) filter = button.dataset.wsFilter;
    if (entry) selectedId = entry.dataset.wsSelect;
    render();
    history.replaceState(null, "", linkToWork(selectedId, filter));
    if (button) root.querySelector(`[data-ws-filter="${filter}"]`).focus();
    if (entry) document.getElementById("ws-detail-heading")?.focus();
  });

  root.addEventListener("submit", async event => {
    if (!event.target.matches("[data-ws-form]")) return;
    event.preventDefault();
    if (saving || !event.submitter) return;
    const form = event.target;
    const order = state.orders.find(item => item.module_id === selectedId);
    const action = event.submitter.value;
    const fields = new FormData(form);
    const note = fields.get("note").trim();
    if (action === "reject" && !note) {
      feedback("note_required");
      form.elements.note.focus();
      return;
    }
    const buttons = form.querySelectorAll("button");
    saving = true;
    buttons.forEach(button => { button.disabled = true; });
    try {
      const response = await fetch(`/api/work-orders/${encodeURIComponent(order.module_id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Workflow-Token": state.token },
        body: JSON.stringify({ action, version: order.version, note, scheduled_on: fields.get("schedule") || null }),
      });
      if (response.status === 401) return location.replace("/login");
      const data = await response.json();
      if (!response.ok) return feedback(typeof data.detail === "string" ? data.detail : "saveError");
      state = data;
      filter = "all";
      statusMessage = "saved";
      render();
      history.replaceState(null, "", linkToWork(selectedId));
      document.getElementById("ws-detail-heading")?.focus();
    } catch {
      feedback("saveError");
    } finally {
      saving = false;
      buttons.forEach(button => { button.disabled = false; });
    }
  });

  document.addEventListener("workspace-language", render);
  if (!maintenance) document.addEventListener("dashboardlanguagechange", updateHeadings);
  render();
  if (view !== "equipment") load();
})();
