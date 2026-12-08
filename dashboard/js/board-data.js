// 예시 데이터와 화면 이름표: demo·demoFactors 는 서버 조회 연결 층(api-adapter.js)이 서버 값으로 바꿔 넣는다.
// 일반 script(전역 범위 공유): 최상위 이름이 다른 파일과 겹치면 안 된다. 로드 순서는 index.html 참고.
'use strict';

// 예시 데이터: 설비 상태, 위험도 기준과 예측값, 추이, 조치 기록.
const alarm03M02 = { id: 30302, firedAt: '2026-12-03T02:00:00+09:00', six: 44.7, title: '우선 조치 발령' };
// 예시 사용자 (ERD users.name). 실제 화면에서는 로그인 세션의 사용자 이름을 쓴다.
const demoUsers = { operations: '운영 책임자', maintenance: '설비 책임자' };
// 모델 성능 (ERD evaluation_metrics). 서버 API에 없어서 발표 자료(최종 모델) 값을 고정으로 넣는다.
// 발표에는 3시간·12시간을 나눈 시험 값과 신뢰구간이 없어 통합 값 하나만 보여준다. (예전 예시 값은 로컬 백업 team-workspace/BOARD_EX/_backup/option-2-split.before-ppt-20261207.html)
const demoMetrics = {
  evalSuite: '시험 구간 70~100% · 20대 · 약 4.5개월',
  counting: '관측 고장 171건 · 사건·출동 단위 집계',
  source: '발표 자료 기준 · 같은 시험 구간을 모델 비교에도 쓴 관찰값이며 신뢰구간은 없습니다'
};
// 지표 표시 정의: [키, 이름, 쉬운 설명, 형식, 값, 근거]. rate 는 0~1 비율 (화면에서 % 표시 + 막대)
const metricDefs = [
  ['recall', '고장 포착률', '관측된 냉각 고장 중 미리 경보한 비율', 'rate', 0.731, '125 / 171건'],
  ['precision', '출동 적중률', '경보 출동 중 실제 고장으로 이어진 비율', 'rate', 0.293, '165 / 564건'],
  ['falseAlarm', '오경보', '장비 1대가 한 주에 받는 오경보 수', 'perWeek', 1.68, '목표 주 2.0회 이하'],
  ['leadHours', '선행 시간', '경보부터 고장까지 걸린 시간 (중앙값)', 'hours', 5.65, ''],
  ['f2', 'F2 점수', '포착률에 무게를 둔 종합 점수 (0~1)', 'score', 0.562, 'R=20 비용절감 61.4% · F3 0.636']
];

const demo = {
  snapshot: '2026-12-03T09:00:00+09:00',
  defaultModule: '03M02',
  limits: { six: 8.1, day: 12.8 },
  // 경보 판정 설정 (ERD models.debounce_steps, cooldown_hours)
  // 활성 모델 (ERD models). 기준값 thr_p1·thr_p2는 위 limits와 같은 값이다.
  // 아래 구성·규칙 값은 발표 자료(최종 모델) 기준. 배포 시각·설정 식별값은 발표에 없어 뺐다.
  model: {
    version: 'd0_unweighted_v1.0', name: '냉각 손실 조기경보', isActive: true,
    debounceSteps: 2, cooldownHours: 12, p1Escalation: true, stepMinutes: 10,
    structure: 'LightGBM·XGBoost·CatBoost × 확장창 3폴드 = 경보당 9모델 (3시간·12시간 합계 18모델)',
    blending: '폴드 가중 0.25·0.35·0.40 평균 → 3종 로짓 가중 결합 (스태킹 아님)',
    footprint: '18모델 합계 1.4MB · 서버 시작 때 한 번 읽음',
    thresholdExact: { six: '0.081336', day: '0.127950' },
    falseAlarmBudget: '3시간 주 1.07회 · 12시간 주 2.0회 (장비당)',
    freshness: '최근 30분 이내 기록이 있을 때만 판단',
    operatingPoint: '재현율 우선 (R=20 · F3 기준) · 오경보 예산 안에서 미탐 최소화',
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
        [alarm03M02.firedAt, alarm03M02.title, `발령 당시 3시간 위험도 ${riskText(alarm03M02.six)}`, alarm03M02, { operator: '시스템', kind: 'alarm', alarmId: alarm03M02.id }],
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
      ['up', '냉각유량 6h 변동성', '최근 12시간 동안 유량 변동이 여러 차례 나타난 상황을 가정했습니다.', 'flow'],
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
      ['up', '웨이퍼 회전각 6h 변동성', '최근 12시간 동안 회전각 변동이 되풀이된 상황을 가정했습니다.', 'holder'],
      ['down', '냉각압력 정비기준 드리프트', '관찰 기간 동안 냉각 압력이 정비 기준 안에 머문 상황을 가정했습니다.']
    ]
  },
  normal: {
    six: [['down', '최근 냉각 신호 안정', '짧은 관측 구간의 유량과 압력이 안정적인 상황을 가정했습니다.']],
    day: [['down', '이상 징후 반복 빈도 낮음', '최근 12시간 동안 냉각 신호의 반복적인 이상이 적은 상황을 가정했습니다.']]
  }
};

const horizonLabels = { six: '향후 3시간', day: '향후 12시간' };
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
