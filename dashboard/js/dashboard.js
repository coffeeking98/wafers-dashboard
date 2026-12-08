// 대시보드 화면 스크립트 (원래 index.html 의 <script type="module"> 를 일반 script 로 옮김).
// file:// 로 더블클릭해 열어도 되도록 ES 모듈(import) 대신 일반 script 로 읽는다.
// 최상위 const·let·function 은 다른 일반 script 와 같은 전역 범위를 쓴다: 다른 파일과 이름이 겹치면 안 된다.
'use strict';

// 예시 데이터: 설비 상태, 위험도 기준과 예측값, 추이, 조치 기록.
const alarm03M02 = { id: 30302, firedAt: '2026-12-03T02:00:00+09:00', six: 44.7, title: '우선 조치 발령' };
// 예시 사용자 (ERD users.name). 실제 화면에서는 로그인 세션의 사용자 이름을 쓴다.
const demoUsers = { operations: '운영 책임자', maintenance: '설비 책임자' };
// 모델 성능 (ERD evaluation_metrics). 서버 API에 없어서 발표 자료(최종 모델) 값을 고정으로 넣는다.
// 발표에는 6시간·24시간을 나눈 시험 값과 신뢰구간이 없어 통합 값 하나만 보여준다. (예전 예시 값은 로컬 백업 team-workspace/BOARD_EX/_backup/option-2-split.before-ppt-20261207.html)
const demoMetrics = {
  evalSuite: '시험 구간 70~100% · 20대 · 약 4.5개월',
  counting: '관측 고장 175건 · 사건·출동 단위 집계',
  source: '발표 자료 기준 · 같은 시험 구간을 모델 비교에도 쓴 관찰값이며 신뢰구간은 없습니다'
};
// 지표 표시 정의: [키, 이름, 쉬운 설명, 형식, 값, 근거]. rate 는 0~1 비율 (화면에서 % 표시 + 막대)
const metricDefs = [
  ['recall', '고장 포착률', '관측된 냉각 고장 중 미리 경보한 비율', 'rate', 0.703, '123 / 175건'],
  ['precision', '출동 적중률', '경보 출동 중 실제 고장으로 이어진 비율', 'rate', 0.443, '191 / 431건'],
  ['falseAlarm', '헛경보', '장비 1대가 한 주에 받는 헛경보 수', 'perWeek', 1.07, '목표 주 1.5회 이하'],
  ['leadHours', '선행 시간', '경보부터 고장까지 걸린 시간 (중앙값)', 'hours', 11.75, ''],
  ['f2', 'F2 점수', '포착률에 무게를 둔 종합 점수 (0~1)', 'score', 0.629, '무작위 0.099 · 기존 연구 LSTM 0.374']
];

const demo = {
  snapshot: '2026-12-03T09:00:00+09:00',
  defaultModule: '03M02',
  limits: { six: 18, day: 27.4 },
  // 경보 판정 설정 (ERD models.debounce_steps, cooldown_hours)
  // 활성 모델 (ERD models). 기준값 thr_p1·thr_p2는 위 limits와 같은 값이다.
  // 아래 구성·규칙 값은 발표 자료(최종 모델) 기준. 배포 시각·설정 식별값은 발표에 없어 뺐다.
  model: {
    version: 'd0_unweighted_v1.0', name: '냉각 손실 조기경보', isActive: true,
    debounceSteps: 2, cooldownHours: 12, p1Escalation: true, stepMinutes: 10,
    structure: 'LightGBM·XGBoost·CatBoost × 확장창 3폴드 = 경보당 9모델 (6시간·24시간 합계 18모델)',
    blending: '폴드 가중 0.25·0.35·0.40 평균 → 3종 로짓 가중 결합 (스태킹 아님)',
    footprint: '18모델 합계 1.4MB · 서버 시작 때 한 번 읽음',
    thresholdExact: { six: '0.180233', day: '0.273669' },
    falseAlarmBudget: '6시간 주 0.8회 · 24시간 주 1.5회 (장비당)',
    freshness: '최근 30분 이내 기록이 있을 때만 판단',
    operatingPoint: '재현율 우선 (F2) · 헛경보 예산 안에서 미탐 최소화',
    training: '무가중 학습 · 조기 종료',
    featureGroups: '고장 이력 8 · 센서·정비 10',
    dataSplit: '학습 0~40% · 튜닝 40~55% · 보정 55~70% · 시험 70~100% (경계 72시간 버퍼)',
    stage2Status: '비활성', featureCount: 18,
    pressureRules: ['R2: 12시간 이상 정지 후 재가동 2시간 이내', 'R4: R2 또는 최근 24시간 고압 재발']
  },
  modules: [
    { id: '01M01', status: 'normal', six: 6.2, day: 10.5 },
    { id: '01M02', status: 'normal', six: 8.4, day: 13.8 },
    { id: '02M01', status: 'normal', six: 5.8, day: 9.3 },
    { id: '02M02', status: 'idle' },
    { id: '03M01', status: 'normal', six: 9.7, day: 15.3 },
    {
      id: '03M02', status: 'priority', six: 48.3, day: 60.1, alarm: alarm03M02,
      // 판정 진행 상태 (ERD alarm_states): 연속 초과 횟수, 경보 유지 종료 시각
      alarmState: { p1Consec: 2, p2Consec: 2, p1ActiveUntil: '2026-12-03T14:00:00+09:00' },
      action: '헬륨 유량 변동 · 현장 점검',
      // 경보 상세의 위험을 올린 부위 상위 3곳과 권장 조치 (예시. 서버 모드에서는 /api/alarms 상세 값으로 바뀐다)
      alarmAdvice: [
        { subsystem: '냉각유량 변동·제어이상', share: '46.2%', action: '헬륨 유량 조절기(MFC)와 밸브 개도 기록 확인' },
        { subsystem: '최근 고장 재발이력', share: '28.5%', action: '최근 7일 냉각 고장 조치 내용과 재발 원인 확인' },
        { subsystem: '진공·가스 계통 변동이상', share: '12.1%', action: '챔버 압력 게이지와 가스 라인 누설 점검' }
      ],
      workOrder: {
        id: 301, status: 'approval_pending', owner: '설비팀', due: '2026-12-03', task: '헬륨 유량 조절기 점검',
        note: '헬륨 유량 센서와 밸브 개도 기록을 확인하는 현장 점검 요청입니다.'
      },
      hourlySix: [9.4, 10.1, 13.2, 11.7, 17.2, 16.8, 22.4, 20.5, 26.3, 29.3, 27.6, 34.7, 32.1, 43.2, 40.5, 46.3, 39.8, 44.7, 47.8, 44.1, 50.4, 48.3, 52.4, 46.4, 48.3],
      hourlyDay: [23.4, 24.8, 26.7, 25.9, 28.7, 30.9, 33.2, 34.4, 35.8, 38.1, 37.3, 40.4, 43.7, 44.9, 47.1, 47.6, 50.5, 52.3, 54.7, 53.6, 56.3, 56.8, 59.4, 58.8, 60.1],
      history: [
        ['2026-12-03T08:42:00+09:00', '현장 점검 배정', '헬륨 유량 센서와 밸브 개도 확인 요청', null, { operator: '설비 책임자', status: 'progress', alarmId: alarm03M02.id }],
        [alarm03M02.firedAt, alarm03M02.title, `발령 당시 6시간 위험도 ${riskText(alarm03M02.six)}`, alarm03M02, { operator: '시스템', kind: 'alarm', alarmId: alarm03M02.id }],
        ['2026-12-02T16:30:00+09:00', '정기 점검 완료', '냉각수 공급 압력과 필터 상태 확인', null, { operator: '설비 책임자', status: 'done' }]
      ]
    },
    { id: '04M01', status: 'normal', six: 7.2, day: 10.8 },
    { id: '04M02', status: 'normal', six: 10.8, day: 17.1 },
    { id: '05M01', status: 'idle' },
    { id: '05M02', status: 'normal', six: 7.8, day: 14.2 },
    { id: '06M01', status: 'normal', six: 6.4, day: 11.6 },
    { id: '06M02', status: 'normal', six: 12.2, day: 18.6 },
    {
      id: '07M01', status: 'watch', six: 16.4, day: 33.2, action: '냉각 압력 드리프트 관찰',
      alarmState: { p1Consec: 0, p2Consec: 1, r2ActiveUntil: '2026-12-03T10:30:00+09:00' },
      workOrder: {
        id: 701, status: 'ordered', owner: '설비팀', due: '2026-12-04', task: '냉각부 점검 검토',
        note: '냉각 압력이 정비 기준에서 벗어난 시간대를 확인하고 점검 일정을 검토합니다.'
      },
      history: [['2026-12-03T08:35:00+09:00', '냉각 압력 추이 확인', '다음 점검에서 냉각 압력 계통 상태 확인 예정', null, { operator: '운영 책임자', status: 'hold' }]]
    },
    { id: '07M02', status: 'normal', six: 8.6, day: 12.4 },
    { id: '08M01', status: 'normal', six: 9.4, day: 14.6 },
    { id: '08M02', status: 'normal', six: 5.7, day: 10.3 },
    {
      id: '09M01', status: 'normal', six: 11.1, day: 16.2,
      history: [['2026-12-02T14:40:00+09:00', '센서 상태 점검', '센서 고정 상태와 신호 확인', null, { operator: '설비 책임자', status: 'done' }]]
    },
    {
      id: '09M02', status: 'watch', six: 14.8, day: 29.4, action: '회전각 변동 관찰',
      alarmState: { p1Consec: 0, p2Consec: 1, r4ActiveUntil: '2026-12-03T11:00:00+09:00' },
      history: [['2026-12-03T07:50:00+09:00', '회전각 신호 확인', '회전각 변동성 증가로 관찰 유지', null, { operator: '운영 책임자', status: 'progress' }]]
    },
    { id: '10M01', status: 'idle' },
    { id: '10M02', status: 'normal', six: 8.3, day: 12.7 }
  ]
};

