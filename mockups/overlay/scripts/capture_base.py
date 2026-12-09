"""화면 안내 오버레이 시안용 바탕 화면 캡처 (1920×1080, 밝은 테마).

- 로컬 시험 API(8100)에 붙인 현재 대시보드를 실제로 로그인해서 연다.
- 예측 구간 문구(6시간/24시간 → 3시간/12시간)는 캡처 순간 브라우저 글자만 바꾼다. 대시보드 파일은 고치지 않는다.
- 헤더 '?' 버튼은 아직 대시보드에 없으므로 시안용으로 화면에만 임시로 끼워 넣는다.
- 결과: shots/base.png (2배 해상도), shots/boxes.json (말풍선 붙일 요소 위치, CSS px)
"""
import asyncio, json
from pathlib import Path
from playwright.async_api import async_playwright

CHROME = "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome"
BASE = "http://127.0.0.1:8090"
API = "?api_base=http://127.0.0.1:8100"
OUT = Path(__file__).parent / "shots"
W, H = 1920, 1080                     # 결과 이미지와 같은 화면 크기

# login-guide/scripts/capture.py 와 같은 문구 맞춤 규칙
# - 앞에 숫자·'최근 '이 없고, 뒤에 ' 전'·'/'가 오지 않는 6시간/24시간만 바꾼다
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

# 시안 전용: 테마 버튼 오른쪽에 '?'(화면 안내 다시 보기) 버튼을 같은 모양으로 끼워 넣는다
HELP_JS = r"""
() => {
  const theme = document.querySelector('header [data-theme-toggle]');
  const btn = document.createElement('button');
  btn.className = 'header-model-button';          // 기존 헤더 버튼 모양 그대로
  btn.id = 'guide-open';
  btn.type = 'button';
  btn.textContent = '?';
  btn.style.cssText = 'min-width:28px;font-weight:700;';
  theme.after(btn);
}
"""

# 말풍선을 붙일 요소 (이름 → 선택자)
TARGETS = {
    "header": "header.topbar", "status": ".header-data-status", "replay": ".replay-bar",
    "model": "#model-open", "theme": "header [data-theme-toggle]", "help": "#guide-open",
    "filter_toggle": "#filter-toggle", "priority_count": ".priority-count", "masthead": ".masthead",
    "equipment": "#equipment", "grid": "#module-grid", "risk_brief": "#risk-brief",
    "trend": "#trend", "trend_top": "#trend-top", "risk_six": "#evidence-trigger-six",
    "risk_day": "#evidence-trigger-day", "chart": "#chart", "alarm_ack": "#alarm-ack",
    "ack_button": "#alarm-ack-button", "history": "#history", "history_add": "#history-add",
}


async def main():
    OUT.mkdir(exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        pg = await b.new_page(viewport={"width": W, "height": H}, device_scale_factor=2)

        # 로그인 (시험 계정) → 가장 최근 시점(재생 2870분)으로 연다
        await pg.goto(BASE + "/login.html" + API)
        await pg.fill("#employee-id", "OPS001")
        await pg.fill("#password-input", "local1234")
        await pg.keyboard.press("Enter")
        await pg.wait_for_url("**/index.html**")
        await pg.goto(BASE + "/index.html" + API + "&replay=2870")
        await pg.wait_for_timeout(2500)
        assert await pg.evaluate("document.documentElement.dataset.theme") == "light"   # 밝은 테마 확인

        # 우선 모듈 01M01 선택 (경보·근거·조치 기록이 모두 보이는 모듈)
        await pg.click('#module-grid button[aria-label^="01M01"]')
        await pg.wait_for_timeout(1500)
        await pg.mouse.move(5, H - 5)                                   # 마우스 올림 효과 없애기

        await pg.evaluate(HELP_JS)                                      # 시안용 ? 버튼
        await pg.wait_for_timeout(600)
        print("문구 맞춤", await pg.evaluate(RENAME_JS), "곳")
        await pg.screenshot(path=str(OUT / "base.png"))

        # 요소 위치 수집 (보이지 않으면 알림만)
        boxes = {}
        for name, sel in TARGETS.items():
            el = pg.locator(sel).first
            if await el.count() and await el.is_visible():
                bb = await el.bounding_box()
                boxes[name] = [round(bb["x"], 1), round(bb["y"], 1), round(bb["width"], 1), round(bb["height"], 1)]
            else:
                print("  ! 안 보임:", name, sel)
        (OUT / "boxes.json").write_text(json.dumps(boxes, ensure_ascii=False, indent=1))
        print(json.dumps(boxes, ensure_ascii=False))
        await b.close()

if __name__ == "__main__":
    asyncio.run(main())
