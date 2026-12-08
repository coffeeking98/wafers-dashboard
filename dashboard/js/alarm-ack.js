// 경보 확인(ack): 확인자·시각을 브라우저에 저장.
// 일반 script(전역 범위 공유): 최상위 이름이 다른 파일과 겹치면 안 된다. 로드 순서는 index.html 참고.
'use strict';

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