// 모듈·예측 구간별 시연용 기여 요인. 네 번째 값은 절면도에서 짚을 부품 키입니다.
// 요인 이름은 발표 자료의 최종 18피처 이름을 쓴다 (설명 문장은 화면 확인용 가정).
const demoFactors = {
  '03M02': {
    six: [
      ['up', '냉각유량 6h 변동성', '최근 6시간 냉각 유량이 평소보다 크게 흔들린 상황을 가정했습니다.', 'flow'],
      ['up', '직전 냉각손실 경과시간', '앞선 냉각 손실 이후 지난 시간이 짧은 상황을 반영했습니다.'],
      ['down', '냉각압력 정비기준 드리프트', '냉각 압력은 정비 기준 안에 머문 상황을 가정했습니다.']
    ],
    day: [
      ['up', '냉각유량 6h 변동성', '최근 하루 동안 유량 변동이 여러 차례 나타난 상황을 가정했습니다.', 'flow'],
      ['up', '최근 7일 고장 횟수', '최근 일주일 안에 냉각 고장이 되풀이된 상황을 반영했습니다.'],
      ['down', '냉각압력 정비기준 드리프트', '냉각 압력은 정비 기준 안에 머문 상황을 가정했습니다.']
    ]
  },
  '07M01': {
    six: [
      ['up', '냉각압력 정비기준 드리프트', '냉각 압력이 정비 기준값에서 벗어난 상황을 가정했습니다.', 'sensor'],
      ['down', '냉각유량 6h 변동성', '같은 구간에서 냉각 유량 변동이 작은 상황을 가정했습니다.']
    ],
    day: [
      ['up', '냉각압력 정비기준 드리프트', '여러 측정 구간에서 압력 드리프트가 이어진 상황을 가정했습니다.', 'sensor'],
      ['down', '직전 냉각손실 경과시간', '최근 냉각 손실 이후 시간이 꽤 지난 상황을 가정했습니다.']
    ]
  },
  '09M02': {
    six: [
      ['up', '웨이퍼 회전각 6h 변동성', '최근 회전각이 평소보다 크게 흔들린 상황을 가정했습니다.', 'holder'],
      ['down', '냉각유량 6h 변동성', '직전 구간의 냉각 유량이 안정적인 상황을 가정했습니다.']
    ],
    day: [
      ['up', '웨이퍼 회전각 6h 변동성', '하루 동안 회전각 변동이 되풀이된 상황을 가정했습니다.', 'holder'],
      ['down', '냉각압력 정비기준 드리프트', '관찰 기간 동안 냉각 압력이 정비 기준 안에 머문 상황을 가정했습니다.']
    ]
  },
  normal: {
    six: [['down', '최근 냉각 신호 안정', '짧은 관측 구간의 유량과 압력이 안정적인 상황을 가정했습니다.']],
    day: [['down', '이상 징후 반복 빈도 낮음', '최근 하루 동안 냉각 신호의 반복적인 이상이 적은 상황을 가정했습니다.']]
  }
};

const horizonLabels = { six: '향후 6시간', day: '향후 24시간' };
const statusLabels = { attention: '확인 대상', work: '미완료 작업', total: '전체', normal: '정상', watch: '관찰', priority: '우선', idle: '대기' };
// 작업지시 상태 (예시). 상태를 바꾸던 다음 조치 카드는 legacy/removed-cards 에 보관했다.
// '미완료 작업' 필터를 위해, 예전에 그 카드에서 바꿔 브라우저에 남은 상태만 읽어 반영한다.
const workKey = moduleId => `wafers.option-2-split.work-order.${moduleId}`;
const workOrderStatusKeys = ['ordered', 'approval_pending', 'rejected', 'approved', 'completed', 'returned'];
function restoreWorkOrderStatus(module) {
  if (!module.workOrder) return;
  try {
    const saved = JSON.parse(localStorage.getItem(workKey(module.id)));
    if (workOrderStatusKeys.includes(saved?.status) && Array.isArray(saved.events)) module.workOrder.status = saved.status;
  } catch {
    // 저장 값을 못 읽으면 데이터의 상태 그대로
  }
}
// [기록 기준 시각] 서버 모드에서는 서버 데이터의 시각(화면 기준 시각)에 맞춰 기록한다.
// 서버 시각이 실제 날짜와 다르기 때문(예: 2000년) — 실제 지금으로 쓰면 기록이 목록 맨 위로 가고 차트에 못 올림
function boardNow() {
  const serverMode = window.wafersApi?.state?.mode === 'server';
  const base = serverMode ? Date.parse(demo.snapshot) : NaN;     // demo.snapshot = 고른 모듈의 as_of (KST)
  return Number.isFinite(base) ? new Date(base) : new Date();   // 없으면 실제 지금
}
// 지금 로그인한 사람 이름 (예시 계정 ID가 없으면 로그인 역할의 책임자)
function actorName() {
  let session = {};
  try { session = JSON.parse(sessionStorage.getItem('wafers.option-2.session')) ?? {}; } catch { /* 세션 없음 */ }
  return session.account || (demoUsers[session.role] ?? demoUsers.operations);
}

const byId = id => document.getElementById(id);
const compactDashboard = window.matchMedia('(max-width: 960px)');
const equipment = byId('equipment');
const modulePicker = byId('module-picker');
const modulePickerButton = modulePicker.querySelector('summary');
const canvas = byId('chart');
const chartSlot = byId('chart-slot');
const chartFigure = chartSlot.querySelector('.chart');
const chartExpand = byId('chart-expand');
const chartDialog = byId('chart-dialog');
const chartHistory = byId('chart-history');
const chartHistoryList = byId('chart-history-list');
const chartTable = byId('chart-table');
const chartTableToggle = byId('chart-table-toggle');
const trendTitleTools = byId('trend-title-tools');
const alarmTrigger = byId('trend-alarm-trigger');
const evidenceDrawer = byId('risk-evidence');
const filterPanel = byId('filter-panel');
const filterToggle = byId('filter-toggle');
const historyForm = byId('history-form');
const historyAdd = byId('history-add');
const historyFormError = byId('history-form-error');
const historyDateControls = byId('history-datetime-controls');
const historyDateButton = byId('history-date-button');
const historyCalendar = byId('history-calendar');
const historyCalendarDays = byId('history-calendar-days');
const historyCalendarLabel = new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', dateStyle: 'full' });
const calendarDayOffsets = new Map([['ArrowLeft', -1], ['ArrowRight', 1], ['ArrowUp', -7], ['ArrowDown', 7]]);
const logTypeLabels = new Map(Array.from(historyForm.elements.log_type.options, option => [option.value, option.textContent]));
const historyDrafts = new Map();
// 기준 시각: 재생 막대로 시점이 바뀌면 renderSnapshot()에서 다시 계산한다
let snapshotAt = Date.parse(demo.snapshot);
const hourMs = 3600000;
let from = snapshotAt - 24 * hourMs;
const filterButtons = new Map();
const equipmentGroups = new Map();
const moduleButtons = new Map();
const colors = getComputedStyle(document.documentElement);
const color = name => colors.getPropertyValue(name).trim();
let selected;
let marker = null;
let alarmMarkerButtons = [alarmTrigger];
let evidenceOpener;
let calendarCursor;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function riskText(value) {
  return Number.isFinite(value) ? `${value.toFixed(1)}%` : '—';
}

function dateText(value) {
  if (!value) return '';
  return `${value.slice(0, 10).replaceAll('-', '.')} ${value.slice(11, 16)}`.trim();   // 시각이 없으면 날짜만
}
// 밀리초 시각 → 'YYYY.MM.DD HH:MM' (KST)
const stampText = ms => `${kstDate.format(ms).replaceAll('-', '.')} ${kstTime.format(ms)}`;

function matchesFilter(module, status) {
  if (status === 'attention') return module.status === 'watch' || module.status === 'priority';
  if (status === 'work') {
    const workStatus = module.workOrder?.status;
    return Boolean(workStatus && workStatus !== 'returned');
  }
  return status === 'total' || module.status === status;
}

function arrangeDashboard() {
  const compact = compactDashboard.matches;
  const focused = document.activeElement;
  const equipmentStack = byId('equipment-stack');
  const trend = byId('trend');
  const trendTop = byId('trend-top');

  const riskBrief = byId('risk-brief');
  if (compact) {
    byId('history').before(riskBrief);
    byId('detail-stack').prepend(trendTop);
    modulePicker.append(equipment);
    if (equipment.contains(focused)) modulePicker.open = true;
  } else {
    equipmentStack.append(equipment, riskBrief);
    trend.prepend(trendTop);
  }

  equipmentStack.hidden = compact;
  modulePicker.hidden = !compact;
  trendTop.classList.toggle('trend', compact);
  byId('trend-title').textContent = compact ? '냉각 고장 위험도' : '냉각 고장 위험 추이';
  byId('trend-chart-title').hidden = !compact;
  trend.setAttribute('aria-labelledby', compact ? 'trend-chart-title' : 'trend-title');

  if (focused === modulePickerButton && !compact) {
    (moduleButtons.get(selected?.id) ?? filterToggle).focus({ preventScroll: true });
  } else if (document.activeElement !== focused) {
    focused?.focus({ preventScroll: true });
  }
}

