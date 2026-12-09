"""기능별 ⓘ 설명 말풍선 시안 캡처 (1920×1080, 밝은 테마).

- 로컬 시험 API(8100)에 붙인 현재 대시보드를 실제로 로그인해서 연다 (mockups/overlay/scripts 와 같은 방법).
- ⓘ 아이콘과 말풍선은 캡처 순간 브라우저 화면에만 끼워 넣는다. 대시보드 파일은 고치지 않는다.
- 예측 구간 문구(6시간/24시간 → 3시간/12시간)도 캡처 순간 화면 글자만 바꾼다.
- 화면 안내 오버레이는 자동으로 뜨지 않게 localStorage 'wafers.guide.hide' 를 켜 두고 연다.
- 장면 두 개
    · tooltip-1-board.png : 01M01(우선) 선택. 설비 상태판 · 위험도 변화 · 향후 3시간 · 최근 조치 기록 말풍선
    · tooltip-2-trend.png : 05M01(대기) 선택. 위험 추이(대기 공백) · 재생 막대 · 모델 정보 말풍선
- 실행 전: 대시보드를 8090(python -m http.server), 시험 API를 8100(login-guide/scripts/run_api.py)에 띄운다.
"""
import asyncio, json
from pathlib import Path
from playwright.async_api import async_playwright

CHROME = "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome"
BASE = "http://127.0.0.1:8090"
API = "?api_base=http://127.0.0.1:8100"
OUT = Path(__file__).resolve().parent.parent          # mockups/tooltips/
W, H = 1920, 1080

# 오버레이 시안과 같은 문구 맞춤 규칙: 앞에 숫자·'최근 '이 없고 뒤에 ' 전'·'/'가 오지 않는 6시간/24시간만 바꾼다
RENAME_JS = r"""
() => {
  const re = /(?<![\d.])(?<!최근 )(24|6)시간(?! 전)(?!\/)/g;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n, count = 0;
  while ((n = walker.nextNode())) {
    const next = n.nodeValue.replace(re, (m, h) => { count++; return (h === '24' ? '12' : '3') + '시간'; });
    if (next !== n.nodeValue) n.nodeValue = next;
  }
  return count;
}
"""

# ---------------- 시안 스타일 (화면에만 주입) ----------------
# ⓘ: 제목 글자색보다 옅은 원형 테두리 아이콘. 열린 상태는 진한 바탕으로 채워 어느 ⓘ 의 설명인지 보이게 한다.
# 말풍선: 화면 안내 오버레이 패널과 같은 어두운 바탕(#26271f) + 크림 글자 → 밝은 화면 위에서 대비가 크다.
CSS = r"""
.tt-i { display:inline-grid; place-items:center; width:18px; height:18px; margin-left:8px; vertical-align:middle;
  border:1.5px solid var(--faint); border-radius:50%; color:var(--faint); background:transparent;
  font:700 italic 11px/1 Georgia, 'Times New Roman', serif; cursor:help; position:relative; top:-2px; flex:none; }
.tt-i.sm { width:15px; height:15px; font-size:9.5px; margin-left:5px; top:-1px; }
.tt-i.on { background:#26271f; border-color:#26271f; color:#f4f1e7; box-shadow:0 0 0 3px rgba(38,39,31,.14); }
.tt { position:absolute; z-index:9999; width:var(--w,340px); padding:13px 16px 14px; border-radius:10px;
  background:#26271f; color:#f4f1e7; box-shadow:0 10px 28px rgba(40,38,25,.28), 0 2px 6px rgba(40,38,25,.18);
  font-family:var(--sans); letter-spacing:-.1px; }
.tt::before { content:''; position:absolute; width:12px; height:12px; background:#26271f; transform:rotate(45deg); }
.tt.down::before  { top:-5px;    left:var(--ax); }           /* 말풍선이 아이콘 아래 → 꼬리 위 */
.tt.up::before    { bottom:-5px; left:var(--ax); }           /* 말풍선이 아이콘 위 → 꼬리 아래 */
.tt.left::before  { right:-5px;  top:var(--ay); }            /* 말풍선이 아이콘 왼쪽 → 꼬리 오른쪽 */
.tt-head { display:flex; align-items:baseline; gap:8px; margin-bottom:7px; }
.tt-head b { font-size:14.5px; font-weight:700; }
.tt-head small { margin-left:auto; color:#9fa292; font-size:11px; }
.tt p { margin:0 0 3px; font-size:13px; line-height:1.5; color:#e4e1d4; display:grid; grid-template-columns:44px 1fr; column-gap:6px; }
.tt p:last-child { margin-bottom:0; }
.tt p .k { color:#c9c7b8; font-size:11px; font-weight:700; padding-top:2px; letter-spacing:0; }
.tt p.read { color:#fff; }
.tt p.read .k { color:#ffb48a; }                              /* '읽는 법' 줄을 주황으로 강조 (이 말풍선의 핵심) */
.tt em { font-style:normal; font-weight:700; }
.tt .sw { display:inline-block; width:10px; height:10px; border-radius:2px; vertical-align:-1px; margin-right:3px; border:1px solid rgba(255,255,255,.35); }
"""

