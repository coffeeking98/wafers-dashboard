// 근거 보기 패널 열기 (절면도는 evidence-cutaway.js 의 evidenceOverlay).
// 일반 script(전역 범위 공유): 최상위 이름이 다른 파일과 겹치면 안 된다. 로드 순서는 index.html 참고.
'use strict';

function openEvidence(horizon, trigger) {
  const value = selected?.[horizon];
  if (!Number.isFinite(value) || evidenceDrawer.open) return;

  const period = horizonLabels[horizon];
  const predictionContext = `${selected.id} · ${period}`;
  byId('evidence-context').textContent = predictionContext;
  byId('evidence-value').className = `evidence-value series-${horizon}`;
  setReading('evidence-value', value);
  byId('evidence-threshold').textContent = riskText(demo.limits[horizon]);
  byId('evidence-time').textContent = `${dateText(demo.snapshot)} KST`;
  byId('evidence-model').textContent = `설비 센서 신호와 고장 이력을 바탕으로 ${period} 안에 냉각 계통 고장이 발생할 가능성을 추정합니다. 경보 기준은 해당 예측 구간의 위험도를 비교하는 데 사용합니다.`;
  // 근거창에서도 판정에 쓰인 모델 버전과 규칙을 짧게 보여준다.
  fillFacts(byId('evidence-model-facts'), [
    ['모델', demo.model.version],
    ['발령 조건', `${riskText(demo.limits[horizon])} 이상 ${demo.model.debounceSteps}회 연속`],
    ['경보 유지', `발령 후 ${demo.model.cooldownHours}시간`]
  ]);

  const { own: ownFactors, factors } = factorsFor(selected, horizon);
  const note = byId('evidence-example-note');
  const serverMode = window.wafersApi?.state?.mode === 'server';
  note.textContent = serverMode
    ? (factors.length ? '서버 경보 상세(/api/alarms)의 부위별 비중과 요인입니다.' : '서버는 경보가 발령된 시점에만 기여 요인을 줍니다. 지금 이 모듈은 경보가 없어 표시할 요인이 없습니다.')
    : ownFactors ? '요인과 방향은 화면 확인용 예시입니다.'
    : factors.length ? '정상 모듈에 공통으로 적용한 예시 설명입니다.'
    : '이 예측 구간에 등록된 예시 요인이 없습니다.';

  byId('evidence-factors').replaceChildren(...factors.map(([direction, name, detail]) => {
    const row = element('li');
    const up = direction === 'up';
    row.dataset.effect = up ? 'up' : 'down';   // 왼쪽 색 띠
    // 방향 배지: 삼각형(▲ 증가 / ▼ 감소) + 글자. 삼각형은 장식이라 화면 읽기에서는 숨김
    const badge = element('span', `evidence-effect ${up ? 'is-up' : 'is-down'}`);
    const arrow = element('span', 'effect-arrow', up ? '▲' : '▼');
    arrow.setAttribute('aria-hidden', 'true');
    badge.append(arrow, up ? '위험 증가' : '위험 감소');
    row.append(element('strong', null, name), badge, element('p', null, detail));
    return row;
  }));

  const cutawayFactor = ownFactors?.find(([direction, , , part]) => direction === 'up' && part);
  evidenceOverlay.showCutaway(cutawayFactor, predictionContext);
  evidenceOpener = trigger;
  const root = document.documentElement;
  root.style.setProperty('--modal-scrollbar', `${window.innerWidth - root.clientWidth}px`);
  evidenceDrawer.showModal();
  evidenceOverlay.panel.scrollTop = 0;
}