function renderBoard() {
  ['attention', 'work', 'total', 'normal', 'watch', 'priority'].forEach(status => {
    const label = statusLabels[status];
    const count = demo.modules.filter(module => matchesFilter(module, status)).length;
    if (status === 'priority') byId('priority-count').textContent = count;
    const isWork = status === 'work';
    const item = element('li');
    const button = element('button', `status-${status}`);
    button.type = 'button';
    button.setAttribute('aria-controls', 'module-grid');
    button.setAttribute('aria-label', isWork ? `${label} ${count}건 보기` : `${label} 모듈 ${count}개 보기`);
    const value = element('strong', 'stat-value mono', isWork ? String(count) : String(count).padStart(2, '0'));
    if (isWork) value.append(element('span', 'stat-unit', '건'));
    button.append(element('span', 'stat-title', label), value);
    button.addEventListener('click', () => setFilter(status));
    filterButtons.set(status, button);
    item.append(button);
    byId('summary').append(item);
  });

  demo.modules.forEach(module => {
    const name = module.id.slice(0, 2);
    if (!equipmentGroups.has(name)) {
      const column = element('li', 'equipment-column');
      const heading = element('p', 'equipment-name');
      heading.append(element('b', 'mono', name), '호기');
      column.append(heading);
      equipmentGroups.set(name, column);
      byId('module-grid').append(column);
    }

    const button = element('button', `module status-${module.status}`);
    button.type = 'button';
    button.setAttribute('aria-label', `${module.id} ${statusLabels[module.status]}${module.status === 'idle' ? ' · 비가동, 위험도 판단 보류' : ''}`);
    if (module.status === 'idle') button.title = '대기: 비가동이라 위험도 판단을 보류한 상태';   // 마우스를 올리면 뜻 표시
    button.setAttribute('aria-controls', 'trend-top risk-brief trend history');
    button.append(element('b', 'mono', module.id.slice(2)), element('span', null, statusLabels[module.status]));
    button.addEventListener('click', () => {
      showModule(module);
      if (compactDashboard.matches && modulePicker.open) {
        modulePicker.open = false;
        modulePickerButton.focus();
      }
    });
    moduleButtons.set(module.id, button);
    equipmentGroups.get(name).append(button);
  });
}

// keepId: 필터에 안 맞아도 계속 보여 줄 모듈 (재생 중 다시 그릴 때 보던 모듈)
function setFilter(status, announce = true, keepId = null) {
  const label = statusLabels[status];
  byId('equipment-layout').classList.toggle('is-filtered', status !== 'total');
  byId('filter-label').textContent = status === 'total' ? '상태 필터' : `상태 필터 · ${label}`;
  filterButtons.forEach((button, key) => button.setAttribute('aria-pressed', String(key === status)));

  const kept = demo.modules.find(module => module.id === keepId && !matchesFilter(module, status));   // 필터 밖이지만 유지할 모듈
  const matches = demo.modules.filter(module => matchesFilter(module, status) || module === kept);
  const matchingIds = new Set(matches.map(module => module.id));
  const matchingGroups = new Set(matches.map(module => module.id.slice(0, 2)));
  moduleButtons.forEach((button, id) => { button.hidden = !matchingIds.has(id); });
  equipmentGroups.forEach((column, name) => { column.hidden = !matchingGroups.has(name); });

  const hasMatches = matches.length > 0;
  const overview = `${label} · ${matchingGroups.size}호기, 모듈 ${matches.length - (kept ? 1 : 0)}개${kept ? ` · ${kept.id}는 보던 모듈이라 유지` : ''}`;
  const emptyMessage = status === 'attention' ? '현재 관찰·우선 점검 대상 없음'
    : status === 'work' ? '현재 미완료 작업 없음'
    : '해당 상태의 모듈이 없습니다.';
  byId('equipment-note').textContent = overview;
  byId('equipment-note').hidden = !hasMatches;
  byId('module-grid').hidden = !hasMatches;
  byId('equipment-empty').textContent = emptyMessage;
  byId('equipment-empty').hidden = hasMatches;

  if (!matchingIds.has(selected?.id)) {
    showModule(matches.find(module => module.id === demo.defaultModule) ?? matches[0], false);
  }
  if (announce) {
    byId('announcement').textContent = selected ? `${overview}. ${selected.id}의 위험도를 표시합니다.` : emptyMessage;
  }
}

function setReading(id, value) {
  const reading = byId(id);
  const available = Number.isFinite(value);
  reading.textContent = available ? value.toFixed(1) : '—';
  if (available) reading.append(element('span', 'risk-unit', '%'));
}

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
// ===== 판정 진행 상태 (alarm_states) =====
// 각 예측 구간: 경보 유지 중 → 유지 종료 시각 / 연속 초과 중 → n/기준회 / 그 외 → 기준 미만
function renderReadingState(horizon, module) {
  const line = byId(`state-${horizon}`);
  const value = module?.[horizon];
  line.hidden = !Number.isFinite(value);
  if (line.hidden) return;
  const state = module.alarmState ?? {};
  const steps = demo.model.debounceSteps;
  const until = horizon === 'six' ? state.p1ActiveUntil : state.p2ActiveUntil;
  const consec = (horizon === 'six' ? state.p1Consec : state.p2Consec) ?? 0;
  line.className = 'reading-state';
  line.replaceChildren();
  if (until) {
    // 경보가 유지 중이면 종료 시각을 먼저 보여준다.
    line.classList.add('is-active', module.status === 'priority' ? 'status-priority' : 'status-watch');
    line.append(`경보 유지 · ${kstTime.format(Date.parse(until))}까지`);
    line.title = `발령 후 ${demo.model.cooldownHours}시간 동안 경보를 유지합니다.`;
  } else if (consec > 0) {
    // 기준을 넘은 횟수를 점으로 보여주고, 발령까지 남은 횟수를 적는다.
    line.classList.add('is-counting');
    const dots = element('span', 'consec-dots');
    dots.setAttribute('aria-hidden', 'true');
    for (let step = 0; step < steps; step += 1) dots.append(element('i', step < consec ? 'on' : ''));
    const left = steps - consec;
    // 발령 조건을 채웠지만 6시간 경보가 이미 유지 중이면 그 경보로 함께 관리한다.
    const note = left > 0 ? ` · ${left}회 더 넘으면 발령` : state.p1ActiveUntil ? ' · 6시간 경보로 관리' : '';
    line.append(dots, `기준 초과 ${consec}/${steps}회${note}`);
    line.title = `${steps}회 연속으로 기준을 넘으면 경보가 발령됩니다.`;
  } else {
    line.append('기준 미만');
    line.title = '';
  }
}

function renderAlarmState(module) {
  renderReadingState('six', module);
  renderReadingState('day', module);
  // 고압 재가동 규칙(R2·R4)이 유지 중이면 경보와 별도로 한 줄 표시
  const state = module?.alarmState ?? {};
  const rules = [['R2', state.r2ActiveUntil], ['R4', state.r4ActiveUntil]].filter(([, until]) => until);
  const ruleLine = byId('rule-state');
  ruleLine.hidden = rules.length === 0;
  ruleLine.textContent = rules.map(([name, until]) => `고압 재가동 규칙 ${name} 관찰 · ${kstTime.format(Date.parse(until))}까지`).join(' / ');
}

// 이 모듈·예측 구간의 기여 요인 (모듈 자체 요인 → 상태 공통 예시 순)
function factorsFor(module, horizon) {
  const own = demoFactors[module?.id]?.[horizon];
  return { own, factors: own ?? demoFactors[module?.status]?.[horizon] ?? [] };
}
function updateReading(horizon, value) {
  setReading(`risk-${horizon}`, value);
  const trigger = byId(`evidence-trigger-${horizon}`);
  const available = Number.isFinite(value);
  const hasFactors = factorsFor(selected, horizon).factors.length > 0;
  trigger.querySelector('.risk-hint').textContent = hasFactors ? '근거 보기' : '근거 보기 · 요인 없음';   // 열기 전에 요인 유무를 알림
  trigger.disabled = !available;
  if (available) trigger.setAttribute('aria-describedby', 'trend-prediction');
  else trigger.removeAttribute('aria-describedby');
  trigger.setAttribute('aria-label', available
    ? `${horizonLabels[horizon]} 위험도 ${riskText(value)} 산출 근거 보기`
    : `${horizonLabels[horizon]} 위험도 데이터 없음`);
  return available;
}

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