# ---------------- ⓘ 아이콘 자리 (이름 → 붙일 요소, 크기) ----------------
# 'after' 는 요소 바로 뒤, 'in' 은 요소 안 맨 끝
ICONS = {
    "equipment": ("#equipment-title", "in", ""),
    "brief":     ("#risk-brief-title", "in", ""),
    "advice":    (".risk-brief-advice h3", "in", "sm"),
    "trend":     ("#trend-title", "in", ""),
    "six":       (".series-six dt", "in", "sm"),
    "day":       (".series-day dt", "in", "sm"),
    "state":     ("#state-six", "in", "sm"),          # 판정 상태 줄 (경보 유지 · 기준 초과 n/2회)
    "history":   ("#history-title", "in", ""),
    "filter":    (".priority-count", "after", "sm"),
    "replay":    (".replay-bar", "in", "sm"),
    "model":     ("#model-open", "after", "sm"),
}

# 색 견본 (말풍선 안 작은 네모)
def sw(var):
    return f'<i class="sw" style="background:var({var})"></i>'

# ---------------- 말풍선 내용 (3줄: 무엇 / 읽는 법 / 누르면) ----------------
TIPS = {
    "equipment": dict(title="설비 상태판", sub="모듈 20개", lines=[
        ("무엇", "각 칸이 모듈 하나의 지금 판정입니다."),
        ("읽는 법", f"{sw('--priority-border')}<em>우선</em> 3시간 기준 초과 · {sw('--watch-border')}<em>관찰</em> 12시간 기준 초과 · "
                   f"{sw('--normal-border')}<em>정상</em> · 점선 회색 <em>대기</em>는 30분 넘게 기록이 없어 판단을 보류한 칸"),
        ("누르면", "칸을 누르면 오른쪽 그래프와 조치 기록이 그 모듈로 바뀝니다.")]),
    "brief": dict(title="위험도 변화", sub="선택한 모듈", lines=[
        ("무엇", "지금 3시간 위험도가 6시간 전보다 얼마나 변했는지입니다."),
        ("읽는 법", "<em style='color:#ff9aa8'>▲ 빨강</em>은 올랐다, <em style='color:#7fe3a8'>▼ 초록</em>은 내렸다는 뜻이고, "
                   "%p는 두 위험도 숫자의 차이입니다 (3.0% → 43.0% = 40.0%p)."),
        ("경보", "경보가 났다면 발령 후 지난 시간을 함께 보여 줍니다.")]),
    "state": dict(title="판정 상태", sub="향후 3시간", lines=[
        ("무엇", "위험도가 경보 기준을 넘었는지, 경보가 어디까지 왔는지입니다."),
        ("읽는 법", "<em>기준 초과 n/2회</em>는 10분 간격으로 연속해 넘은 횟수이고 2/2가 되면 경보가 납니다. "
                   "<em>경보 유지 · 12:30까지</em>는 그때까지 같은 경보를 다시 울리지 않는다는 뜻입니다.")]),
    "six": dict(title="향후 3시간 위험도", sub="10분마다 갱신", lines=[
        ("무엇", "지금부터 3시간 안에 냉각 고장이 날 확률입니다."),
        ("읽는 법", "아래 <em>기준 초과 n/2회</em>가 2/2가 되면 경보가 나고, <em>경보 유지 · 12:30까지</em>는 그때까지 같은 경보를 다시 울리지 않는다는 뜻입니다."),
        ("누르면", "숫자를 누르면 위험을 올린 부위와 요인(근거)이 열립니다.")]),
    "history": dict(title="최근 조치 기록", sub="최신순", lines=[
        ("읽는 법", "빨간 <em>경보</em> 표시는 시스템이 남긴 기록이고, 나머지는 작업자가 남긴 점검·조치입니다."),
        ("누르면", "<em>차트에 표시</em>로 그래프에 그 시각을 찍고, <em>+ 조치 기록</em>으로 새 기록을 남깁니다.")]),
    "trend": dict(title="냉각 고장 위험 추이", sub="최근 24시간", lines=[
        ("무엇", "3시간(초록 원)·12시간(파랑 마름모) 위험도가 시간에 따라 어떻게 움직였는지입니다."),
        ("읽는 법", "선이 점선 기준선 위로 올라가면 경보 쪽입니다. <em>선이 끊기고 회색으로 칠한 구간은 설비 대기</em>(비가동)라 위험도 값이 없습니다."),
        ("누르면", "<em>확대 보기</em>로 크게 봅니다.")]),
    "replay": dict(title="재생 막대", sub="지난 시점 다시 보기", lines=[
        ("읽는 법", "막대 오른쪽 끝이 가장 최근입니다. 막대를 옮기면 화면의 모든 숫자가 그 시점 기준으로 바뀝니다."),
        ("누르면", "<em>▶ 재생</em>은 고른 속도(1시간/초)로 시간을 넘깁니다.")]),
    "model": dict(title="모델 정보", sub="", lines=[
        ("읽는 법", "위험도를 계산하는 예측 모델의 운영 버전입니다. 버전이 바뀌면 같은 설비라도 숫자가 달라질 수 있습니다."),
        ("누르면", "경보 기준값, 판정 규칙, 성능을 창으로 봅니다.")]),
}

