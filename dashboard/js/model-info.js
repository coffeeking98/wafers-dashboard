// 모델 정보 창: 개요·경보 판정 규칙·성능·학습 구성.
// 일반 script(전역 범위 공유): 최상위 이름이 다른 파일과 겹치면 안 된다. 로드 순서는 index.html 참고.
'use strict';

// ===== 모델 정보 (models) =====
function fillFacts(list, rows) {
  // [이름, 값] 목록을 dt/dd로 채운다. 값이 노드면 그대로 붙인다.
  list.replaceChildren(...rows.flatMap(([name, value]) => {
    const dd = document.createElement('dd');
    dd.append(value);
    return [element('dt', '', name), dd];
  }));
}

// ===== 모델 성능 (evaluation_metrics) =====
function metricText(kind, value) {
  // 지표 형식에 맞춰 숫자를 글자로 바꾼다
  if (kind === 'rate') return `${(value * 100).toFixed(1)}%`;
  if (kind === 'hours') return `${value}시간`;
  if (kind === 'perWeek') return `주 ${value.toFixed(2)}회`;
  return value.toFixed(3);
}

function perfCell(kind, value) {
  const cell = element('td', 'series-six');
  cell.append(element('span', 'perf-value', metricText(kind, value)));
  if (kind === 'rate') {
    // 비율 지표만 0~100% 막대 위에 값(세로선)과 채움을 그린다 (신뢰구간 띠는 값이 없어 그리지 않음)
    const bar = element('div', 'perf-bar');
    bar.setAttribute('aria-hidden', 'true');
    const fill = element('span');
    fill.style.left = '0';
    fill.style.width = `${value * 100}%`;
    const mark = element('i');
    mark.style.left = `calc(${value * 100}% - 1px)`;
    bar.append(fill, mark);
    cell.append(bar);
  }
  return cell;
}

function renderModelPerf() {
  const value = key => metricDefs.find(([name]) => name === key)[4];
  // 한 줄 요약: 쉬운 말로 풀어 쓴다
  byId('model-perf-lead').replaceChildren('관측된 냉각 고장 175건 중 ', element('strong', null, '123건(70.3%)'),
    `을 보통(중앙값) ${value('leadHours')}시간 전에 경보했고, 경보 출동 431건 중 191건(44.3%)이 실제 고장이었습니다.`);
  byId('model-perf-rows').replaceChildren(...metricDefs.map(([, name, help, kind, metric, basis]) => {
    const row = element('tr');
    const head = element('th', null, name);
    head.scope = 'row';
    head.append(element('small', null, help));
    row.append(head, perfCell(kind, metric), element('td', 'perf-basis', basis || '—'));
    return row;
  }));
  byId('model-perf-meta').textContent = `${demoMetrics.evalSuite} · ${demoMetrics.counting} · ${demoMetrics.source}`;
}

function renderModelInfo() {
  const model = demo.model;
  byId('header-model-version').textContent = model.version;
  const active = element('span', 'model-active', model.isActive ? '운영 중' : '비활성');
  fillFacts(byId('model-overview'), [
    ['모델 이름', model.name],
    ['버전', model.version],
    ['상태', active],
    ['모델 구성', model.structure],
    ['확률 결합', model.blending],
    ['모델 크기', model.footprint],
    ['예측 간격', `${model.stepMinutes}분마다 향후 6시간·24시간 위험도 계산`]
  ]);
  // 경보 판정 규칙: 값과 함께 화면의 어느 표시에 쓰이는지 적는다.
  const rules = [
    ['6시간 경보 기준', `${riskText(demo.limits.six)} (${model.thresholdExact.six})`, '그래프 6시간 기준선, 우선 점검 판정 · 보정 구간 55~70%에서 결정'],
    ['24시간 경보 기준', `${riskText(demo.limits.day)} (${model.thresholdExact.day})`, '그래프 24시간 기준선, 관찰 판정 · 보정 구간 55~70%에서 결정'],
    ['헛경보 예산', model.falseAlarmBudget, '기준값을 정할 때 맞춘 목표'],
    ['연속 판정', `${model.debounceSteps}회 (${model.debounceSteps * model.stepMinutes}분)`, '위험도 아래 기준 초과 n/2회'],
    ['판단 대상', model.freshness, '오래된 장비는 대기(판단 보류)로 표시'],
    ['경보 유지', `발령 후 ${model.cooldownHours}시간 재알림 억제`, '위험도 아래 경보 유지 시각'],
    ['24시간 → 6시간 승격', model.p1Escalation ? '사용 (24시간 경보 중 6시간 긴급 승격)' : '사용 안 함', '경보 상세의 승격 표시'],
    ['고압 재가동 규칙', model.pressureRules.join(' · '), '경보 줄 아래 규칙 관찰 표시']
  ];
  byId('model-rules').replaceChildren(...rules.map(([name, value, use]) => {
    const row = document.createElement('tr');
    row.append(element('th', '', name), element('td', 'mono', value), element('td', '', use));
    row.firstChild.scope = 'row';
    return row;
  }));
  fillFacts(byId('model-config'), [
    ['운영 기준점', model.operatingPoint],
    ['학습 방식', model.training],
    ['입력 피처', `${model.featureCount}개 (${model.featureGroups})`],
    ['고장 유형 구분 (Stage 2)', `${model.stage2Status} · 저압·누출을 냉각 손실로 통합 표시`],
    ['데이터 분할', model.dataSplit]
  ]);
}

const modelDialog = byId('model-dialog');
