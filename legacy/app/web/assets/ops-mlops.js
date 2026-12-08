// 공식 운영 KPI 바 + 경량 MLOps 모델 버전·1클릭 롤백 제어 패널
// API 계약:
//   GET  /api/v1/ops/kpi
//   GET  /api/v1/models
//   POST /api/v1/models/{version}/activate
// 백엔드 엔드포인트가 아직 비활성이거나 연결되지 않은 경우 모의 폴백 상태로 안전하게 동작한다.
// 이 파일은 기존 app/ 화면용이다. 2안 분리형은 dashboard/js/mlops-panel.js를 별도로 사용한다.
(() => {
  // 기본은 같은 출처의 인증 중계다. 별도 주소가 주어지면 그 API를 사용한다.
  const API_BASE = (window.WAFERS_MLOPS_API_BASE ?? "").replace(/\/+$/, "");
  const apiUrl = (path) => `${API_BASE}${path}`;

  const TRIGGER_META = {
    unknown: { label: "미연결", code: "unknown", tone: "warning" },
    ok: { label: "정상", code: "ok", tone: "ok" },
    warning: { label: "주의", code: "warning", tone: "warning" },
    retrain_recommended: { label: "재학습 권고", code: "retrain_recommended", tone: "retrain_recommended" },
  };

  const FALLBACK_KPI = Object.freeze({
    // 고정 오프라인 기준만 남긴다. 운영 중 측정하지 못한 값은 null로 표시한다.
    model_version: "v1.0", fa_per_tool_week: 1.07,
    fresh_ratio: null, max_feature_psi: null, mtta_minutes: null,
    trigger_status: "unknown", window_label: "미연결 · 오프라인 기준선",
  });

  const FALLBACK_MODELS_INITIAL = [{
    version: "v1.0", display_name: "최종 모델 (18피처)",
    status: "active", is_active: true, fa_per_tool_week: 1.07,
    recall: 0.703, f2: 0.629, fingerprint: null, created_at: null,
    can_activate: false, can_rollback: false,
    note: "미연결 · 고정 오프라인 기준(70~100%) · 실제 활성 상태 미확인",
  }];

  const state = {
    kpiSource: "fallback",
    modelsSource: "fallback",
    kpi: { ...FALLBACK_KPI },
    models: FALLBACK_MODELS_INITIAL.map((item) => ({ ...item })),
    drawerOpen: false,
    busy: false,
    pendingTarget: null,
    workflowToken: null,
    banner: null,
    lastOpener: null,
  };

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
  ));

  const toFiniteNumber = (...candidates) => {
    for (const candidate of candidates) {
      if (candidate === null || candidate === undefined || candidate === "") continue;
      const num = Number(candidate);
      if (Number.isFinite(num)) return num;
    }
    return null;
  };

  function normalizeTrigger(raw) {
    const key = String(raw ?? "unknown").trim().toLowerCase();
    if (key === "retrain_recommended" || key === "retrain" || key === "critical") {
      return "retrain_recommended";
    }
    if (key === "warning" || key === "warn") {
      return "warning";
    }
    return key === "ok" ? "ok" : "unknown";
  }

  function normalizeKpi(payload) {
    const src = payload?.kpi ?? payload?.snapshot ?? payload ?? {};
    const freshRaw = toFiniteNumber(src.fresh_ratio, src.valid_ratio, src.freshRatio);
    const freshRatio = freshRaw === null ? null : (freshRaw > 1 ? freshRaw / 100 : freshRaw);
    return {
      model_version: String(src.model_version ?? src.active_version ?? state.kpi.model_version ?? "v1.0"),
      fa_per_tool_week: toFiniteNumber(
        src.fa_per_tool_week,
        src.weekly_fa_per_tool,
        src.fa_wk,
        src.weekly_fa,
      ),
      fresh_ratio: freshRatio,
      max_feature_psi: toFiniteNumber(src.max_feature_psi, src.max_psi, src.psi_max, src.psi),
      mtta_minutes: toFiniteNumber(src.mtta_minutes, src.mtta_min, src.mtta),
      trigger_status: normalizeTrigger(src.trigger_status ?? src.drift_trigger ?? src.status),
      window_label: src.window_end ?? src.updated_at ?? src.created_at ?? null,
    };
  }

  function normalizeModels(payload) {
    const list = Array.isArray(payload)
      ? payload
      : (payload?.models ?? payload?.versions ?? payload?.items ?? []);
    if (!Array.isArray(list) || !list.length) return null;
    const activeFromRoot = payload?.active_version ?? payload?.active ?? null;
    return list.map((item) => {
      const version = String(item.version ?? item.model_version ?? item.id ?? "unknown");
      const isActive = Boolean(
        item.is_active ?? item.active ?? (activeFromRoot !== null && version === String(activeFromRoot)),
      );
      const rawStatus = String(item.status ?? (isActive ? "active" : "archived")).toLowerCase();
      const status = isActive
        ? "active"
        : (rawStatus === "candidate" || rawStatus === "staging" ? "candidate" : "archived");
      const recallRaw = toFiniteNumber(item.recall, item.observed_recall, item.metrics?.recall);
      const recall = recallRaw === null ? null : (recallRaw > 1 ? recallRaw / 100 : recallRaw);
      return {
        version,
        display_name: String(item.display_name ?? item.name ?? "최종 모델 (18피처)"),
        status,
        is_active: isActive,
        can_activate: item.can_activate === true,
        can_rollback: item.can_rollback === true,
        fa_per_tool_week: toFiniteNumber(
          item.fa_per_tool_week,
          item.fa_wk,
          item.metrics?.fa_per_tool_week,
          item.metrics?.fa_wk,
        ),
        recall,
        f2: toFiniteNumber(item.f2, item.f2_score, item.metrics?.f2),
        fingerprint: item.fingerprint ?? item.config_fingerprint ?? item.sha256 ?? null,
        created_at: item.created_at ?? item.registered_at ?? null,
        note: item.note ?? item.description ?? "",
      };
    });
  }

  function activeModel() {
    if (state.kpiSource !== "live" || state.modelsSource !== "live") return FALLBACK_MODELS_INITIAL[0];
    return state.models.find((m) => m.is_active) ?? state.models[0] ?? null;
  }

  function formatFa(val) {
    return val === null ? "—" : `${val.toFixed(2)} 회/주`;
  }

  function formatPct(val) {
    return val === null ? "—" : `${(val * 100).toFixed(1)}%`;
  }

  function formatPsi(val) {
    return val === null ? "—" : val.toFixed(2);
  }

  function formatMtta(val) {
    return val === null ? "—" : `${val.toFixed(1)}분`;
  }

  function formatShortHash(val) {
    if (!val) return null;
    const s = String(val);
    return s.length > 10 ? s.slice(0, 8) : s;
  }

  let barEl = null;
  let drawerRoot = null;
  let confirmRoot = null;

  function renderKpiBar() {
    // 데이터 출처를 함께 표시해 저장된 기준선과 API 응답을 혼동하지 않게 한다.
    if (!barEl) return;
    const kpi = state.kpi;
    const trigger = TRIGGER_META[kpi.trigger_status] ?? TRIGGER_META.unknown;
    const activeVer = activeModel()?.version ?? kpi.model_version ?? "v1.0";
    const faClass = kpi.fa_per_tool_week != null && kpi.fa_per_tool_week > 2.5
      ? " ops-kpi-pill--danger"
      : (kpi.fa_per_tool_week != null && kpi.fa_per_tool_week > 1.5 ? " ops-kpi-pill--warn" : "");
    const psiClass = kpi.max_feature_psi != null && kpi.max_feature_psi > 0.25
      ? " ops-kpi-pill--danger"
      : (kpi.max_feature_psi != null && kpi.max_feature_psi > 0.20 ? " ops-kpi-pill--warn" : "");

    const sourceLabel = state.kpiSource === "live" ? "API · 운영 재생 지표" : "미연결 · 오프라인 기준선";
    const sourceTitle = state.kpiSource === "live"
      ? "GET /api/v1/ops/kpi 실시간 연동 중"
      : "GET /api/v1/ops/kpi 미연동 — 미연결 · 오프라인 기준선 표시";

    barEl.innerHTML = `
      <div class="ops-kpi-group">
        <span class="ops-kpi-heading">
          <span class="material-symbols-outlined" aria-hidden="true">monitoring</span>
          <span>운영 KPI</span>
        </span>
        <ul class="ops-kpi-list" aria-label="공식 운영 지표">
          <li class="ops-kpi-pill ops-kpi-pill--official${faClass}" title="공식 운영 KPI · 통합 주간 오경보(장비당 주간 횟수, 예산 ≤ 1.5/주)">
            <span class="ops-kpi-official-tag">공식 KPI</span>
            <span class="ops-kpi-label">주간 FA/wk</span>
            <strong class="ops-kpi-value" data-ops-kpi="fa">${escapeHtml(formatFa(kpi.fa_per_tool_week))}</strong>
          </li>
          <li class="ops-kpi-pill" title="최근 식각 구간 내 유효 추론 비율 (기준선 57.4%)">
            <span class="ops-kpi-label">최신 기록 비율</span>
            <strong class="ops-kpi-value" data-ops-kpi="fresh">${escapeHtml(formatPct(kpi.fresh_ratio))}</strong>
          </li>
          <li class="ops-kpi-pill${psiClass}" title="핵심 센서 피처 최대 분포 변화 지수 (주의 > 0.20 · 재학습 권고 > 0.25)">
            <span class="ops-kpi-label">최대 PSI</span>
            <strong class="ops-kpi-value" data-ops-kpi="psi">${escapeHtml(formatPsi(kpi.max_feature_psi))}</strong>
          </li>
          <li class="ops-kpi-pill" title="경보 발령부터 담당자 확인까지 평균 소요 시간">
            <span class="ops-kpi-label">MTTA</span>
            <strong class="ops-kpi-value" data-ops-kpi="mtta">${escapeHtml(formatMtta(kpi.mtta_minutes))}</strong>
          </li>
        </ul>
        <span class="ops-trigger-badge" data-trigger="${escapeHtml(trigger.tone)}" data-ops-kpi="trigger"
              title="드리프트 개입 트리거 상태 (${escapeHtml(trigger.code)})">
          드리프트: ${escapeHtml(trigger.label)} (${escapeHtml(trigger.code)})
        </span>
      </div>
      <div class="ops-kpi-controls">
        <span class="ops-source-tag" data-source="${escapeHtml(state.kpiSource)}" title="${escapeHtml(sourceTitle)}">
          ${escapeHtml(sourceLabel)}
        </span>
        <button type="button" class="ops-mlops-trigger" data-ops-open-drawer aria-haspopup="dialog" aria-expanded="${String(state.drawerOpen)}">
          <span class="material-symbols-outlined" aria-hidden="true">deployed_code_history</span>
          <span>모델 버전 · 롤백</span>
          <span class="ops-mlops-trigger-ver" data-ops-active-ver>${escapeHtml(activeVer)}</span>
        </button>
      </div>
    `;

    barEl.querySelector("[data-ops-open-drawer]")?.addEventListener("click", (event) => {
      state.lastOpener = event.currentTarget;
      openDrawer();
    });
  }

  function renderDrawer() {
    if (!drawerRoot) return;
    const statusLabels = {
      active: "활성 (Active)",
      candidate: "후보 (Candidate)",
      archived: "보관 · 롤백 가능",
    };

    const bannerHtml = state.banner
      ? `<div class="ops-drawer-banner" role="status" data-tone="${escapeHtml(state.banner.tone)}">${escapeHtml(state.banner.text)}</div>`
      : (state.modelsSource === "fallback"
        ? `<div class="ops-drawer-banner" data-tone="warn">API 미연결 · 오프라인 기준선 표시 (전환·롤백 잠김)</div>`
        : `<div class="ops-drawer-banner" data-tone="ok"><code>GET /api/v1/models</code> 실시간 연동 중 · 전환 시 다음 추론 주기에 활성 버전이 반영됩니다.</div>`);

    const visibleModels = state.kpiSource === "live" && state.modelsSource === "live" ? state.models : FALLBACK_MODELS_INITIAL;
    const cardsHtml = visibleModels.map((model) => {
      const isRollback = model.can_rollback === true;
      const canAct = state.kpiSource === "live" && state.modelsSource === "live" &&
        Boolean(state.workflowToken) && model.can_activate && !state.busy;
      const actionLabel = isRollback ? "1클릭 롤백" : "버전 활성화";
      const btnClass = isRollback ? "ops-btn ops-btn--rollback" : "ops-btn ops-btn--primary";
      const shortHash = formatShortHash(model.fingerprint);
      return `
        <li class="ops-model-card" data-active="${String(model.is_active)}" data-version="${escapeHtml(model.version)}">
          <div class="ops-model-card-head">
            <div>
              <div class="ops-model-ver">
                <strong>${escapeHtml(model.version)}</strong>
                <span class="ops-model-status" data-state="${escapeHtml(model.status)}">
                  ${escapeHtml(statusLabels[model.status] ?? model.status)}
                </span>
              </div>
              <div class="ops-model-name">${escapeHtml(model.display_name)}</div>
            </div>
          </div>
          <dl class="ops-model-metrics">
            <div>
              <dt>주간 FA/wk</dt>
              <dd>${escapeHtml(model.fa_per_tool_week == null ? "—" : `${model.fa_per_tool_week.toFixed(2)}/주`)}</dd>
            </div>
            <div>
              <dt>관측 재현율</dt>
              <dd>${escapeHtml(formatPct(model.recall))}</dd>
            </div>
            <div>
              <dt>F2 점수</dt>
              <dd>${escapeHtml(model.f2 == null ? "—" : model.f2.toFixed(3))}</dd>
            </div>
          </dl>
          <div class="ops-model-meta">
            <span>${escapeHtml(model.note || "등록된 설명 없음")}</span>
            <span>${escapeHtml([model.created_at, shortHash ? `SHA ${shortHash}` : null].filter(Boolean).join(" · "))}</span>
          </div>
          <div class="ops-model-card-foot">
            <span class="ops-kpi-sub">${state.modelsSource !== "live" || state.kpiSource !== "live" ? "미연결 · 오프라인 기준선" : model.is_active ? "레지스트리 활성 버전" : "전환 시 확인 모달 표시"}</span>
            ${model.is_active
              ? `<button type="button" class="ops-btn" disabled>현재 활성</button>`
              : `<button type="button" class="${btnClass}" data-ops-activate="${escapeHtml(model.version)}" data-ops-mode="${isRollback ? "rollback" : "activate"}" ${canAct ? "" : "disabled"}>${escapeHtml(actionLabel)}</button>`}
          </div>
        </li>
      `;
    }).join("");

    drawerRoot.innerHTML = `
      <aside class="ops-drawer" role="dialog" aria-modal="true" aria-labelledby="ops-drawer-title">
        <header class="ops-drawer-header">
          <div>
            <h2 id="ops-drawer-title" class="ops-drawer-title">모델 버전 · 1클릭 롤백</h2>
            <span class="ops-drawer-proto-badge">교육용 경량 프로토타입 · 운영 제어</span>
            <p class="ops-drawer-caption">등록된 모델 버전을 확인하고, 이상 발생 시 이전 버전으로 즉시 복구할 수 있습니다.</p>
          </div>
          <div class="ops-drawer-head-actions">
            <button type="button" class="ops-btn" data-ops-refresh ${state.busy ? "disabled" : ""}>새로고침</button>
            <button type="button" class="ops-btn" data-ops-close>닫기</button>
          </div>
        </header>
        <div class="ops-drawer-body">
          ${bannerHtml}
          <ul class="ops-model-list">${cardsHtml}</ul>
        </div>
        <footer class="ops-drawer-footer">
          연동 경로: <code>GET /api/v1/models</code> · <code>POST /api/v1/models/{version}/activate</code>
          (단일 CPU 서버(Docker) · 경량 MLOps 프로토타입)
        </footer>
      </aside>
    `;

    drawerRoot.querySelector("[data-ops-close]")?.addEventListener("click", closeDrawer);
    drawerRoot.querySelector("[data-ops-refresh]")?.addEventListener("click", () => {
      state.banner = null;
      refreshAll();
    });
    drawerRoot.querySelectorAll("[data-ops-activate]").forEach((button) => {
      button.addEventListener("click", () => {
        openConfirm(button.dataset.opsActivate, button.dataset.opsMode);
      });
    });
  }

  function renderConfirm() {
    if (!confirmRoot) return;
    if (!state.pendingTarget) {
      confirmRoot.hidden = true;
      confirmRoot.innerHTML = "";
      return;
    }
    const { version, mode } = state.pendingTarget;
    const currentVer = activeModel()?.version ?? state.kpi.model_version ?? "v1.0";
    const isRollback = mode === "rollback";
    const heading = isRollback ? "1클릭 롤백 확인" : "모델 버전 활성화 확인";
    const confirmBtnText = state.busy
      ? "적용 중..."
      : (isRollback ? "롤백 실행" : "활성화 적용");

    confirmRoot.hidden = false;
    confirmRoot.innerHTML = `
      <div class="ops-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="ops-confirm-title">
        <h3 id="ops-confirm-title">${escapeHtml(heading)}</h3>
        <div class="ops-confirm-diff">
          <span>${escapeHtml(currentVer)}</span>
          <span aria-hidden="true">→</span>
          <span>${escapeHtml(version)}</span>
        </div>
        <p class="ops-confirm-desc">
          ${isRollback
            ? "직전 활성 버전의 SHA를 검증하고 파일 레지스트리 포인터를 복구합니다. 추론 워커 연결은 별도입니다."
            : "게이트와 SHA를 검증한 뒤 파일 레지스트리의 활성 버전을 바꿉니다. 추론 워커 연결은 별도입니다."}
        </p>
        <label class="ops-confirm-field">
          <span>전환 사유 (선택 · 감사 로그 기록용)</span>
          <input type="text" data-ops-reason maxlength="120"
                 placeholder="${isRollback ? "예: 주간 FA 급증으로 기준 버전 복구" : "예: 검증 게이트 통과 후보 적용"}">
        </label>
        <div class="ops-confirm-actions">
          <button type="button" class="ops-btn" data-ops-confirm-cancel ${state.busy ? "disabled" : ""}>취소</button>
          <button type="button" class="ops-btn ${isRollback ? "ops-btn--rollback" : "ops-btn--primary"}"
                  data-ops-confirm-submit ${state.busy || state.kpiSource !== "live" || state.modelsSource !== "live" || !state.workflowToken ? "disabled" : ""}>${escapeHtml(confirmBtnText)}</button>
        </div>
      </div>
    `;

    const cancelBtn = confirmRoot.querySelector("[data-ops-confirm-cancel]");
    const submitBtn = confirmRoot.querySelector("[data-ops-confirm-submit]");
    const reasonInput = confirmRoot.querySelector("[data-ops-reason]");
    cancelBtn?.addEventListener("click", closeConfirm);
    submitBtn?.addEventListener("click", () => {
      executeActivate(version, mode, reasonInput?.value?.trim() ?? "");
    });
    cancelBtn?.focus();
  }

  function openDrawer() {
    state.drawerOpen = true;
    drawerRoot.hidden = false;
    renderKpiBar();
    renderDrawer();
    fetchModels();
    drawerRoot.querySelector("[data-ops-close]")?.focus();
  }

  function closeDrawer() {
    if (state.pendingTarget) closeConfirm();
    state.drawerOpen = false;
    drawerRoot.hidden = true;
    renderKpiBar();
    state.lastOpener?.focus?.();
  }

  function openConfirm(version, mode) {
    // 대상 버전을 확인창에 보관할 뿐, 이 단계에서는 서버 상태를 바꾸지 않는다.
    if (state.modelsSource !== "live" || state.kpiSource !== "live" || !state.workflowToken ||
        !state.models.some(model => model.version === version && model.can_activate)) return;
    state.pendingTarget = { version, mode };
    renderConfirm();
  }

  function closeConfirm() {
    state.pendingTarget = null;
    renderConfirm();
  }

  async function fetchKpi() {
    try {
      const response = await fetch(apiUrl("/api/v1/ops/kpi"), { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      state.kpi = normalizeKpi(data);
      state.kpiSource = "live";
    } catch {
      state.kpiSource = "fallback";
      state.kpi = { ...FALLBACK_KPI };
    }
    renderKpiBar();
    if (state.drawerOpen) renderDrawer();
  }

  async function fetchModels() {
    try {
      const response = await fetch(apiUrl("/api/v1/models"), { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const normalized = normalizeModels(data);
      if (!normalized) throw new Error("empty model list");
      state.models = normalized;
      state.workflowToken = typeof data.workflow_token === "string" ? data.workflow_token : null;
      state.modelsSource = "live";
    } catch {
      state.modelsSource = "fallback";
      state.workflowToken = null;
      state.models = FALLBACK_MODELS_INITIAL.map(item => ({ ...item }));
    }
    renderKpiBar();
    if (state.drawerOpen) renderDrawer();
  }

  async function executeActivate(version, mode, reason) {
    if (state.busy) return;
    if (state.kpiSource !== "live" || state.modelsSource !== "live" || !state.workflowToken) {
      state.banner = { tone: "error", text: "API 미연결 · 전환/롤백 불가" };
      closeConfirm(); renderDrawer(); return;
    }
    state.busy = true;
    renderConfirm(); renderDrawer();
    try {
      const response = await fetch(apiUrl(`/api/v1/models/${encodeURIComponent(version)}/activate`), {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Workflow-Token": state.workflowToken },
        body: JSON.stringify({ reason: reason || "dashboard_confirmed_activation" }),
      });
      if (response.ok) {
        state.banner = { tone: "ok", text: `레지스트리 ${version} · ${mode === "rollback" ? "롤백" : "전환"} 완료` };
        state.busy = false; closeConfirm();
        await Promise.all([fetchModels(), fetchKpi()]);
        return;
      }
      if ([404, 502, 503].includes(response.status)) throw new Error("disconnected");
      let detail = `HTTP ${response.status}`;
      try { detail = String((await response.json()).detail || detail); } catch {}
      state.banner = { tone: "error", text: `전환 요청 거절 (${detail}) · 상태를 변경하지 않았습니다.` };
    } catch {
      // 네트워크 오류를 성공으로 꾸미지 않는다. 원격 상태는 미확인으로 두고 제어를 잠근다.
      state.kpiSource = "fallback"; state.modelsSource = "fallback"; state.workflowToken = null;
      state.kpi = { ...FALLBACK_KPI };
      state.models = FALLBACK_MODELS_INITIAL.map(item => ({ ...item }));
      state.banner = { tone: "error", text: "API 미연결 · 전환/롤백 불가" };
    }
    state.busy = false; closeConfirm(); renderKpiBar(); renderDrawer();
  }

  async function refreshAll() {
    await Promise.all([fetchKpi(), fetchModels()]);
  }

  function mount() {
    // 기존 헤더 아래에 한 번만 붙이고, KPI·모델 목록은 API로 조회한다.
    const header = document.querySelector("header.lab-header, header.workspace-header");
    if (!header || document.querySelector(".ops-kpi-bar")) return;

    barEl = document.createElement("section");
    barEl.className = "ops-kpi-bar";
    barEl.setAttribute("aria-label", "공식 운영 KPI 및 모델 제어");
    header.after(barEl);

    drawerRoot = document.createElement("div");
    drawerRoot.className = "ops-drawer-root";
    drawerRoot.hidden = true;
    drawerRoot.addEventListener("click", (event) => {
      if (event.target === drawerRoot) closeDrawer();
    });
    document.body.append(drawerRoot);

    confirmRoot = document.createElement("div");
    confirmRoot.className = "ops-confirm-backdrop";
    confirmRoot.hidden = true;
    confirmRoot.addEventListener("click", (event) => {
      if (event.target === confirmRoot && !state.busy) closeConfirm();
    });
    document.body.append(confirmRoot);

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (state.pendingTarget && !state.busy) {
        event.preventDefault();
        closeConfirm();
      } else if (state.drawerOpen && !state.busy) {
        event.preventDefault();
        closeDrawer();
      }
    });

    renderKpiBar();
    refreshAll();
  }

  window.wafersOpsMlops = {
    refresh: refreshAll,
    openDrawer,
    closeDrawer,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  } else {
    mount();
  }
})();