function showModule(module, announce = true) {
  const moduleChanged = selected?.id !== module?.id;
  clearMarker(false);
  selected = module;
  window.wafersApi?.onSelect?.(module);   // 서버 연결 층: 이 모듈의 현재 시점 추이가 없으면 받아 온다 (없으면 무시)
  if (moduleChanged) {
    setHistoryFormOpen(false);
    historyFilter = 'all';
  }
  historyAdd.disabled = !selected;
  moduleButtons.forEach((button, id) => button.setAttribute('aria-pressed', String(id === module?.id)));
  const heading = byId('trend-module');
  heading.replaceChildren();
  if (module) {
    heading.append(element('span', 'module-id mono', module.id), element('span', `status-tag status-${module.status}`, statusLabels[module.status]));
    if (module.action) heading.append(element('span', 'trend-context', module.action));
    // 대기 = 서버 hold: 30분 이상 비가동이라 위험도 판단을 보류한 상태
    else if (module.status === 'idle') heading.append(element('span', 'trend-context', window.wafersApi?.state?.mode === 'server' ? '30분 이상 비가동 · 위험도 판단 보류' : '비가동 · 위험도 판단 보류'));
  }

  const alarm = module?.alarm;
  const alarmTime = byId('trend-alarm-time');
  alarmTime.dateTime = alarm?.firedAt ?? '';
  alarmTime.textContent = alarm ? kstTime.format(Date.parse(alarm.firedAt)) : '';
  byId('trend-alarm-risk').textContent = alarm ? riskText(alarm.six) : '';
  byId('trend-alarm').hidden = !alarm;
  renderAlarmAck(alarm);

  const hasSix = updateReading('six', module?.six);
  const hasDay = updateReading('day', module?.day);
  const chartTrends = module ? getChartTrends(module) : [];
  const hasRisk = hasSix || hasDay || chartTrends.length > 0;   // 현재값이 없어도 추이가 있으면 차트를 그림
  renderAlarmState(module);
  trendTitleTools.hidden = !hasRisk;
  const emptyMessage = module ? '예측 데이터 없음' : '표시할 모듈이 없습니다.';
  const summary = hasRisk ? [
    `${module.id} 최근 24시간 냉각 고장 위험 추이.`,
    `향후 6시간 위험도 ${hasSix ? riskText(module.six) : '데이터 없음'}, 향후 24시간 위험도 ${hasDay ? riskText(module.day) : '데이터 없음'}.`,
    hasSix ? `6시간 기준 ${riskText(demo.limits.six)}.` : '',
    hasDay ? `24시간 기준 ${riskText(demo.limits.day)}.` : ''
  ].filter(Boolean).join(' ') : module ? `${module.id} ${emptyMessage}` : emptyMessage;
  canvas.hidden = !hasRisk;
  alarmTrigger.disabled = !canMarkTime(alarm?.firedAt);
  canvas.setAttribute('aria-label', summary);
  byId('chart-empty').hidden = hasRisk;
  byId('chart-empty').textContent = emptyMessage;
  byId('chart-caption').hidden = !hasRisk;
  byId('limit-six').hidden = !chartTrends.some(trend => trend.horizon === 'six');
  byId('limit-day').hidden = !chartTrends.some(trend => trend.horizon === 'day');
  if (!hasRisk) setChartTableOpen(false);
  else if (!chartTable.hidden) renderChartTable();
  renderRiskBrief(module);
  renderHistory();
  drawChart();
  if (announce) byId('announcement').textContent = summary;
}

// ===== 위험도 변화 · 권장 조치 카드 (예전 다음 조치 카드 자리) =====
// 읽기 데이터만 쓴다: 6시간 위험도 시계열(hourlySix, 1시간 간격 · 마지막 점 = 화면 기준 시각), 활성 경보, 경보 상세 권장 조치.
// 재생 막대로 시점을 바꾸면 refreshBoard → showModule 로 다시 불려 그 시점 기준으로 계산된다.
const RISK_DELTA_HOURS = 6;   // 증감 비교 기준: 몇 시간 전과 비교할지 (1~24). 바꾸면 문구도 함께 바뀐다
const RISK_FLAT = 0.05;       // 이보다 작은 변화(%p)는 '변화 없음'

// 순수 계산: { now, base, delta } (없는 값은 null)
function riskChange(module, hours = RISK_DELTA_HOURS) {
  const values = Array.isArray(module?.hourlySix) ? module.hourlySix : [];
  const last = values.length ? values[values.length - 1] : null;
  const now = Number.isFinite(module?.six) ? module.six : Number.isFinite(last) ? last : null;
  const baseValue = values.length > hours ? values[values.length - 1 - hours] : null;
  const base = Number.isFinite(baseValue) ? baseValue : null;
  return { now, base, delta: now != null && base != null ? now - base : null };
}

