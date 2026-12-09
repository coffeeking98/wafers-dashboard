"""3단계 클릭형 안내 시안용 바탕 화면 캡처 (1920×1080, 밝은 테마).

- capture_base.py 와 같은 방법(로컬 시험 API 8100 + 실제 로그인)으로 장면 3개를 캡처한다.
  · board    : 기본 화면 (1·2단계 바탕)
  · evidence : '근거 보기'를 눌러 근거 창이 열린 화면 (④-1)
  · model    : '모델 정보'를 눌러 모델 정보 창이 열린 화면 (⑥-1)
- 예측 구간 문구(6시간/24시간 → 3시간/12시간)는 캡처 순간 브라우저 글자만 바꾼다. 대시보드 파일은 고치지 않는다.
- 헤더 '?' 버튼은 시안용으로 화면에만 끼워 넣는다.
- 결과: shots/<장면>.png (2배 해상도), shots/boxes3.json (장면별 요소 위치, CSS px)
"""
import asyncio, json, sys
from pathlib import Path
from playwright.async_api import async_playwright

# capture_base.py 의 공통 설정(브라우저 경로·주소·문구 맞춤·? 버튼·요소 목록)을 그대로 가져다 쓴다
sys.path.insert(0, str(Path(__file__).parent))
from capture_base import CHROME, BASE, API, OUT, W, H, RENAME_JS, HELP_JS, TARGETS

# 장면별로 추가로 위치를 잴 요소
EVIDENCE_TARGETS = {
    "drawer": "#risk-evidence .evidence-panel, #risk-evidence > div:last-child", "close": "#evidence-close",
    "head": "#evidence-context", "value": "#evidence-value", "parts": "#evidence-parts",
    "stack": "#evidence-stack", "action": "#evidence-action", "factors_up": "#evidence-up",
    "factors_down": "#evidence-down", "all": "#evidence-all", "cutaway": "#evidence-cutaway-title",
    "cutaway_box": ".evidence-cutaway, #risk-evidence section:first-child", "evidence_root": "#risk-evidence",
}
MODEL_TARGETS = {
    "dialog": "#model-dialog", "overview": "#model-overview", "rules": "#model-rules",
    "perf": "#model-perf-rows", "perf_lead": "#model-perf-lead", "config": "#model-config",
    "close": "#model-close", "perf_title": "#model-perf-title", "rules_title": "#model-rules-title",
    "config_title": "#model-config-title", "overview_title": "#model-overview-title",
}


async def grab(pg, targets):
    """선택자별 화면 위치 수집 (보이지 않으면 알림만)"""
    found = {}
    for name, sel in targets.items():
        el = pg.locator(sel).first
        if await el.count() and await el.is_visible():
            bb = await el.bounding_box()
            found[name] = [round(bb["x"], 1), round(bb["y"], 1), round(bb["width"], 1), round(bb["height"], 1)]
        else:
            print("  ! 안 보임:", name, sel)
    return found


async def shot(pg, name):
    await pg.mouse.move(5, H - 5)                                    # 마우스 올림 효과 없애기
    await pg.wait_for_timeout(700)                                   # 열림 애니메이션 끝날 때까지
    print(name, "문구 맞춤", await pg.evaluate(RENAME_JS), "곳")     # 화면 글자만 3h/12h 로
    await pg.screenshot(path=str(OUT / f"{name}.png"))


async def main():
    OUT.mkdir(exist_ok=True)
    boxes = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        pg = await b.new_page(viewport={"width": W, "height": H}, device_scale_factor=2)

        # 로그인 (시험 계정) → 가장 최근 시점(재생 2870분)
        await pg.goto(BASE + "/login.html" + API)
        await pg.fill("#employee-id", "OPS001")
        await pg.fill("#password-input", "local1234")
        await pg.keyboard.press("Enter")
        await pg.wait_for_url("**/index.html**")
        await pg.goto(BASE + "/index.html" + API + "&replay=2870")
        await pg.wait_for_timeout(2500)
        assert await pg.evaluate("document.documentElement.dataset.theme") == "light"   # 밝은 테마 확인

        # 경보·근거·조치 기록이 모두 보이는 우선 모듈 01M01 선택
        await pg.click('#module-grid button[aria-label^="01M01"]')
        await pg.wait_for_timeout(1500)
        await pg.evaluate(HELP_JS)                                       # 시안용 ? 버튼

        # 1) 기본 화면
        await shot(pg, "board")
        boxes["board"] = await grab(pg, TARGETS)

        # 2) 근거 창 (향후 3시간 '근거 보기')
        await pg.click("#evidence-trigger-six")
        await shot(pg, "evidence")
        boxes["evidence"] = await grab(pg, EVIDENCE_TARGETS)
        await pg.click("#evidence-close")
        await pg.wait_for_timeout(600)

        # 3) 모델 정보 창
        await pg.click("#model-open")
        await shot(pg, "model")
        boxes["model"] = await grab(pg, MODEL_TARGETS)
        await pg.click("#model-close")

        (OUT / "boxes3.json").write_text(json.dumps(boxes, ensure_ascii=False, indent=1))
        print(json.dumps(boxes, ensure_ascii=False))
        await b.close()

asyncio.run(main())
