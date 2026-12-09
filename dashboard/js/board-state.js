// 자주 쓰는 화면 요소와 공유 상태(고른 모듈·차트 표시·기준 시각). 여러 파일이 같이 읽고 바꾼다.
// 일반 script(전역 범위 공유): 최상위 이름이 다른 파일과 겹치면 안 된다. 로드 순서는 index.html 참고.
'use strict';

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

let from = snapshotAt - CHART_HOURS * hourMs;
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

// ===== 상태 필터 보기 상태(고른 필터·펼침) 저장 =====
// 로그인마다 login.html 이 세션에 새 시각(at)을 남긴다. 저장된 값의 login 이 지금 세션의 at 과 다르면
// '이번 로그인에서 처음 연 화면'으로 보고 전체·펼침으로 시작한다. 같으면 새로고침(F5)이므로 저장된 값을 이어 쓴다.
const FILTER_VIEW_KEY = 'wafers.option-2.filter-view';   // sessionStorage 키 (로그아웃 때 지움)
function loadFilterView() {
  const fresh = { status: 'total', open: true };          // 로그인 직후 기본값: 전체 설비 + 필터 펼침
  try {
    const saved = JSON.parse(sessionStorage.getItem(FILTER_VIEW_KEY));
    if (!saved || saved.login !== readSession().at) return fresh;
    return { status: typeof saved.status === 'string' ? saved.status : fresh.status, open: saved.open !== false };
  } catch { return fresh; }
}
function saveFilterView(patch) {
  try {
    const next = { ...loadFilterView(), ...patch, login: readSession().at };
    sessionStorage.setItem(FILTER_VIEW_KEY, JSON.stringify(next));
  } catch { /* 저장 못 해도 화면은 동작 */ }
}
