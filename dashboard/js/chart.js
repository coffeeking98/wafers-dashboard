// 위험 추이 차트: 그리기, 시각 표시(마커), 표로 보기.
// 일반 script(전역 범위 공유): 최상위 이름이 다른 파일과 겹치면 안 된다. 로드 순서는 index.html 참고.
'use strict';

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
