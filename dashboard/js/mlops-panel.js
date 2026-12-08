/*
 * dashboard/index.html의 운영 KPI·모델 관리 패널.
 * dashboard/css/mlops-panel.css와 dashboard/js/mlops-panel.js 연결 2줄로 붙인다.
 * 조회는 proxy/readonly_proxy.py(:8001), 인증 제어는 legacy/app/dashboard_server.py(:8774)를 사용한다.
 * 배포(Nginx)에서는 같은 출처로 조회만 하고 전환·롤백은 잠근다.
 * 기존 .masthead 뒤와 #model-dialog 안에만 내용을 넣어 상태판·다음 조치 카드 구조를 보존한다.
 * 파일 레지스트리 제어이며 PostgreSQL 실쓰기·상시 추론 워커 교체와는 구분한다.
 */
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  // ?api_base=가 우선이다. 제어 서버(:8774)·배포(Nginx, 포트 없는 http 출처)에서는 같은 출처,
  // 그 밖(file://·포트 지정 로컬)은 읽기 전용 :8001이 기본이다. 배포 판정은 api-adapter.js 와 같다.
  const localHost = host => ['127.0.0.1', 'localhost', '[::1]'].includes(host);
  const controlServer = localHost(location.hostname) && location.port === '8774';
  const servedByDeploy = /^https?:$/.test(location.protocol) && !(localHost(location.hostname) && location.port !== '');
  const defaultBase = controlServer || servedByDeploy ? location.origin : 'http://127.0.0.1:8001';
  let base;
  try {
    base = new URL(params.get('api_base') || defaultBase, location.href);
    if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password) return;
    base.search = ''; base.hash = '';
    base.pathname = base.pathname.replace(/\/$/, '');
  } catch { return; }
  const proxyReadOnly = localHost(base.hostname) && base.port === '8001';
  // 배포 Nginx 는 GET만 전달하므로 같은 출처여도 조회 전용이다.
  const deployReadOnly = servedByDeploy && base.origin === location.origin;
  const readOnly = proxyReadOnly || deployReadOnly;
  // 출처가 다른 주소는 조회만 한다. 같은 출처여도 :8001 중계는 쓰기를 허용하지 않는다.
  const writable = !readOnly && base.origin === location.origin;
  const baseline = {
    model_version: 'v1.0', fa_per_tool_week: 1.07, fresh_ratio: null,
    max_feature_psi: null, trigger_status: 'unavailable'
  };
  let live = false, busy = false, models = [], strip, panel, notice, sourceLabel, workflowToken;
  const values = {};
  const fixed = (value, digits = 2) => typeof value === 'number' && Number.isFinite(value)
    ? value.toFixed(digits) : '—';
  const percent = value => typeof value === 'number' && Number.isFinite(value)
    ? fixed(value * 100, 1) + '%' : '—';
  const node = (tag, text, className) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  };

  async function request(path, payload) {
    // 조회/제어 요청의 대기 시간을 제한한다. 오류는 호출부가 폴백 또는 안내 문구로 처리한다.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(base.href.replace(/\/$/, '') + path, {
        method: payload === undefined ? 'GET' : 'POST',
        credentials: 'same-origin', signal: controller.signal,
        headers: payload === undefined ? { Accept: 'application/json' } :
          { Accept: 'application/json', 'Content-Type': 'application/json',
            ...(workflowToken ? { 'X-Workflow-Token': workflowToken } : {}) },
        body: payload === undefined ? undefined : JSON.stringify(payload)
      });
      let body;
      try { body = await response.json(); } catch { throw new Error('응답 형식을 확인해 주세요.'); }
      if (!response.ok) {
        const messages = {
          promotion_gate_rejected: '승격 게이트에서 거절한 후보입니다.',
          already_active: '이미 활성 상태인 버전입니다.',
          registry_state_changed: '활성 버전이 바뀌었습니다. 목록을 확인해 주세요.',
          registry_integrity_failed: '무결성 검증에 실패했습니다. 전환을 보류합니다.',
          sign_in: '제어 서버에 로그인해 주세요.'
        };
        throw new Error(messages[body.detail] || `API 요청 실패 (${response.status})`);
      }
      return body;
    } finally { clearTimeout(timer); }
  }

  function openModels() {
    document.getElementById('model-open')?.click();
    const dialog = document.getElementById('model-dialog');
    if (dialog && !dialog.open) dialog.showModal();
  }

  function render(kpi, result, isLive) {
    // 운영 재생 지표와 고정 오프라인 기준을 구분하고, 미연결 값을 실측값처럼 표시하지 않는다.
    live = isLive;
    models = result.models || [];
    const states = { ok: '정상', warning: '주의', retrain_recommended: '재학습 검토', unavailable: '미연결' };
    values.fa.textContent = fixed(kpi.fa_per_tool_week) + '/주';
    values.recent.textContent = percent(kpi.fresh_ratio);
    values.psi.textContent = fixed(kpi.max_feature_psi, 3);
    values.drift.textContent = states[kpi.trigger_status] || '확인 필요';
    values.version.textContent = kpi.model_version || '—';
    sourceLabel.textContent = isLive ? 'API 연결 · 저장된 운영 재생 지표' : '기준선 모의 폴백';
    strip.dataset.mode = isLive ? 'live' : 'fallback';
    const scope = panel.querySelector('[data-scope]');
    scope.textContent = isLive
      ? '버전별 성적: 80~100% 운영 재생 평가. 고정 오프라인 기준(70~100%)과 별도입니다.'
      : '고정 오프라인 기준(70~100%): 재현율 70.3% · F2 0.629 · 주간 오경보 1.07/주. 운영 지표는 미연결입니다.';
    const modeNote = panel.querySelector('[data-mode]');
    modeNote.textContent = deployReadOnly
      ? '배포 화면은 조회 전용입니다 — 전환·롤백은 인증된 제어 서버에서 실행'
      : proxyReadOnly
      ? '읽기 전용 중계(:8001) — 전환·롤백은 제어 서버(:8774) 또는 로컬 제어 API에서 실행'
      : writable ? '로컬 파일 레지스트리 제어 · 전환 전 확인 및 서버 승격 게이트 적용'
        : '이 주소는 조회 전용입니다. 전환·롤백은 인증된 제어 서버에서 실행합니다.';
    const tbody = panel.querySelector('tbody');
    tbody.replaceChildren();
    for (const model of models) {
      const row = node('tr');
      const identity = node('td', model.version);
      identity.append(node('small', model.display_name || '최종 모델 (18피처)'));
      row.append(identity, node('td', model.is_active ? '활성' : model.can_rollback ? '직전 버전' : '후보'));
      const metric = node('td', isLive ? `${percent(model.recall)} / ${fixed(model.f2, 3)}` : '70.3% / 0.629');
      row.append(metric, node('td', fixed(model.fa_per_tool_week, 3)));
      const verdict = model.gate_verdict === 'promote' ? '통과' : ['hold', 'reject'].includes(model.gate_verdict) ? '거절' : model.is_active ? '기준' : '미검증';
      row.append(node('td', verdict));
      const action = node('td');
      const label = model.is_active ? '활성' : model.can_rollback ? '롤백' : '전환';
      const button = node('button', label, 'mlops-button');
      button.type = 'button';
      button.dataset.version = model.version;
      button.disabled = busy || !live || !writable || model.is_active || !model.can_activate;
      button.title = readOnly ? '조회 전용 주소에서는 변경할 수 없습니다.' : model.note || label;
      button.addEventListener('click', () => confirmActivation(model));
      action.append(button); row.append(action); tbody.append(row);
    }
  }

  async function refresh() {
    // 둘 중 하나라도 조회하지 못하면 기준선 모의 폴백으로 표시하고 제어를 잠근다.
    try {
      if (params.get('api') === 'off') throw new Error('offline');
      const [kpi, result] = await Promise.all([request('/api/v1/ops/kpi'), request('/api/v1/models')]);
      if (!kpi.model_version || !Array.isArray(result.models)) throw new Error('invalid response');
      workflowToken = typeof result.workflow_token === 'string' ? result.workflow_token : null;
      render(kpi, result, true);
    } catch {
      workflowToken = null;
      render(baseline, { models: [{ version: 'v1.0', display_name: '최종 모델 (18피처)',
        is_active: true, fa_per_tool_week: 1.07, recall: .703, f2: .629 }] }, false);
    }
  }

  function confirmActivation(model) {
    // 확인창을 여는 것만으로는 변경하지 않는다. 확인 버튼을 누른 뒤에만 POST를 보낸다.
    if (!live || !writable || busy || !model.can_activate || !/^[A-Za-z0-9._-]{1,64}$/.test(model.version)) return;
    const dialog = node('dialog', undefined, 'mlops-confirm');
    dialog.setAttribute('aria-labelledby', 'mlops-confirm-title');
    const title = node('h2', model.can_rollback ? '직전 모델로 롤백할까요?' : '모델 버전을 전환할까요?');
    title.id = 'mlops-confirm-title';
    dialog.append(title, node('p', `${model.version} · 서버에서 승격 게이트와 SHA 무결성을 다시 검증합니다.`),
      node('p', '파일 레지스트리 포인터 변경 시연입니다. 상시 추론 워커·PostgreSQL 실쓰기는 별도 확장입니다.'));
    const actions = node('div', undefined, 'mlops-confirm-actions');
    const cancel = node('button', '취소', 'mlops-button');
    cancel.type = 'button'; cancel.addEventListener('click', () => dialog.close());
    const submit = node('button', model.can_rollback ? '확인 · 롤백' : '확인 · 전환', 'mlops-button');
    submit.type = 'button';
    submit.addEventListener('click', async () => {
      if (busy) return;
      busy = true; submit.disabled = true; cancel.disabled = true;
      try {
        const result = await request(`/api/v1/models/${encodeURIComponent(model.version)}/activate`,
          { reason: '분리형 화면에서 확인한 로컬 파일 레지스트리 전환' });
        notice.textContent = `${result.active_version} · ${result.action === 'rollback' ? '롤백' : '전환'} 완료`;
      } catch (error) { notice.textContent = error.message || '요청을 완료하지 못했습니다.'; }
      finally { busy = false; dialog.close(); await refresh(); }
    });
    actions.append(cancel, submit); dialog.append(actions);
    dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    dialog.addEventListener('close', () => { dialog.remove(); panel.querySelector('button')?.focus(); }, { once: true });
    document.body.append(dialog); dialog.showModal(); cancel.focus();
  }

  function mount() {
    // 이미 패널이 있으면 중복 삽입하지 않는다. 기존 모델 대화상자와 화면 테마를 재사용한다.
    const masthead = document.querySelector('.masthead');
    const body = document.querySelector('#model-dialog .model-dialog-body');
    if (!masthead || !body || document.getElementById('mlops-strip')) return;
    strip = node('section', undefined, 'mlops-strip'); strip.id = 'mlops-strip';
    strip.setAttribute('aria-label', 'MLOps 운영 지표');
    const dl = node('dl');
    for (const [key, label] of [['fa', '주간 오경보 FA/wk'], ['recent', '최근 식각 비율'],
      ['psi', '최대 센서 PSI'], ['drift', '드리프트 상태'], ['version', '활성 모델']]) {
      const group = node('div'); const value = node('dd', '—'); values[key] = value;
      group.append(node('dt', label), value); dl.append(group);
      if (key === 'version') { sourceLabel = node('small', '기준선 모의 폴백'); group.append(sourceLabel); }
    }
    const open = node('button', '모델 버전 · 롤백', 'mlops-button');
    open.type = 'button'; open.setAttribute('aria-controls', 'model-dialog');
    open.setAttribute('aria-haspopup', 'dialog'); open.addEventListener('click', openModels);
    strip.append(dl, open); masthead.after(strip);
    panel = node('section', undefined, 'mlops-panel'); panel.id = 'mlops-models';
    panel.innerHTML = '<h3>모델 버전 · 승격 게이트 · 롤백</h3><p class="mlops-source" data-scope></p>' +
      '<p data-mode></p><div class="mlops-table-wrap"><table class="mlops-table">' +
      '<caption class="sr-only">등록 버전 및 승격 게이트</caption><thead><tr><th>버전</th><th>상태</th>' +
      '<th>재현율 / F2</th><th>FA/주</th><th>게이트</th><th>제어</th></tr></thead><tbody></tbody></table></div>' +
      '<p>교육용 경량 프로토타입 · 파일 레지스트리 구현 완료 · PostgreSQL 실쓰기·상시 워커는 추후 확장</p>';
    notice = node('p', '', 'mlops-message'); notice.setAttribute('role', 'status');
    panel.append(notice); body.prepend(panel);
    refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