// 경과 시간 문구: 45분 / 3시간 20분 / 2일 5시간
function elapsedText(ms) {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  if (minutes < 60) return `${minutes}분`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간${minutes % 60 ? ` ${minutes % 60}분` : ''}`;
  return `${Math.floor(hours / 24)}일${hours % 24 ? ` ${hours % 24}시간` : ''}`;
}

function renderRiskBrief(module) {
  const serverMode = window.wafersApi?.state?.mode === 'server';
  byId('risk-brief-module').textContent = module?.id ?? '';
  byId('risk-brief-delta-label').textContent = `${RISK_DELTA_HOURS}시간 전 대비`;
  byId('risk-brief-summary').hidden = !module;

  // 위: 현재값 · 증감 · 경보 경과
  const { now, base, delta } = riskChange(module);
  byId('risk-brief-now').textContent = now != null ? riskText(now) : module?.status === 'idle' ? '판단 보류' : '—';
  const change = byId('risk-brief-change');
  change.replaceChildren();
  change.className = 'risk-brief-change';
  if (delta == null) {
    change.textContent = now == null ? '비교 불가' : `${RISK_DELTA_HOURS}시간 전 값 없음`;
  } else if (Math.abs(delta) < RISK_FLAT) {
    change.textContent = '변화 없음';
  } else {
    const up = delta > 0;
    change.classList.add(up ? 'is-up' : 'is-down');
    const arrow = element('span', 'effect-arrow', up ? '▲' : '▼');
    arrow.setAttribute('aria-hidden', 'true');
    change.append(arrow, `${Math.abs(delta).toFixed(1)}%p ${up ? '증가' : '감소'}`);
  }
  const baseLine = byId('risk-brief-base');
  baseLine.textContent = base != null ? `${kstTime.format(snapshotAt - RISK_DELTA_HOURS * hourMs)} 기준 ${riskText(base)}` : '';
  baseLine.hidden = base == null;

  const alarm = module?.alarm;
  const alarmText = byId('risk-brief-alarm');
  alarmText.replaceChildren();
  const firedAt = Date.parse(alarm?.firedAt ?? '');
  if (alarm && Number.isFinite(firedAt)) {
    alarmText.append(element('strong', null, `발령 후 ${elapsedText(snapshotAt - firedAt)} 경과`),
      element('div', 'muted', `${alarm.id != null ? `경보 #${alarm.id} · ` : ''}${stampText(firedAt)} 발령${Number.isFinite(alarm.six) ? ` · 당시 ${riskText(alarm.six)}` : ''}`));
  } else if (module?.status === 'idle') {
    alarmText.append(element('span', 'muted', serverMode ? '30분 이상 비가동 · 경보 판단 보류' : '비가동 · 경보 판단 보류'));
  } else {
    alarmText.append(element('span', 'muted', module ? '활성 경보 없음' : ''));
  }

  // 아래: 권장 조치 (경보 상세 상위 원인 부위 3곳)
  const advice = alarm ? module.alarmAdvice : null;
  const items = Array.isArray(advice) ? advice.slice(0, 3) : [];
  byId('risk-brief-list').replaceChildren(...items.map(item => {
    const li = element('li');
    li.append(element('strong', null, item.subsystem), element('span', 'share', `위험 비중 ${item.share}`),
      element('p', null, item.action || '권장 조치 정보 없음 · 부위 점검'));
    return li;
  }));
  byId('risk-brief-list').hidden = !items.length;
  byId('risk-brief-advice-note').textContent = items.length ? (serverMode ? '경보 상세 기준 상위 원인 부위' : '예시 · 경보 상세 기준 상위 원인 부위') : '';
  const empty = byId('risk-brief-empty');
  empty.hidden = items.length > 0;
  empty.textContent = !module ? '선택할 수 있는 모듈이 없습니다.'
    : module.status === 'idle' && !alarm ? '비가동이라 위험도 판단을 보류한 모듈입니다. 권장 조치가 없습니다.'
    : !alarm ? '활성 경보가 없어 권장 조치가 없습니다. 경보가 발령되면 경보 상세의 원인 부위와 권장 조치를 보여 줍니다.'
    : !Array.isArray(advice) ? '경보 상세를 아직 받지 못해 권장 조치를 표시할 수 없습니다.'
    : '경보 상세에 위험을 올린 원인 부위(요인)가 없어 권장 조치를 정할 수 없습니다.';
}

// ===== 조치 기록 보강 =====
const maintStatuses = {
  progress: { label: '진행 중', tone: 'watch' },
  hold: { label: '보류', tone: 'idle' },
  done: { label: '완료', tone: 'normal' }
};
const historyFilters = {
  all: { label: '전체', match: () => true },
  open: { label: '진행 중·보류', match: record => record.status === 'progress' || record.status === 'hold' },
  alarm: { label: '경보 관련', match: record => Boolean(record.alarmId) }
};
let historyFilter = 'all';

function renderHistoryFilter(records) {
  // 필터 버튼마다 해당 기록 수를 함께 보여준다
  byId('history-filter').replaceChildren(...Object.entries(historyFilters).map(([key, filter]) => {
    const button = element('button', 'history-control', `${filter.label} ${records.filter(filter.match).length}`);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(key === historyFilter));
    button.setAttribute('aria-controls', 'history-list');
    button.addEventListener('click', () => {
      historyFilter = key;
      clearMarker();
      renderHistory();
      byId('history-filter').querySelector('[aria-pressed="true"]').focus();
    });
    return button;
  }));
  byId('history-filter').hidden = records.length === 0;
}

let lastDeleted = null;   // 방금 지운 기록 { key, value, moduleId, title, timer } — 되돌리기용
function deleteHistory(key, title) {
  let value = null;
  try {
    value = localStorage.getItem(key);          // 되돌리기 위해 지우기 전 내용을 보관
    localStorage.removeItem(key);
  } catch {
    // 지울 수 없는 환경이면 목록만 다시 그린다
  }
  clearTimeout(lastDeleted?.timer);
  lastDeleted = value ? { key, value, moduleId: selected.id, title } : null;
  if (lastDeleted) lastDeleted.timer = setTimeout(() => { lastDeleted = null; renderHistory(); }, 10000);   // 10초 뒤 안내 사라짐
  clearMarker();
  renderHistory();
  byId('announcement').textContent = `${selected.id} ${title} 기록을 삭제했습니다. 10초 안에 되돌릴 수 있습니다.`;
  (byId('history-undo-button') ?? historyAdd).focus();
}
function undoDeleteHistory() {
  if (!lastDeleted) return;
  try { localStorage.setItem(lastDeleted.key, lastDeleted.value); } catch { /* 저장 못 하면 그대로 */ }
  const { title } = lastDeleted;
  clearTimeout(lastDeleted.timer);
  lastDeleted = null;
  renderHistory();
  byId('announcement').textContent = `${title} 기록을 되돌렸습니다.`;
  historyAdd.focus();
}

// 고른 모듈의 조치 기록 (예시·서버 기록 + 브라우저 저장 기록). 최신순.
function moduleRecords(module) {
  // 예시 기록(배열)과 브라우저 저장 기록(객체)을 같은 모양으로 맞춘다
  const examples = (module?.history ?? []).map(([time, title, detail, alarm, meta = {}]) => ({ time, title, detail, alarm, ...meta }));
  const everyRecord = module ? [...examples, ...savedHistory(module.id)] : [];
  // 서버 모드에서는 화면 기준 시각(재생 시점) 이후의 기록을 숨긴다 — 그 시점에는 아직 없던 기록이므로
  const serverMode = window.wafersApi?.state?.mode === 'server';
  const allRecords = serverMode ? everyRecord.filter(record => !(Date.parse(record.time) > snapshotAt + 59999)) : everyRecord;   // 분 단위 표기라 1분 여유
  allRecords.sort((a, b) => Date.parse(b.time) - Date.parse(a.time) || flowRank(b) - flowRank(a));
  closeFinishedRecords(allRecords, module);
  return { everyRecord, allRecords };
}

// ===== 정비 진행 단계 (조치 기록 정렬·완료 처리용) =====
// 다음 조치 제안(이 단계로 다음 할 일을 고르던 부분)은 legacy/removed-cards/next-action-card.js 에 보관했다.
const RETURN_TAG = '[가동 복귀 확인]';   // 가동 복귀 확인 기록 = 작업 구분 '기타' + 이 머리말
const flowSteps = {
  depart: { rank: 1, label: '정비 출발' },
  arrive: { rank: 2, label: '현장 도착' },
  inspect: { rank: 3, label: '점검·조치' },
  done: { rank: 4, label: '조치 완료' },
  return: { rank: 5, label: '가동 복귀 확인' }
};

// 기록 1건의 작업 구분 → 진행 단계. 모르는 값·기타는 'other' (가동 복귀 확인 머리말이면 'return')
function recordStep(record) {
  if (record.kind === 'alarm') return 'alarm';
  const type = record.logType ?? [...logTypeLabels].find(([, label]) => label === record.title)?.[0];
  if (type === 'other' && String(record.detail ?? '').startsWith(RETURN_TAG)) return 'return';
  return flowSteps[type] ? type : 'other';
}
function flowRank(record) {
  return flowSteps[recordStep(record)]?.rank ?? 0;
}

// 같은 경보에 완료 기록이 있으면 그보다 앞선 진행 중·보류 기록은 닫힌 것으로 본다 (표시 상태 = 완료)
// 상향 경보(활성)와 그 이전(상위) 경보는 같은 건으로 묶는다
function closeFinishedRecords(records, module) {
  const alarm = module?.alarm;
  const group = id => (alarm?.parentId != null && String(id) === String(alarm.parentId) ? String(alarm.id) : String(id));
  const lastDone = new Map();
  records.forEach(record => {
    const step = recordStep(record);
    if (record.alarmId == null || (step !== 'done' && step !== 'return')) return;
    const at = Date.parse(record.time);
    if (!(lastDone.get(group(record.alarmId)) >= at)) lastDone.set(group(record.alarmId), at);
  });
  records.forEach(record => {
    // 가동 복귀 확인 기록(작업 구분 기타 + 머리말)은 제목·상태를 그 뜻대로 보여 준다
    if (recordStep(record) === 'return') Object.assign(record, { title: flowSteps.return.label, status: 'done' });
    if (record.kind === 'alarm' || record.alarmId == null || record.status === 'done') return;
    const doneAt = lastDone.get(group(record.alarmId));
    if (doneAt >= Date.parse(record.time) && ['depart', 'arrive', 'inspect', 'other'].includes(recordStep(record))) {
      record.status = 'done';
      record.closedByDone = true;
    }
  });
}

function renderHistory() {
  const list = byId('history-list');
  list.replaceChildren();
  chartHistoryList.replaceChildren();
  alarmMarkerButtons = [alarmTrigger];
  byId('history-module').textContent = selected ? `${selected.id} · 조치 시각 KST` : '';
  const { everyRecord, allRecords } = moduleRecords(selected);
  const futureCount = everyRecord.length - allRecords.length;
  renderHistoryFilter(allRecords);
  const records = allRecords.filter(record => historyFilters[historyFilter].match(record));
  if (!records.length) list.append(element('li', 'history-empty', allRecords.length ? `${historyFilters[historyFilter].label} 기록이 없습니다.` : '등록된 조치 기록이 없습니다.'));

  records.forEach(({ time, title, detail, alarm, operator, status, alarmId, kind, key }) => {
    const canMark = canMarkTime(time);
    const item = element('li');
    const record = element(canMark ? 'button' : 'div', canMark ? 'record record-button' : 'record');
    const date = element('time', 'mono', dateText(time));
    date.dateTime = time;
    record.append(date, element('strong', 'record-event', title), element('span', 'record-detail', detail));
    // 메타 줄: 처리 상태 · 작성자 · 연결된 경보 · 저장 위치
    const meta = element('span', 'record-meta');
    if (kind === 'alarm') meta.append(element('span', 'status-tag status-priority', '경보'));
    else if (status) meta.append(element('span', `status-tag status-${maintStatuses[status].tone}`, maintStatuses[status].label));
    if (operator) meta.append(element('span', null, operator));
    if (alarmId && kind !== 'alarm') meta.append(element('span', 'record-alarm', `경보 #${alarmId}`));
    if (key) meta.append(element('span', 'record-saved','시스템'));
    record.append(meta);
    if (canMark) {
      record.type = 'button';
      record.setAttribute('aria-pressed', 'false');
      record.setAttribute('aria-controls', 'chart chart-marker');
      record.append(element('span', 'record-arrow', '차트에 표시 ↑'));
      const buttons = [record];
      if (alarm) {
        buttons.push(alarmTrigger);
        alarmMarkerButtons = buttons;
      }
      record.addEventListener('click', () => toggleMarker(record, buttons, time, title, alarm));

      if (chartHistoryList.childElementCount < 3) {
        const summary = element('button', 'history-control chart-history-button');
        summary.type = 'button';
        summary.setAttribute('aria-pressed', 'false');
        summary.setAttribute('aria-controls', 'chart chart-marker');
        const shortDate = element('time', 'mono', dateText(time).slice(5));
        shortDate.dateTime = time;
        summary.append(shortDate, element('strong', null, title));
        buttons.push(summary);
        summary.addEventListener('click', () => toggleMarker(summary, buttons, time, title, alarm));
        const summaryItem = element('li');
        summaryItem.append(summary);
        chartHistoryList.append(summaryItem);
      }
    }
    item.append(record);
    if (key) {
      // 브라우저에 저장한 시안 기록만 삭제할 수 있다
      item.classList.add('has-delete');
      const remove = element('button', 'record-delete', '삭제');
      remove.type = 'button';
      remove.setAttribute('aria-label', `${dateText(time)} ${title} 기록 삭제`);
      remove.addEventListener('click', () => deleteHistory(key, title));
      item.append(remove);
    }
    list.append(item);
  });
  // 방금 지운 기록이 있으면 목록 맨 위에 되돌리기 안내
  if (lastDeleted && lastDeleted.moduleId === selected?.id) {
    const undo = element('li', 'history-undo');
    const button = element('button', 'history-control', '되돌리기');
    button.type = 'button';
    button.id = 'history-undo-button';
    button.addEventListener('click', undoDeleteHistory);
    undo.append(element('span', null, `"${lastDeleted.title}" 기록을 삭제했습니다.`), button);
    list.prepend(undo);
  }
  if (futureCount) list.append(element('li', 'history-future', `재생 시점 이후 기록 ${futureCount}건은 숨겼습니다.`));   // 숨긴 수 안내
  byId('chart-history-empty').hidden = chartHistoryList.childElementCount !== 0;
}

// ===== 경보 확인 (alarms.ack_by, ack_at) =====
// 시안에서는 브라우저에 저장한다. 실제 연동 시 경보 확인 API로 바꾼다.
const ackKey = alarmId => `wafers.option-2-split.alarm-ack.${alarmId}`;