# 장면별: 선택 모듈과 열어 둘 말풍선 [이름, 방향, 너비, 꼬리 위치(아이콘 기준 보정 px)]
SCENES = {
    "tooltip-1-board": dict(module="01M01", open=[
        ("equipment", "up", 400, 0),
        ("brief", "up", 420, 0),
        ("state", "down-end", 400, 0),
        ("history", "up", 400, 0)]),
    "tooltip-2-trend": dict(module="05M01", open=[
        ("trend", "down", 410, 0),
        ("replay", "down-end", 360, 0),
        ("model", "down-end", 360, 0)]),
}

# 아이콘 붙이기 + 말풍선 열기 (화면에만)
INJECT_JS = r"""
({css, icons, tips, open}) => {
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);
  const made = {};
  for (const [name, [sel, where, size]] of Object.entries(icons)) {
    const host = document.querySelector(sel);
    if (!host) { console.warn('ⓘ 자리 없음', name); continue; }
    const i = document.createElement('span');
    i.className = 'tt-i ' + size; i.textContent = 'i'; i.setAttribute('aria-label', name + ' 설명');
    if (where === 'after') host.after(i); else host.append(i);
    made[name] = i;
  }
  const out = {};
  for (const [name, dir, width] of open) {
    const icon = made[name]; if (!icon) continue;
    icon.classList.add('on');
    const t = tips[name];
    const box = document.createElement('div');
    box.className = 'tt';
    box.style.setProperty('--w', width + 'px');
    box.innerHTML = `<div class="tt-head"><b>${t.title}</b>${t.sub ? `<small>${t.sub}</small>` : ''}</div>` +
      t.lines.map(([k, v]) => `<p class="${k === '읽는 법' ? 'read' : ''}"><span class="k">${k}</span><span>${v}</span></p>`).join('');
    document.body.append(box);
    const r = icon.getBoundingClientRect(), b = box.getBoundingClientRect();
    const cx = r.left + r.width / 2 + scrollX, cy = r.top + r.height / 2 + scrollY;
    let x, y;
    if (dir === 'down')      { x = cx - 34;            y = r.bottom + scrollY + 11; box.classList.add('down'); }
    if (dir === 'down-end')  { x = cx - b.width + 34;  y = r.bottom + scrollY + 11; box.classList.add('down'); }
    if (dir === 'up')        { x = cx - 34;            y = r.top + scrollY - b.height - 11; box.classList.add('up'); }
    if (dir === 'left')      { x = r.left + scrollX - b.width - 13; y = cy - 30; box.classList.add('left'); }
    x = Math.max(12, Math.min(x, innerWidth - b.width - 12));               // 화면 밖으로 나가지 않게
    box.style.left = x + 'px'; box.style.top = y + 'px';
    box.style.setProperty('--ax', (cx - x - 6) + 'px');                     // 꼬리를 아이콘 가운데로
    box.style.setProperty('--ay', (cy - y - 6) + 'px');
    out[name] = [Math.round(x), Math.round(y), Math.round(b.width), Math.round(b.height)];
  }
  return out;
}
"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        pg = await b.new_page(viewport={"width": W, "height": H}, device_scale_factor=1)
        await pg.add_init_script("localStorage.setItem('wafers.guide.hide','1')")   # 안내 오버레이 자동 표시 끄기

        # 로그인 (시험 계정) → 가장 최근 시점(재생 2870분)
        await pg.goto(BASE + "/login.html" + API)
        await pg.fill("#employee-id", "OPS001")
        await pg.fill("#password-input", "local1234")
        await pg.keyboard.press("Enter")
        await pg.wait_for_url("**/index.html**")

        boxes = {}
        for name, sc in SCENES.items():
            # 장면마다 새로 열어 이전 장면의 주입 흔적을 없앤다
            await pg.goto(BASE + "/index.html" + API + "&replay=2870")
            await pg.wait_for_timeout(2500)
            assert await pg.evaluate("document.documentElement.dataset.theme") == "light"   # 밝은 테마 확인
            await pg.click(f'#module-grid button[aria-label^="{sc["module"]}"]')
            await pg.wait_for_timeout(1500)
            await pg.mouse.move(5, H - 5)                                   # 마우스 올림 효과 없애기
            print(name, "문구 맞춤", await pg.evaluate(RENAME_JS), "곳")     # 3시간/12시간 (화면에서만)
            # 문구가 바뀐 뒤에 아이콘·말풍선을 붙여야 말풍선 안 글자가 다시 바뀌지 않는다
            boxes[name] = await pg.evaluate(INJECT_JS, dict(css=CSS, icons=ICONS, tips=TIPS, open=sc["open"]))
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=str(OUT / f"{name}.png"))
            print(" ", json.dumps(boxes[name], ensure_ascii=False))
        await b.close()

if __name__ == "__main__":
    asyncio.run(main())
