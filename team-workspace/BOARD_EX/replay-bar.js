/*
 * 2안 재생 막대 (시험 구간 재생, 읽기 전용)
 * ------------------------------------------------------------
 * - 서버 조회 연결 층(api-adapter.js)이 서버 데이터로 열렸을 때만 헤더에 나타난다.
 * - 재생/정지, 속도, 위치 슬라이더만 둔다. 현재 시점은 헤더의 '기준' 시각이 바뀌는 것으로 보여준다.
 * - 서버에는 GET만 보낸다 (실제 조회는 api-adapter.js 의 seek 가 한다).
 * - 모델 예측이 10분 간격이므로 10분 경계를 넘을 때만 다시 불러온다. 앞 조회가 안 끝났으면 그 틱은 건너뛴다.
 * - 지우는 법: 이 파일 + option-2-split.html 의 replay-bar.js 줄 삭제.
 */
(() => {
  'use strict';

  // 속도: [1초에 흐르는 재생 시간(초), 화면 이름] (원래 앱 replay.js 와 같은 단계)
  const SPEEDS = [[4, '4초/초'], [60, '1분/초'], [600, '10분/초'], [3600, '1시간/초'], [21600, '6시간/초']];
  const DEFAULT_SPEED = 3600;
  const STEP_MINUTES = 10;   // 모델 예측 간격

  document.addEventListener('wafers-api:ready', event => mount(event.detail ?? {}), { once: true });
  // 서버 연결 실패(예시 데이터)일 때도 숨기지 않고, 재생할 수 없는 이유를 작게 보여준다
  document.addEventListener('wafers-api:fallback', () => mountNote('재생 불가 · 서버 데이터가 아님'), { once: true });

  // 재생할 수 없을 때: 꺼진 재생 버튼 + 사유 한 줄
  function mountNote(text) {
    const host = document.querySelector('.header-data-status');
    if (!host || host.querySelector('.replay-bar')) return;
    injectStyle();
    const bar = document.createElement('div');
    bar.className = 'replay-bar is-unavailable';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'replay-toggle';
    toggle.textContent = '▶ 재생';
    toggle.disabled = true;
    const note = document.createElement('span');
    note.className = 'replay-note';
    note.textContent = text;
    note.title = text;   // 잘린 문구는 마우스를 올리면 전체 표시
    bar.append(toggle, note);
    host.prepend(bar);
    addFold(host, bar);
  }

  // [좁은 화면] 재생 막대를 접는 버튼: 580px 이하에서만 보이고, 누르면 막대가 헤더 아래 줄에 펼쳐진다
  function addFold(host, bar) {
    const fold = document.createElement('button');
    fold.type = 'button';
    fold.className = 'replay-fold';
    fold.setAttribute('aria-expanded', 'false');
    const label = () => `${bar.classList.contains('is-playing') ? '재생 중' : '재생'} ${bar.classList.contains('is-open') ? '▴' : '▾'}`;
    fold.textContent = label();
    fold.addEventListener('click', () => {
      const open = bar.classList.toggle('is-open');
      fold.setAttribute('aria-expanded', String(open));
      fold.textContent = label();
    });
    // 재생/정지가 바뀌면 접힌 버튼 글자도 바꾼다 (접혀 있어도 재생 중인지 보이게)
    new MutationObserver(() => { fold.textContent = label(); fold.classList.toggle('is-playing', bar.classList.contains('is-playing')); })
      .observe(bar, { attributes: true, attributeFilter: ['class'] });
    host.prepend(fold);
  }

  function mount({ max }) {
    const api = window.wafersApi;
    const host = document.querySelector('.header-data-status');
    if (!api || !host) return;
    if (!Number.isFinite(max) || max <= 0) {                // 재생 범위를 모르면 사유를 보여준다
      mountNote(api.state.replayNote ?? '재생 범위를 서버에서 받지 못함');
      return;
    }

    // 저장된 재생 상태 (sessionStorage): 새로고침해도 이어진다
    const load = () => { try { return JSON.parse(sessionStorage.getItem(api.REPLAY_KEY)) ?? {}; } catch { return {}; } };
    const saved = load();

    injectStyle();
    const bar = document.createElement('div');
    bar.className = 'replay-bar';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', '시험 구간 재생');

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'replay-toggle';

    const speed = document.createElement('select');
    speed.className = 'replay-speed';
    speed.setAttribute('aria-label', '재생 속도');
    SPEEDS.forEach(([value, label]) => speed.add(new Option(label, String(value))));
    speed.value = String(SPEEDS.some(([value]) => value === saved.speed) ? saved.speed : DEFAULT_SPEED);

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.className = 'replay-slider';
    slider.min = '0';
    slider.max = String(max);
    slider.step = String(STEP_MINUTES);
    slider.setAttribute('aria-label', '재생 위치');

    bar.append(toggle, speed, slider);
    host.prepend(bar);   // 헤더 오른쪽 상태 줄 맨 앞 (서버 데이터 · 기준 시각 바로 왼쪽)
    addFold(host, bar);  // 좁은 화면용 접기 버튼

    let timer = null;
    let elapsed = (api.minutes ?? max) * 60;   // 재생 위치 (초). 마지막 시점이면 끝에 둔다

    const persist = () => {
      try { sessionStorage.setItem(api.REPLAY_KEY, JSON.stringify({ minutes: api.minutes, speed: Number(speed.value), playing: Boolean(timer) })); } catch { /* 저장 못 해도 재생은 됨 */ }
    };

    // 슬라이더 위치·막대 채움·읽어 줄 문구를 현재 시점에 맞춘다
    function syncSlider() {
      const value = api.minutes ?? max;
      slider.value = String(value);
      slider.style.setProperty('--fill', `${(value / max) * 100}%`);
      const time = document.getElementById('header-snapshot-time')?.textContent ?? '';
      slider.setAttribute('aria-valuetext', api.minutes === null ? `마지막 시점 · 기준 ${time} KST` : `기준 ${time} KST`);
    }

    function setPlaying(playing) {
      toggle.textContent = playing ? '❚❚ 정지' : '▶ 재생';
      toggle.setAttribute('aria-pressed', String(playing));
      toggle.setAttribute('aria-label', playing ? '재생 정지' : '시험 구간 재생');
      bar.classList.toggle('is-playing', playing);
    }

    async function seek(minutes) {
      const ok = await api.seek(minutes);
      syncSlider();
      persist();
      if (!ok) stop();                                   // 조회 실패면 멈춤 (화면은 이전 시점 유지)
      return ok;
    }

    function stop() {
      clearInterval(timer);
      timer = null;
      setPlaying(false);
      persist();
    }

    function play() {
      if (api.minutes === null || api.minutes >= max) {  // 끝(마지막 시점)에서 누르면 처음부터
        elapsed = 0;
        seek(0);
      }
      setPlaying(true);
      timer = setInterval(() => {
        if (api.busy) return;                            // 앞 조회가 안 끝났으면 이번 틱은 건너뜀
        elapsed = Math.min(max * 60, elapsed + Number(speed.value));
        const target = Math.floor(elapsed / 60 / STEP_MINUTES) * STEP_MINUTES;   // 10분 경계로 내림
        if (target !== api.minutes) seek(target);
        if (elapsed >= max * 60) stop();                 // 끝까지 오면 정지
      }, 1000);
      persist();
    }

    toggle.addEventListener('click', () => (timer ? stop() : play()));
    speed.addEventListener('change', persist);
    // 끌고 있는 동안은 채움만 움직이고, 놓았을 때 그 시점을 불러온다
    slider.addEventListener('input', () => slider.style.setProperty('--fill', `${(Number(slider.value) / max) * 100}%`));
    slider.addEventListener('change', () => {
      elapsed = Number(slider.value) * 60;
      seek(Number(slider.value) >= max ? null : Number(slider.value));   // 끝까지 밀면 마지막 시점
    });

    setPlaying(false);
    syncSlider();
    if (saved.playing && api.minutes !== null) play();   // 재생 중이던 상태로 새로고침했으면 이어서
  }

  // 대시보드 톤(어두운 면, 연두 강조)에 맞춘 모양
  function injectStyle() {
    if (document.getElementById('replay-bar-style')) return;   // 한 번만
    const style = document.createElement('style');
    style.id = 'replay-bar-style';
    style.textContent = `
      .replay-bar { display: flex; align-items: center; gap: 8px; min-width: 0; margin-right: 6px; padding-right: 14px; border-right: 1px solid var(--line); }
      .replay-bar > * { flex: none; }
      .replay-toggle { min-width: 74px; min-height: 32px; padding: 2px 10px; border: 1px solid var(--line); border-radius: 3px; color: var(--text); background: transparent; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; }
      .replay-toggle:hover:enabled { background: var(--surface); }
      .replay-toggle:disabled { opacity: .5; cursor: default; }
      .replay-note { max-width: 260px; overflow: hidden; color: var(--faint); font-size: 12px; text-overflow: ellipsis; }
      .replay-bar.is-playing .replay-toggle { border-color: var(--six); color: var(--six); }
      .replay-speed { min-height: 32px; padding: 2px 6px; border: 1px solid var(--line); border-radius: 3px; color: var(--text); background: var(--page); font: inherit; font-size: 12px; cursor: pointer; }
      .replay-slider { --fill: 100%; width: clamp(120px, 14vw, 220px); height: 18px; margin: 0; appearance: none; -webkit-appearance: none; background: transparent; cursor: pointer; }
      .replay-slider::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; background: linear-gradient(to right, var(--six) var(--fill), var(--line) var(--fill)); }
      .replay-slider::-moz-range-track { height: 4px; border-radius: 2px; background: var(--line); }
      .replay-slider::-moz-range-progress { height: 4px; border-radius: 2px; background: var(--six); }
      .replay-slider::-webkit-slider-thumb { width: 12px; height: 12px; margin-top: -4px; border: 2px solid var(--page); border-radius: 50%; background: var(--six); -webkit-appearance: none; }
      .replay-slider::-moz-range-thumb { width: 10px; height: 10px; border: 2px solid var(--page); border-radius: 50%; background: var(--six); }
      .replay-slider:focus-visible { outline: 2px solid var(--six); outline-offset: 3px; }
      @media (max-width: 960px) {
        .replay-bar { flex: 1 1 100%; justify-content: flex-end; padding-right: 0; border-right: 0; }
      }
      .replay-fold { display: none; min-height: 32px; padding: 2px 9px; border: 1px solid var(--line); border-radius: 3px; color: var(--text); background: transparent; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; }
      .replay-fold.is-playing { border-color: var(--six); color: var(--six); }
      @media (max-width: 580px) {
        .replay-fold { display: inline-block; }                       /* 좁은 화면: 접기 버튼만 보이고 */
        .replay-bar { order: 10; justify-content: flex-start; }       /* 펼치면 상태 줄 아래 한 줄로 */
        .replay-bar:not(.is-open) { display: none; }
        .replay-slider { flex: 1 1 auto; width: auto; min-width: 80px; }
      }`;
    document.head.append(style);
  }
})();