function readAck(alarm) {
  if (!alarm?.id) return null;
  try {
    const ack = JSON.parse(localStorage.getItem(ackKey(alarm.id)));
    // 확인자와 시각이 모두 있어야 유효한 확인 기록으로 본다.
    return typeof ack?.ack_by === 'string' && Number.isFinite(Date.parse(ack?.ack_at)) ? ack : null;
  } catch {
    return null;
  }
}

function renderAlarmAck(alarm) {
  const box = byId('alarm-ack');
  box.hidden = !alarm?.id;
  if (!alarm?.id) return;
  const ack = readAck(alarm);
  // 확인 전: 미확인 표시 + 버튼 / 확인 후: 확인자·시각 + 취소
  byId('alarm-ack-pending').hidden = Boolean(ack);
  byId('alarm-ack-button').hidden = Boolean(ack);
  byId('alarm-ack-state').hidden = !ack;
  byId('alarm-ack-undo').hidden = !ack;
  if (!ack) return;
  byId('alarm-ack-by').textContent = ack.ack_by;
  const ackAt = byId('alarm-ack-at');
  ackAt.dateTime = ack.ack_at;
  // 'YYYY.MM.DD HH:MM' 형태로 표시 (발령 시각과 같은 KST 기준)
  ackAt.textContent = stampText(Date.parse(ack.ack_at));
}

function setAlarmAck(acknowledged) {
  const alarm = selected?.alarm;
  if (!alarm?.id) return;
  try {
    if (acknowledged) {
      // 확인자는 로그인한 계정, 시각은 누른 시점의 화면 기준 시각
      const ack = { alarm_id: alarm.id, ack_by: actorName(), ack_at: boardNow().toISOString() };   // 확인 시각도 화면 기준 시각
      localStorage.setItem(ackKey(alarm.id), JSON.stringify(ack));
    } else {
      localStorage.removeItem(ackKey(alarm.id));
    }
  } catch {
    // 저장할 수 없는 환경에서도 화면은 그대로 동작한다.
  }
  renderAlarmAck(alarm);
  byId('announcement').textContent = acknowledged ? `${selected.id} 경보를 확인했습니다.` : `${selected.id} 경보 확인을 취소했습니다.`;
  // 버튼이 사라지므로 키보드 초점을 바뀐 위치로 옮긴다.
  byId(acknowledged ? 'alarm-ack-undo' : 'alarm-ack-button').focus();
}

function historyPrefix(moduleId) {
  return `wafers.option-2-split.maintenance-log.${moduleId}.`;
}

function savedHistory(moduleId) {
  try {
    return Object.keys(localStorage).filter(key => key.startsWith(historyPrefix(moduleId))).flatMap(key => {
      try {
        const log = JSON.parse(localStorage.getItem(key));
        const title = logTypeLabels.get(log?.log_type);
        if (title && typeof log.logged_at === 'string' && Number.isFinite(Date.parse(log.logged_at)) && typeof log.content === 'string') {
          // 이전 버전 기록에는 상태·작성자가 없으므로 작업 구분으로 상태를 추정한다
          const status = maintStatuses[log.maint_status] ? log.maint_status : log.log_type === 'done' ? 'done' : 'progress';
          return [{ time: log.logged_at, title, detail: log.content, status, operator: log.operator ?? demoUsers.maintenance, alarmId: log.alarm_id ?? null, logType: log.log_type, key }];
        }
      } catch {
        // 읽을 수 없는 기록은 목록에서 건너뛴다.
      }
      return [];
    });
  } catch {
    return [];
  }
}

function setHistoryDate(value) {
  historyForm.elements.logged_on.value = value;
  byId('history-date-value').textContent = value.replaceAll('-', '.');
}

function renderHistoryCalendar(moveFocus = false) {
  const first = new Date(calendarCursor);
  first.setUTCDate(1);
  const month = first.getUTCMonth();
  const today = kstDate.format(boardNow());   // 달력의 '오늘' 표시도 화면 기준 날짜로
  const selectedDate = historyForm.elements.logged_on.value;
  byId('history-calendar-month').textContent = `${first.getUTCFullYear()}년 ${month + 1}월`;

  const days = document.createDocumentFragment();
  for (let i = 0; i < first.getUTCDay(); i++) days.append(element('span'));
  for (const date = new Date(first); date.getUTCMonth() === month; date.setUTCDate(date.getUTCDate() + 1)) {
    const value = date.toISOString().slice(0, 10);
    const button = element('button', 'history-calendar-day mono', String(date.getUTCDate()));
    button.type = 'button';
    button.dataset.date = value;
    button.tabIndex = date.getUTCDate() === calendarCursor.getUTCDate() ? 0 : -1;
    button.setAttribute('aria-label', historyCalendarLabel.format(date));
    button.setAttribute('aria-pressed', String(value === selectedDate));
    if (value === today) button.setAttribute('aria-current', 'date');
    days.append(button);
  }
  historyCalendarDays.replaceChildren(days);
  if (moveFocus) historyCalendarDays.querySelector('[tabindex="0"]').focus({ preventScroll: true });
}

function setHistoryCalendarOpen(open) {
  historyCalendar.hidden = !open;
  historyDateButton.setAttribute('aria-expanded', String(open));
  if (!open) return;

  calendarCursor = new Date(`${historyForm.elements.logged_on.value}T00:00:00Z`);
  historyCalendar.classList.remove('is-above');
  renderHistoryCalendar();
  const bounds = historyCalendar.getBoundingClientRect();
  historyCalendar.classList.toggle('is-above', bounds.bottom > window.innerHeight && historyDateButton.getBoundingClientRect().top > bounds.height + 6);
  historyCalendarDays.querySelector('[tabindex="0"]').focus({ preventScroll: true });
}

function shiftHistoryMonth(offset) {
  calendarCursor.setUTCDate(1);
  calendarCursor.setUTCMonth(calendarCursor.getUTCMonth() + offset);
  renderHistoryCalendar();
}

function rememberHistoryDraft() {
  if (!selected || historyForm.hidden) return;
  const { logged_on, logged_time, log_type, content, maint_status, link_alarm } = historyForm.elements;
  historyDrafts.set(selected.id, {
    date: logged_on.value,
    time: logged_time.value,
    type: log_type.value,
    status: maint_status.value,
    linkAlarm: link_alarm.checked,
    content: content.value
  });
}

function setHistoryFormOpen(open) {
  const draft = historyDrafts.get(selected?.id);
  setHistoryCalendarOpen(false);
  historyForm.hidden = !open;
  historyAdd.setAttribute('aria-expanded', String(open));
  historyAdd.textContent = !open && draft ? '초안 이어쓰기' : '+ 조치 기록';
  historyFormError.hidden = true;
  historyForm.reset();
  if (!open) return;

  const { logged_time, log_type, content, maint_status, link_alarm } = historyForm.elements;
  // 선택한 모듈에 경보가 있으면 '경보 연결' 체크를 보여준다
  const alarm = selected?.alarm;
  byId('history-link-alarm').hidden = !alarm;
  byId('history-link-alarm-text').textContent = alarm ? `${kstTime.format(Date.parse(alarm.firedAt))} 경보(#${alarm.id})와 연결` : '';
  if (draft) {
    setHistoryDate(draft.date);
    logged_time.value = draft.time;
    log_type.value = draft.type;
    maint_status.value = draft.status ?? 'progress';
    link_alarm.checked = draft.linkAlarm ?? true;
    content.value = draft.content;
  } else {
    const now = boardNow();   // 새 조치 기록의 기본 날짜·시각 = 화면 기준 시각
    setHistoryDate(kstDate.format(now));
    logged_time.value = kstTime.format(now);
  }
  historyDateButton.focus();
}

function submitHistory(event) {
  event.preventDefault();
  if (!selected || historyForm.hidden) return;
  const { logged_on, logged_time, log_type, content } = historyForm.elements;
  const note = content.value.trim();
  if (!note) {
    historyFormError.textContent = '조치 내용을 입력해 주세요.';
    historyFormError.hidden = false;
    content.focus();
    return;
  }

  const { maint_status, link_alarm } = historyForm.elements;
  // 작성자는 로그인한 계정(결재 처리와 같은 이름), 경보 연결은 체크했을 때만
  const record = {
    logged_at: `${logged_on.value}T${logged_time.value}+09:00`, log_type: log_type.value, content: note,
    maint_status: maint_status.value, operator: actorName(),
    alarm_id: selected.alarm && link_alarm.checked ? selected.alarm.id : null
  };
  try {
    const key = historyPrefix(selected.id) + crypto.getRandomValues(new Uint32Array(4)).join('-');
    localStorage.setItem(key, JSON.stringify(record));
  } catch {
    historyFormError.textContent = '브라우저에 저장할 수 없습니다. 입력한 내용은 복사하거나 다시 저장할 수 있습니다.';
    historyFormError.hidden = false;
    return;
  }
  historyDrafts.delete(selected.id);
  setHistoryFormOpen(false);
  clearMarker();
  renderHistory();
  byId('announcement').textContent = `${selected.id} 조치 기록을 저장했습니다.`;
  historyAdd.focus();
}

function canMarkTime(time) {
  const timestamp = Date.parse(time);
  return !canvas.hidden && timestamp >= from && timestamp <= snapshotAt;
}

