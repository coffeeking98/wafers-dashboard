// 재생 막대 (A안): 테스트 구간(70~100%)의 미리 계산된 예측·경보를 장비별 테스트 시작 + 경과 시간으로 재생.
// 모든 화면 상단 헤더(제목 ↔ 언어/테마 버튼 사이)에 한 줄로 붙고,
// 재생 위치는 sessionStorage에 저장돼 메뉴를 옮겨도 이어진다. 새 경보는 우측 상단 알림으로 뜬다.
(() => {
  const STORE_KEY = "wafers-replay";
  const TIER_TEXT = {
    P1_new: "6시간 내 냉각 손실",
    P1_escalation: "6시간 내 냉각 손실 (승격)",
    P2_new: "24시간 내 냉각 손실",
    PRESSURE_HIGH_R2: "고압 재가동 규칙 R2",
    PRESSURE_HIGH_R4: "고압 재가동 규칙 R4",
  };
  const SPEEDS = [
    [4, "4초/초"], [60, "1분/초"], [600, "10분/초"], [3600, "1시간/초"], [21600, "6시간/초"],
  ];

  const load = () => {
    try { return JSON.parse(sessionStorage.getItem(STORE_KEY)) ?? {}; } catch { return {}; }
  };
  const save = (state) => {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch {}
  };

  const formatElapsed = (seconds) => {
    const total = Math.floor(seconds);
    const d = Math.floor(total / 86400);
    const h = String(Math.floor((total % 86400) / 3600)).padStart(2, "0");
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
    const s = String(total % 60).padStart(2, "0");
    return `D+${d} ${h}:${m}:${s}`;
  };

  const style = document.createElement("style");
  style.textContent = `
    .wr-bar{display:flex;align-items:center;gap:6px;flex:1 1 420px;min-width:0;max-width:760px;margin:0 12px;
      padding:4px 8px;border:1px solid rgb(127 127 127 / .35);border-radius:8px;font-size:12px;line-height:1.2}
    .wr-bar button,.wr-bar select{font:inherit;color:inherit;background:transparent;border:1px solid rgb(127 127 127 / .45);
      border-radius:5px;padding:3px 7px;cursor:pointer;white-space:nowrap}
    .wr-bar [data-wr-speed] option {
      color: rgb(var(--c-on-surface));       /* 글자색 */
      background-color: rgb(var(--c-panel)); /* 목록 배경색 */
      }
    .wr-bar button[aria-pressed="true"]{border-color:rgb(var(--c-primary));color:rgb(var(--c-primary))}
    .wr-bar label{display:flex;align-items:center;gap:4px;white-space:nowrap}
    .wr-bar input[type=range]{flex:1;min-width:60px;accent-color:rgb(var(--c-primary))}
    .wr-clock{font-variant-numeric:tabular-nums;font-weight:700;white-space:nowrap}
    .wr-mode{opacity:.65;white-space:nowrap}
    .wr-bar{overflow:hidden}
    @media (max-width: 1440px){.wr-mode{display:none}}
    @media (max-width: 900px){.wr-bar{flex-wrap:wrap;margin:6px 0;max-width:none;flex-basis:100%}}
    .wr-toasts{position:fixed;top:64px;right:16px;z-index:50;display:grid;gap:6px;width:min(360px,calc(100vw - 32px));margin:0;padding:0;list-style:none}
    .wr-toasts li{padding:8px 12px;border-left:4px solid #f59e0b;border-radius:6px;background:#1b2330;color:#e6edf3;
      box-shadow:0 4px 14px rgb(0 0 0 / .35);cursor:pointer;font-size:13px}
    .wr-toasts li[data-status="priority"]{border-left-color:#ef4444}
  `;
  document.head.append(style);

  let toasts = null;
  function toast(text, status, onClick) {
    if (!toasts) {
      toasts = document.createElement("ol");
      toasts.className = "wr-toasts";
      toasts.setAttribute("aria-live", "polite");
      document.body.append(toasts);
    }
    const item = document.createElement("li");
    item.dataset.status = status;
    item.tabIndex = 0;
    item.title = "클릭하면 해당 장비 보기";
    item.textContent = text;
    const open = () => { onClick?.(); item.remove(); };
    item.addEventListener("click", open);
    item.addEventListener("keydown", (e) => { if (e.key === "Enter") open(); });
    toasts.prepend(item);
    while (toasts.children.length > 4) toasts.lastElementChild.remove();
    setTimeout(() => item.remove(), 10000);
  }

  // header: 페이지 상단 헤더. 첫 자식(제목) 바로 뒤에 막대를 넣는다.
  // endpoint: 설비 데이터 조회 경로, onUpdate(fleet): 화면 갱신 (없으면 시계만 진행)
  function mount({ header, endpoint, onUpdate, onSelect }) {
    const saved = load();
    const bar = document.createElement("div");
    bar.className = "wr-bar";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "테스트 구간 재생");
    bar.innerHTML = `
      <button type="button" data-wr-toggle aria-pressed="false">▶ 재생</button>
      <button type="button" data-wr-reset>처음으로</button>
      <button type="button" data-wr-live>마지막 시점</button>
      <label>속도 <select data-wr-speed>${SPEEDS.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></label>
      <input type="range" data-wr-slider min="0" step="10" value="0" aria-label="재생 위치">
      <strong class="wr-clock" data-wr-clock>마지막 시점</strong>
      <span class="wr-mode">테스트 구간(70~100%) 재생</span>`;
    header.firstElementChild.after(bar);

    const $ = (sel) => bar.querySelector(sel);
    const toggle = $("[data-wr-toggle]");
    const speed = $("[data-wr-speed]");
    const slider = $("[data-wr-slider]");
    const clock = $("[data-wr-clock]");
    speed.value = String(saved.speed ?? 3600);

    const seen = new Set();
    let minutes = saved.minutes ?? null; // null = 장비별 마지막 시점
    let elapsed = saved.elapsed ?? (minutes ?? 0) * 60;
    let maxMinutes = 0;
    let timer = null;
    let busy = false;

    const persist = () => save({ minutes, elapsed, speed: Number(speed.value), playing: Boolean(timer) });

    function announce(fleet, quiet) {
      for (const [id, c] of Object.entries(fleet.cases ?? {})) {
        const alarm = c.alarm;
        if (!alarm || seen.has(alarm.alarm_id)) continue;
        seen.add(alarm.alarm_id);
        if (quiet) continue;
        const prob = alarm.alarm_prob == null ? "" : ` ${(alarm.alarm_prob * 100).toFixed(1)}%`;
        toast(`🔔 ${formatElapsed(elapsed)} · ${id} · ${TIER_TEXT[alarm.alarm_tier] ?? alarm.alarm_tier} 경보${prob}`,
          alarm.alarm_tier.startsWith("P1") ? "priority" : "watch", () => onSelect?.(id));
      }
    }

    async function fetchFleet(m) {
      const query = m === null ? "" : `?replay_minutes=${m}`;
      const response = await fetch(endpoint + query, { cache: "no-store" });
      if (response.status === 401) { location.replace("/login"); throw new Error("sign in"); }
      if (!response.ok) throw new Error("replay request failed");
      return response.json();
    }

    async function seek(m, quiet = false) {
      if (busy) return;
      busy = true;
      try {
        minutes = m === null ? null : Math.max(0, maxMinutes ? Math.min(maxMinutes, m) : m);
        if (minutes !== null) elapsed = Math.max(elapsed, minutes * 60);
        const fleet = await fetchFleet(minutes);
        maxMinutes = fleet.replayMaxMinutes ?? maxMinutes;
        slider.max = String(maxMinutes);
        slider.value = String(minutes ?? maxMinutes);
        clock.textContent = minutes === null ? "마지막 시점" : formatElapsed(elapsed);
        // announce(fleet, quiet); // 우측상단 팝업 알람
        onUpdate?.(fleet);
        persist();
        if (minutes !== null && minutes >= maxMinutes) stop();
      } catch (error) {
        console.error(error);
        stop();
      } finally {
        busy = false;
      }
    }

    function stop() {
      clearInterval(timer);
      timer = null;
      toggle.textContent = "▶ 재생";
      toggle.setAttribute("aria-pressed", "false");
      persist();
    }

    function play() {
      if (minutes === null) {
        seen.clear();
        elapsed = 0;
        seek(0, true);
      }
      toggle.textContent = "⏸ 일시정지";
      toggle.setAttribute("aria-pressed", "true");
      timer = setInterval(() => {
        if (busy) return;
        const before = Math.floor(elapsed / 600);
        elapsed = Math.min((maxMinutes || Infinity) * 60, elapsed + Number(speed.value));
        if (Math.floor(elapsed / 600) !== before || elapsed >= maxMinutes * 60) {
          seek(Math.floor(elapsed / 60)); // 모델 예측은 10분 간격 → 10분 경계마다 조회
        } else {
          clock.textContent = formatElapsed(elapsed);
          persist();
        }
      }, 1000);
      persist();
    }

    toggle.addEventListener("click", () => (timer ? stop() : play()));
    $("[data-wr-reset]").addEventListener("click", () => {
      stop();
      seen.clear();
      elapsed = 0;
      seek(0, true);
    });
    $("[data-wr-live]").addEventListener("click", () => {
      stop();
      seen.clear();
      seek(null, true);
    });
    speed.addEventListener("change", persist);
    slider.addEventListener("change", () => {
      seen.clear();
      elapsed = Number(slider.value) * 60;
      seek(Number(slider.value), true);
    });

    // 첫 로드: 저장된 재생 위치로 맞춘 뒤, 재생 중이었으면 이어서 재생
    seek(minutes, true).then(() => { if (saved.playing && minutes !== null) play(); });

    return { minutes: () => minutes };
  }

  window.wafersReplay = { mount };
})();
