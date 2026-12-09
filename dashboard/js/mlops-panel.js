/*
 * dashboard/index.html의 '예측 모델 정보' 창(#model-dialog) 안 모델 버전·승격 게이트·롤백 표.
 * dashboard/css/mlops-panel.css와 dashboard/js/mlops-panel.js 연결 2줄로 붙인다.
 * 조회는 proxy/readonly_proxy.py(:8001), 인증 제어는 legacy/app/dashboard_server.py(:8774)를 사용한다.
 * 헤더 아래 운영 지표 줄(.mlops-strip)은 2026-12-08 화면에서 뺐다. 원본은 legacy/removed-cards/mlops-strip/ 참고.
 * 배포(Nginx)에서는 같은 출처로 조회만 하고 전환·롤백은 잠근다.
 * 상태판·다음 조치 카드 구조를 보존하기 위해 #model-dialog 안에만 내용을 넣는다.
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
  let live = false, busy = false, models = [], panel, notice, workflowToken;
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

  function render(result, isLive) {
    // 운영 재생 성적과 고정 오프라인 기준을 구분하고, 미연결 값을 실측값처럼 표시하지 않는다.
    live = isLive;
    models = result.models || [];
    panel.dataset.mode = isLive ? 'live' : 'fallback';
    const scope = panel.querySelector('[data-scope]');
    scope.textContent = isLive
      ? '버전별 성적: 80~100% 운영 재생 평가. 고정 오프라인 기준(70~100%)과 별도입니다.'
      : '오프라인 예시 · API 연결 시 실측 반영 — 3시간·12시간 기준(70~100%): 재현율 73.1% · F2 0.562 · 주간 오경보 1.68/주 (예산 2.0/주).';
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
      const metric = node('td', isLive ? `${percent(model.recall)} / ${fixed(model.f2, 3)}` : '73.1% / 0.562 (오프라인 예시)');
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
    // 모델 목록을 조회하지 못하면 기준선 모의 폴백으로 표시하고 제어를 잠근다.
    // (운영 KPI /api/v1/ops/kpi 는 헤더 아래 지표 줄 전용이라 지표 줄과 함께 조회를 뺐다.)
    try {
      if (params.get('api') === 'off') throw new Error('offline');
      const result = await request('/api/v1/models');
      if (!Array.isArray(result.models)) throw new Error('invalid response');
      workflowToken = typeof result.workflow_token === 'string' ? result.workflow_token : null;
      render(result, true);
    } catch {
      workflowToken = null;
      render({ models: [{ version: 'v1.0', display_name: '최종 모델 (18피처)',
        is_active: true, fa_per_tool_week: 1.68, recall: .731, f2: .562 }] }, false);   // 오프라인 예시 (3시간·12시간 기준)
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
    // 간소화된 모델 정보 창에서는 '상세 보기' 안 자리(#model-registry-slot)에 넣는다. 자리가 없으면 예전처럼 본문 맨 앞.
    const body = document.querySelector('#model-dialog .model-dialog-body');
    const slot = document.getElementById('model-registry-slot');
    if (!body || document.getElementById('mlops-models')) return;
    panel = node('section', undefined, 'mlops-panel'); panel.id = 'mlops-models';
    // 레지스트리 이름(v1.0 등)은 MLOps 파일 레지스트리 시연용 이름이라, 화면 경보를 계산하는 DB 모델 버전과 따로 표시한다
    panel.innerHTML = '<h3>레지스트리 버전 · 전환/롤백 (MLOps)</h3>' +
      '<p>화면 경보는 위의 DB 모델 버전으로 계산합니다. 아래 v1.0 등은 MLOps 파일 레지스트리에 등록된 시연용 이름입니다.</p>' +
      '<p class="mlops-source" data-scope></p>' +
      '<p data-mode></p><div class="mlops-table-wrap"><table class="mlops-table">' +
      '<caption class="sr-only">레지스트리 등록 버전 및 승격 게이트</caption><thead><tr><th>레지스트리 버전</th><th>상태</th>' +
      '<th>재현율 / F2</th><th>FA/주</th><th>게이트</th><th>제어</th></tr></thead><tbody></tbody></table></div>' +
      '<p>교육용 경량 프로토타입 · 파일 레지스트리 구현 완료 · PostgreSQL 실쓰기·상시 워커는 추후 확장</p>';
    notice = node('p', '', 'mlops-message'); notice.setAttribute('role', 'status');
    panel.append(notice);
    if (slot) slot.replaceWith(panel); else body.prepend(panel);
    refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