function toggleMarker(button, buttons, time, title, alarm) {
  if (marker?.buttons === buttons) {
    clearMarker();
    return;
  }
  clearMarker(false);
  const issuedRisk = alarm ? riskText(alarm.six) : '';
  marker = { timestamp: Date.parse(time), button, buttons, issuedRisk };
  buttons.forEach(trigger => trigger.setAttribute('aria-pressed', 'true'));
  const note = byId('chart-marker');
  note.textContent = `${dateText(time)} KST · ${title}${issuedRisk ? ` · 당시 6시간 ${issuedRisk}` : ''}`;
  note.hidden = false;
  canvas.setAttribute('aria-describedby', 'chart-period chart-marker');
  drawChart();
  if (chartDialog.open) {
    canvas.scrollIntoView({ block: 'nearest' });
    return;
  }
  canvas.focus({ preventScroll: true });
  byId('trend').scrollIntoView({ block: 'start' });
}

function clearMarker(redraw = true) {
  if (!marker) return;
  marker.buttons.forEach(button => button.setAttribute('aria-pressed', 'false'));
  marker = null;
  const note = byId('chart-marker');
  note.hidden = true;
  note.textContent = '';
  canvas.setAttribute('aria-describedby', 'chart-period');
  if (redraw) drawChart();
}

const kstTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const kstDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
const kstDay = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', day: 'numeric' });

function getChartTrends(module) {
  // 추이 데이터가 없으면 현재값 표시(끝점)만 그린다. (예전의 상태별 비율 곡선은 legacy/removed-cards/misc.js)
  return [
    {
      horizon: 'day', latest: module.day, values: module.hourlyDay,
      tone: color('--day'), shape: 'diamond', fill: 'rgba(159, 200, 252, .22)',
      limit: demo.limits.day, limitTone: '#a2aebb', dash: [2, 5]
    },
    {
      horizon: 'six', latest: module.six, values: module.hourlySix,
      tone: color('--six'), shape: 'circle', fill: 'rgba(215, 246, 138, .17)',
      limit: demo.limits.six, limitTone: '#9aab83', dash: [6, 5]
    }
  ].map(trend => {
    const values = trend.values;
    const finite = values?.filter(Number.isFinite).length ?? 0;              // 실제 값이 있는 점 수
    return { ...trend, values: values?.length >= 2 && finite >= 1 ? values : [] };   // 빈 값이 섞여도 버리지 않음
  }).filter(trend => Number.isFinite(trend.latest) || trend.values.length);   // 현재값도 추이도 없으면 뺌
}

function renderChartTable() {
  const rows = new Map();
  getChartTrends(selected).forEach(({ horizon, latest, values }) => {
    const samples = values.length ? values : [latest];
    samples.forEach((value, index) => {
      const at = values.length ? Math.round(from + (snapshotAt - from) * index / (values.length - 1)) : snapshotAt;
      if (!rows.has(at)) rows.set(at, {});
      rows.get(at)[horizon] = value;
    });
  });

  byId('chart-table-title').textContent = `${selected.id} · 시각별 예측 위험도`;
  const tableRows = document.createDocumentFragment();
  for (const [at, values] of [...rows].sort(([left], [right]) => right - left)) {
    const date = new Date(at);
    const time = element('time', 'mono', stampText(date));
    time.dateTime = date.toISOString();
    const heading = element('th');
    heading.scope = 'row';
    heading.append(time);
    const row = element('tr');
    row.append(heading, element('td', 'mono', riskText(values.six)), element('td', 'mono', riskText(values.day)));
    tableRows.append(row);
  }
  byId('chart-table-rows').replaceChildren(tableRows);
  chartTable.scrollTop = 0;
}

function setChartTableOpen(open) {
  chartTable.hidden = !open;
  chartTableToggle.setAttribute('aria-expanded', String(open));
  chartTableToggle.textContent = open ? '표 닫기' : '표로 보기';
  if (open) renderChartTable();
}

function drawChart() {
  if (canvas.hidden) return;
  const { width, height } = canvas.getBoundingClientRect();
  const context = canvas.getContext('2d');
  if (!context || !width || !height) return;

  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  const plot = { left: 44, top: 13, right: width - 10, bottom: height - 25 };
  const xAt = fraction => plot.left + fraction * (plot.right - plot.left);
  const yAt = value => plot.bottom - value * (plot.bottom - plot.top) / 100;
  const grid = color('--grid');
  const axisText = color('--muted');
  context.textBaseline = 'middle';
  context.font = `12px ${color('--mono')}`;

  function line(x1, y1, x2, y2, tone, weight = 1, dash = []) {
    context.strokeStyle = tone;
    context.lineWidth = weight;
    context.setLineDash(dash);
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
    context.setLineDash([]);
  }

  context.textAlign = 'right';
  context.fillStyle = axisText;
  [0, 20, 40, 60, 80, 100].forEach(value => {
    const y = yAt(value);
    line(plot.left, y, plot.right, y, grid);
    context.fillText(`${value}%`, plot.left - 8, y);
  });

  const ticks = width < 320 ? [0, 12, 24] : width < 550 ? [0, 8, 16, 24] : [0, 4, 8, 12, 16, 20, 24];
  ticks.forEach(step => {
    const x = xAt(step / 24);
    line(x, plot.top, x, plot.bottom, grid);
    context.textAlign = step === 0 ? 'left' : step === 24 ? 'right' : 'center';
    const time = from + step * hourMs;
    const label = step === 0 || step === 24 ? `${kstDay.format(time)} ${kstTime.format(time)}` : kstTime.format(time);
    context.fillText(label, x, height - 8);
  });

  const trends = getChartTrends(selected);
  const trendsWithHistory = trends.filter(({ values }) => values.length);

  // 빈 값(null)을 경계로 선을 나눈 구간들: [[x, y], ...] 의 배열
  function segments(values) {
    const parts = [];
    let current = [];
    values.forEach((value, index) => {
      if (!Number.isFinite(value)) {                   // 빈 값 → 지금 구간을 닫음
        if (current.length) parts.push(current);
        current = [];
        return;
      }
      current.push([xAt(index / (values.length - 1)), yAt(value)]);
    });
    if (current.length) parts.push(current);
    return parts;
  }

  function path(values) {
    context.beginPath();
    segments(values).forEach(points => {
      context.moveTo(...points[0]);
      points.slice(1).forEach(point => context.lineTo(...point));
      if (points.length === 1) context.lineTo(points[0][0] + .01, points[0][1]);   // 외따로 떨어진 한 점도 보이게
    });
  }

  function shade(values, topColor) {
    const gradient = context.createLinearGradient(0, plot.top, 0, plot.bottom);
    gradient.addColorStop(0, topColor);
    gradient.addColorStop(1, 'transparent');
    context.fillStyle = gradient;
    segments(values).filter(points => points.length > 1).forEach(points => {   // 구간마다 아래를 채움
      context.beginPath();
      context.moveTo(...points[0]);
      points.slice(1).forEach(point => context.lineTo(...point));
      context.lineTo(points.at(-1)[0], plot.bottom);
      context.lineTo(points[0][0], plot.bottom);
      context.closePath();
      context.fill();
    });
  }

  function series(values, tone) {
    path(values);
    context.strokeStyle = tone;
    context.lineWidth = 2.5;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.stroke();
  }

  function endMarker(value, tone, shape) {
    const x = plot.right;
    const y = yAt(value);
    context.beginPath();
    if (shape === 'diamond') {
      const radius = 6;
      context.moveTo(x, y - radius);
      context.lineTo(x + radius, y);
      context.lineTo(x, y + radius);
      context.lineTo(x - radius, y);
      context.closePath();
    } else {
      context.arc(x, y, 4.5, 0, 2 * Math.PI);
    }
    context.fillStyle = color('--plot');
    context.fill();
    context.strokeStyle = tone;
    context.lineWidth = 2;
    context.stroke();
  }

  trendsWithHistory.forEach(({ values, fill }) => shade(values, fill));
  trends.forEach(({ limit, limitTone, dash }) => line(plot.left, yAt(limit), plot.right, yAt(limit), limitTone, 1.3, dash));
  trendsWithHistory.forEach(({ values, tone }) => series(values, tone));
  trends.filter(({ latest }) => Number.isFinite(latest)).forEach(({ latest, tone, shape }) => endMarker(latest, tone, shape));   // 현재값이 있을 때만 끝점

  if (marker) {
    const x = xAt((marker.timestamp - from) / (snapshotAt - from));
    const clock = kstTime.format(marker.timestamp);
    const text = marker.issuedRisk ? `${clock} · ${marker.issuedRisk}` : clock;
    const badgeWidth = context.measureText(text).width + 12;
    const left = Math.max(plot.left, Math.min(x - badgeWidth / 2, plot.right - badgeWidth));
    line(x, plot.top, x, plot.bottom, color('--text'), 1, [4, 4]);
    context.fillStyle = color('--text');
    context.fillRect(left, plot.top, badgeWidth, 17);
    context.fillStyle = color('--plot');
    context.textAlign = 'center';
    context.fillText(text, left + badgeWidth / 2, plot.top + 9);
  }
}

