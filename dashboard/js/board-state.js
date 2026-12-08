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
