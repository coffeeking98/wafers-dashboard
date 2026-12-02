// 정비 기록 패널 (운영·정비 설비 화면 공용): 선택한 장비의 "몇 시 정비 출발 / 몇 시 조치 완료" 기록을
// 저장·수정·삭제한다. 데이터: 대시보드 서버 /api/maintenance-logs → core → DB(maintenance_logs).
(() => {
  const TYPES = [
    ["depart", "정비 출발"],
    ["arrive", "현장 도착"],
    ["inspect", "점검·조치 중"],
    ["done", "조치 완료"],
    ["other", "기타"],
  ];
  const TYPE_TEXT = Object.fromEntries(TYPES);
  const AUTHOR_NAMES = new Map([
  ["asdf", "운영 책임자"],
  ["lab-maintenance", "설비 책임자"],
]);
  const TYPE_COLOR = { depart: "#60a5fa", arrive: "#a78bfa", inspect: "#f59e0b", done: "#22c55e", other: "#94a3b8" };

  const style = document.createElement("style");
  style.textContent = `
    .ml-panel{display:grid;gap:12px;margin-top:16px;padding:16px;border:1px solid rgb(127 127 127 / .35);border-radius:10px}
    .ml-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap}
    .ml-head h2{margin:0;font-size:1.05rem}
    .ml-head small{opacity:.7}
    .ml-form{display:grid;grid-template-columns:minmax(170px,auto) minmax(120px,auto) 1fr auto;gap:8px;align-items:center}
    .ml-form input,.ml-form select,.ml-form button,.ml-row button{font:inherit;color:inherit;background:transparent;
      border:1px solid rgb(127 127 127 / .45);border-radius:6px;padding:6px 10px}
    .ml-form select option {
      color: rgb(var(--c-on-surface));
      background-color: rgb(var(--c-panel));
      }
    .ml-form [data-ml-save]{border-color:rgb(var(--c-primary));color:rgb(var(--c-primary));font-weight:700;cursor:pointer}
    .ml-form [data-ml-cancel]{cursor:pointer}
    .ml-list{list-style:none;margin:0;padding:0;display:grid;gap:6px}
    .ml-row{display:grid;grid-template-columns:150px 110px 1fr auto;gap:10px;align-items:center;padding:8px 10px;
      border-radius:6px;background:rgb(127 127 127 / .08)}
    .ml-row time{font-variant-numeric:tabular-nums;font-weight:700}
    .ml-type{font-weight:700}
    .ml-meta{font-size:.8em;opacity:.65}
    .ml-row button{cursor:pointer;padding:3px 8px;margin-left:4px}
    .ml-empty,.ml-msg{opacity:.7;margin:0}
    .ml-msg[data-error]{color:#ef4444;opacity:1}
    @media (max-width:760px){.ml-form,.ml-row{grid-template-columns:1fr}}
  `;
  document.head.append(style);

  const pad = (n) => String(n).padStart(2, "0");
  const toLocalInput = (date) =>
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const display = (iso) => {
    const d = new Date(iso);
    return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const escapeHtml = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  function mount(container, { readOnly = false } = {}) {
    const panel = document.createElement("section");
    panel.className = "ml-panel";
    panel.setAttribute("aria-labelledby", "ml-title");
    panel.innerHTML = `
      <header class="ml-head">
        <h2 id="ml-title">정비 기록</h2>
        <small data-ml-hint>장비를 선택하면 기록을 남길 수 있어요</small>
      </header>
      <form class="ml-form" data-ml-form>
        <input type="datetime-local" name="logged_at" required aria-label="시간">
        <select name="log_type" aria-label="구분">${TYPES.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select>
        <input type="text" name="content" maxlength="1000" placeholder="내용 (예: 냉각수 유량 제어기 점검 후 재가동)" aria-label="내용">
        <span><button type="submit" data-ml-save>저장</button> <button type="button" data-ml-cancel hidden>취소</button></span>
      </form>
      <p class="ml-msg" data-ml-msg role="status"></p>
      <ol class="ml-list" data-ml-list></ol>`;
    container.append(panel);

    const $ = (s) => panel.querySelector(s);
    const form = $("[data-ml-form]");
    const list = $("[data-ml-list]");
    const msg = $("[data-ml-msg]");
    const save = $("[data-ml-save]");
    const cancel = $("[data-ml-cancel]");
    form.hidden = readOnly;
    let tool = null;
    let alarmId = null;
    let token = "";
    let logs = [];
    let editing = null;
    let busy = false;

    const say = (text, error = false) => {
      msg.textContent = text;
      if (error) msg.dataset.error = ""; else delete msg.dataset.error;
    };

    function resetForm() {
      editing = null;
      form.reset();
      form.elements.logged_at.value = toLocalInput(new Date());
      save.textContent = "저장";
      cancel.hidden = true;
    }

    function render() {
      $("#ml-title").textContent = tool ? `정비 기록 · ${tool}` : "정비 기록";
      $("[data-ml-hint]").textContent = readOnly
        ? "선택한 장비의 정비 기록을 확인할 수 있어요"
        : tool ? "시간·구분·내용을 적고 저장하세요" : "장비를 선택하면 기록을 남길 수 있어요";
      form.querySelectorAll("input,select,button").forEach((el) => { el.disabled = !tool || busy; });
      if (!logs.length) {
        list.innerHTML = `<li class="ml-empty">${tool ? "아직 기록이 없어요." : ""}</li>`;
        return;
      }
      list.innerHTML = logs.map((log) => `
        <li class="ml-row" data-id="${log.log_id}">
          <time datetime="${escapeHtml(log.logged_at)}">${display(log.logged_at)}</time>
          <span class="ml-type" style="color:${TYPE_COLOR[log.log_type]}">${TYPE_TEXT[log.log_type] ?? log.log_type}</span>
          <span>${escapeHtml(log.content) || "—"} <span class="ml-meta">· ${escapeHtml(AUTHOR_NAMES.get(log.author) ?? log.author)}${log.updated_at !== log.created_at ? " · 수정됨" : ""}</span></span>
          ${readOnly ? "" : `<span><button type="button" data-ml-edit="${log.log_id}">수정</button><button type="button" data-ml-delete="${log.log_id}">삭제</button></span>`}
        </li>`).join("");
    }

    async function load() {
      if (!tool) { logs = []; render(); return; }
      const current = tool;
      try {
        const response = await fetch(`/api/maintenance-logs?tool_id=${encodeURIComponent(current)}`, { cache: "no-store" });
        if (response.status === 401) return location.replace("/login");
        if (!response.ok) throw new Error("load failed");
        const data = await response.json();
        if (current !== tool) return;
        logs = data.logs;
        token = data.token;
      } catch {
        logs = [];
        say("정비 기록을 불러오지 못했어요.", true);
      }
      render();
    }

    async function send(method, url, body) {
      busy = true;
      render();
      try {
        const response = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json", "X-Workflow-Token": token },
          body: body ? JSON.stringify(body) : undefined,
        });
        if (response.status === 401) { location.replace("/login"); return false; }
        if (!response.ok) throw new Error(String(response.status));
        return true;
      } catch {
        say("저장하지 못했어요. 다시 시도해 주세요.", true);
        return false;
      } finally {
        busy = false;
      }
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!tool || busy) return;
      const fields = new FormData(form);
      const body = {
        tool_id: tool,
        alarm_id: alarmId,
        logged_at: new Date(fields.get("logged_at")).toISOString(),
        log_type: fields.get("log_type"),
        content: String(fields.get("content") ?? "").trim(),
      };
      const ok = editing
        ? await send("PUT", `/api/maintenance-logs/${editing}`, body)
        : await send("POST", "/api/maintenance-logs", body);
      if (ok) {
        say(editing ? "수정했어요." : "저장했어요.");
        resetForm();
        await load();
      } else {
        render();
      }
    });

    cancel.addEventListener("click", () => { resetForm(); say(""); render(); });

    list.addEventListener("click", async (event) => {
      const editId = event.target.closest("[data-ml-edit]")?.dataset.mlEdit;
      const deleteId = event.target.closest("[data-ml-delete]")?.dataset.mlDelete;
      if (editId) {
        const log = logs.find((l) => String(l.log_id) === editId);
        if (!log) return;
        editing = log.log_id;
        form.elements.logged_at.value = toLocalInput(new Date(log.logged_at));
        form.elements.log_type.value = log.log_type;
        form.elements.content.value = log.content;
        save.textContent = "수정 저장";
        cancel.hidden = false;
        form.elements.content.focus();
        say("수정할 내용을 고친 뒤 '수정 저장'을 누르세요.");
      }
      if (deleteId) {
        const log = logs.find((l) => String(l.log_id) === deleteId);
        if (!log || !confirm(`${display(log.logged_at)} ${TYPE_TEXT[log.log_type]} 기록을 삭제할까요?`)) return;
        if (await send("DELETE", `/api/maintenance-logs/${deleteId}`)) {
          if (editing === log.log_id) resetForm();
          say("삭제했어요.");
          await load();
        } else {
          render();
        }
      }
    });

    resetForm();
    render();

    return {
      // 선택 장비가 바뀌면 호출: setTool("09M01", alarmId)
      setTool(nextTool, nextAlarmId = null) {
        alarmId = nextAlarmId;
        if (nextTool === tool) return;
        tool = nextTool;
        resetForm();
        say("");
        load();
      },
    };
  }

  window.wafersMaintenanceLog = { mount };
})();