// 기준 시각 표시 (헤더 · 추이 제목 · 기준일 · 차트 기간). 재생 시점이 바뀌면 다시 부른다.
function renderSnapshot() {
  snapshotAt = Date.parse(demo.snapshot);
  from = snapshotAt - 24 * hourMs;
  const snapshotTime = kstTime.format(snapshotAt);
  const headerSnapshotTime = byId('header-snapshot-time');
  headerSnapshotTime.dateTime = demo.snapshot;
  headerSnapshotTime.textContent = snapshotTime;
  const trendPredictionTime = byId('trend-prediction-time');
  trendPredictionTime.dateTime = demo.snapshot;
  trendPredictionTime.textContent = snapshotTime;
  const snapshot = byId('snapshot');
  snapshot.dateTime = kstDate.format(snapshotAt);
  snapshot.textContent = snapshot.dateTime.replaceAll('-', '.');
  byId('limit-six').textContent = `6시간 기준 ${riskText(demo.limits.six)}`;
  byId('limit-day').textContent = `24시간 기준 ${riskText(demo.limits.day)}`;
  byId('chart-period').textContent = `최근 24시간 · ${kstDay.format(from)} ${kstTime.format(from)} – ${kstDay.format(snapshotAt)} ${kstTime.format(snapshotAt)} KST`;
}
// ===== 다시 그리기 입구: 재생 막대가 시점을 바꾸면 서버 연결 층이 부른다 (예시 모드에서는 쓰이지 않음) =====
function refreshBoard() {
  const focusedId = [...moduleButtons].find(([, button]) => button === document.activeElement)?.[0];
  const filter = [...filterButtons].find(([, button]) => button.getAttribute('aria-pressed') === 'true')?.[0] ?? 'attention';
  const keepId = selected?.id;
  renderSnapshot();
  // 상태판을 새 상태로 다시 만든다
  byId('summary').replaceChildren();
  byId('module-grid').replaceChildren();
  filterButtons.clear();
  equipmentGroups.clear();
  moduleButtons.clear();
  renderBoard();
  setFilter(filter, false, keepId);   // 보던 모듈은 필터에서 빠져도 유지 (재생 중 다른 모듈로 넘어가지 않게)
  // 보고 있던 모듈은 새 값으로 다시 표시
  const next = demo.modules.find(module => module.id === keepId);
  if (next && !moduleButtons.get(next.id)?.hidden) showModule(next, false);
  moduleButtons.get(focusedId)?.focus({ preventScroll: true });
}
// ===== 예시 로그인 상태와 로그아웃 =====
// 로그인 화면이 sessionStorage 에 남긴 예시 계정을 읽는다 (없으면 운영팀 예시 계정)
const SESSION_KEY = 'wafers.option-2.session';
const session = (() => {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)) ?? {}; } catch { return {}; }
})();
const roleNames = { operations: '운영팀', maintenance: '설비팀' };

// ===== 시작 처리: 서버 조회 연결 층이 demo·demoFactors 를 서버 값으로 바꾼 뒤 한 번 실행한다 =====
function init() {
  byId('model-open').addEventListener('click', () => {
    if (modelDialog.open) return;
    const root = document.documentElement;
    root.style.setProperty('--modal-scrollbar', `${window.innerWidth - root.clientWidth}px`);
    modelDialog.showModal();
  });
  byId('model-close').addEventListener('click', () => modelDialog.close());
  modelDialog.addEventListener('click', event => {
    if (event.target !== modelDialog) return;
    const box = modelDialog.getBoundingClientRect();
    // 창 테두리 안쪽 여백 클릭은 무시하고, 바깥 배경 클릭일 때만 닫는다
    const outside = event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
    if (outside) modelDialog.close();
  });
  modelDialog.addEventListener('close', () => {
    document.documentElement.style.removeProperty('--modal-scrollbar');
    byId('model-open').focus({ preventScroll: true });
  });

  renderSnapshot();
  demo.modules.forEach(restoreWorkOrderStatus);   // 브라우저에 남은 작업지시 상태 반영
  renderModelInfo();
  renderModelPerf();
  renderBoard();
  setFilter('attention', false);
  arrangeDashboard();

  window.wafersBoard = { refresh: refreshBoard };
  compactDashboard.addEventListener('change', arrangeDashboard);
  historyAdd.addEventListener('click', () => setHistoryFormOpen(historyForm.hidden));
  historyDateButton.addEventListener('click', () => setHistoryCalendarOpen(historyCalendar.hidden));
  byId('history-calendar-prev').addEventListener('click', () => shiftHistoryMonth(-1));
  byId('history-calendar-next').addEventListener('click', () => shiftHistoryMonth(1));
  historyCalendarDays.addEventListener('click', event => {
    const day = event.target.closest('[data-date]');
    if (!day) return;
    setHistoryDate(day.dataset.date);
    rememberHistoryDraft();
    setHistoryCalendarOpen(false);
    historyDateButton.focus({ preventScroll: true });
  });
  historyDateControls.addEventListener('keydown', event => {
    if (historyCalendar.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setHistoryCalendarOpen(false);
      historyDateButton.focus({ preventScroll: true });
      return;
    }
    const offset = calendarDayOffsets.get(event.key);
    const day = event.target.closest('[data-date]');
    if (offset === undefined || !day) return;
    event.preventDefault();
    calendarCursor = new Date(`${day.dataset.date}T00:00:00Z`);
    calendarCursor.setUTCDate(calendarCursor.getUTCDate() + offset);
    renderHistoryCalendar(true);
  });
  document.addEventListener('pointerdown', event => {
    if (!historyCalendar.hidden && !historyDateControls.contains(event.target)) setHistoryCalendarOpen(false);
  });
  historyDateControls.addEventListener('focusout', event => {
    if (!historyCalendar.hidden && event.relatedTarget && !historyDateControls.contains(event.relatedTarget)) setHistoryCalendarOpen(false);
  });
  byId('history-cancel').addEventListener('click', () => {
    historyDrafts.delete(selected?.id);
    setHistoryFormOpen(false);
    historyAdd.focus();
  });
  historyForm.elements.log_type.addEventListener('change', event => {
    if (event.target.value === 'done') historyForm.elements.maint_status.value = 'done';
  });
  historyForm.addEventListener('input', rememberHistoryDraft);
  historyForm.addEventListener('submit', submitHistory);
  window.addEventListener('storage', event => {
    if (!selected || event.storageArea !== localStorage || (event.key && !event.key.startsWith(historyPrefix(selected.id)))) return;
    clearMarker();
    renderHistory();
  });
  byId('alarm-ack-button').addEventListener('click', () => setAlarmAck(true));
  byId('alarm-ack-undo').addEventListener('click', () => setAlarmAck(false));
  filterToggle.addEventListener('click', () => {
    const expanded = filterPanel.hidden;
    filterPanel.hidden = !expanded;
    filterToggle.setAttribute('aria-expanded', String(expanded));
  });
  alarmTrigger.addEventListener('click', () => {
    const alarm = selected?.alarm;
    if (alarm) toggleMarker(alarmTrigger, alarmMarkerButtons, alarm.firedAt, alarm.title, alarm);
  });
  Object.keys(horizonLabels).forEach(horizon => {
    byId(`evidence-trigger-${horizon}`).addEventListener('click', event => openEvidence(horizon, event.currentTarget));
  });
  byId('evidence-close').addEventListener('click', () => evidenceDrawer.close());
  evidenceDrawer.addEventListener('close', () => {
    document.documentElement.style.removeProperty('--modal-scrollbar');
    evidenceOpener?.focus({ preventScroll: true });
  });
  chartTableToggle.addEventListener('click', () => {
    setChartTableOpen(chartTable.hidden);
    if (chartTable.hidden) return;
    chartTable.focus({ preventScroll: true });
    chartTable.scrollIntoView({ block: 'nearest' });
  });
  chartTable.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || chartDialog.open) return;
    setChartTableOpen(false);
    chartTableToggle.focus();
  });
  chartExpand.addEventListener('click', () => {
    if (canvas.hidden || chartDialog.open) return;
    const root = document.documentElement;
    root.style.setProperty('--modal-scrollbar', `${window.innerWidth - root.clientWidth}px`);
    chartSlot.style.minHeight = `${chartSlot.getBoundingClientRect().height}px`;
    byId('chart-dialog-title').textContent = `${selected.id} · 최근 24시간 위험 추이`;
    byId('chart-dialog-actions').prepend(chartTableToggle);
    chartDialog.insertBefore(chartFigure, chartHistory);
    chartDialog.showModal();
    drawChart();
  });
  byId('chart-close').addEventListener('click', () => chartDialog.close());
  chartDialog.addEventListener('close', () => {
    chartSlot.append(chartFigure);
    trendTitleTools.append(chartTableToggle);
    chartSlot.style.removeProperty('min-height');
    document.documentElement.style.removeProperty('--modal-scrollbar');
    chartExpand.focus({ preventScroll: true });
    drawChart();
  });
  canvas.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !marker || chartDialog.open) return;
    const { button, buttons } = marker;
    clearMarker();
    (chartDialog.contains(button) ? buttons[0] : button).focus();
  });
  new ResizeObserver(drawChart).observe(canvas);

  byId('account-role').textContent = roleNames[session.role] ?? '운영팀';
  byId('account-id').textContent = session.account || '예시 계정';
  byId('logout-button').addEventListener('click', () => {
    // 로그인 상태(이 탭의 세션)만 지운다. 경보 확인·조치 기록은 DB 대신 쓰는 예시 기록이라 남겨 둔다
    try {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem('wafers.option-2-split.replay');   // 재생 위치·속도도 지움 (다음 로그인은 마지막 시점부터)
    } catch { /* 저장소를 못 쓰면 이동만 한다 */ }
    location.replace(window.wafersLoginUrl('logout=1'));   // 방문 기록에서 대시보드를 지워 뒤로 가기로 못 돌아오게
  });
}

// 서버 조회 연결 층이 있으면 demo·demoFactors 를 서버 값으로 바꾼다. 파일이 없거나 ?api=off 면 예시 데이터 그대로.
(async () => {
  await window.wafersApi?.load({ demo, demoFactors });
  init();
})();
