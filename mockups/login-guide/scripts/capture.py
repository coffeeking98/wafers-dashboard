"""사용법 안내 이미지용 원본 화면 캡처.

- 로컬 시험 API(8100)로 연 현재 대시보드(밝은 테마)를 실제로 조작하며 캡처한다.
- 각 장면마다 스크린샷(PNG, 2배 해상도)과 말풍선을 붙일 요소 위치(boxes.json)를 남긴다.
"""
import asyncio, json
from playwright.async_api import async_playwright

CHROME = "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome"
BASE = "http://127.0.0.1:8090"
API = "?api_base=http://127.0.0.1:8100"
OUT = "/home/user/work/shots"
W, H = 1600, 1200          # 01M01 선택 시 페이지 전체가 한 화면에 들어오는 크기
boxes = {}                 # 장면 이름 → {요소 이름: [x, y, w, h]}


async def grab(pg, scene, selectors):
    """선택자별 화면 위치를 모아 boxes[scene] 에 저장 (보이지 않으면 건너뜀)"""
    found = {}
    for name, sel in selectors.items():
        el = pg.locator(sel).first
        if await el.count() and await el.is_visible():
            b = await el.bounding_box()
            found[name] = [round(b["x"], 1), round(b["y"], 1), round(b["width"], 1), round(b["height"], 1)]
        else:
            print(f"  ! {scene}: {name} 안 보임 ({sel})")
    boxes[scene] = found


# [이미지 전용 문구 맞춤] 예측 구간 이름을 위험 추이 화면과 같은 '3시간/12시간'으로 캡처 순간에만 바꾼다.
# - 대시보드 파일은 고치지 않는다. 브라우저에 그려진 글자(텍스트 노드)만 바꾼다.
# - 시간 비교·기간 뜻인 '6시간 전 대비', '최근 24시간', 속도 '6시간/초', 피처명 '6h' 는 그대로 둔다.
RENAME_JS = r"""
() => {
  // 앞에 숫자·'최근 '이 없고, 뒤에 ' 전'·'/'가 오지 않는 6시간/24시간만 바꾼다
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


async def shot(pg, scene):
    await pg.wait_for_timeout(600)                                  # 애니메이션·그리기 끝날 때까지
    changed = await pg.evaluate(RENAME_JS)                          # 예측 구간 문구 맞춤 (화면에서만)
    print(f"  문구 맞춤 {changed}곳")
    await pg.screenshot(path=f"{OUT}/{scene}.png")
    print("캡처", scene)


async def select_module(pg, mid):
    await pg.click(f'#module-grid button[aria-label^="{mid}"]')
    await pg.wait_for_timeout(1500)                                 # 예측·조치 기록 다시 불러오기


async def main():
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
        assert await pg.evaluate("document.documentElement.dataset.theme") == "light"

        # ---- 장면 1: 우선 모듈 01M01 을 고른 전체 화면 ----
        await select_module(pg, "01M01")
        await pg.mouse.move(5, 1195)                                # 마우스 올림 효과 없애기
        await shot(pg, "main")
        await grab(pg, "main", {
            "header": ".topbar, header", "logout": "#logout-button", "account": "#account-role",
            "replay": ".replay-bar", "replay_toggle": ".replay-toggle", "replay_speed": ".replay-speed",
            "replay_slider": ".replay-slider", "status": ".header-data-status", "model": "#model-open",
            "theme": "header [data-theme-toggle]", "title": "h1",
            "filter_toggle": "#filter-toggle", "priority_count": ".priority-count", "snapshot": ".snapshot",
            "summary": "#summary", "sum_check": "#summary li:nth-child(1)", "sum_work": "#summary li:nth-child(2)",
            "sum_total": "#summary li:nth-child(3)", "sum_normal": "#summary li:nth-child(4)",
            "sum_watch": "#summary li:nth-child(5)", "sum_priority": "#summary li:nth-child(6)",
            "equipment": "#equipment", "grid": "#module-grid",
            "m_01M01": '#module-grid button[aria-label^="01M01"]', "m_05M01": '#module-grid button[aria-label^="05M01"]',
            "m_02M02": '#module-grid button[aria-label^="02M02"]', "m_01M02": '#module-grid button[aria-label^="01M02"]',
            "risk_brief": "#risk-brief", "rb_now": "#risk-brief-now", "rb_change": "#risk-brief-change",
            "rb_alarm": "#risk-brief-alarm-box", "rb_list": "#risk-brief-list", "rb_summary": "#risk-brief-summary",
            "trend": "#trend", "trend_title": "#trend-title", "trend_module": "#trend-module", "trend_alarm": "#trend-alarm",
            "alarm_ack": "#alarm-ack", "ack_button": "#alarm-ack-button",
            "risk_six": "#evidence-trigger-six", "risk_day": "#evidence-trigger-day", "rule_state": "#rule-state",
            "readings": "#trend-top dl", "chart": "#chart", "caption": "#chart-caption", "expand": "#chart-expand",
            "limit_six": "#limit-six", "limit_day": "#limit-day",
            "history": "#history", "history_add": "#history-add", "history_filter": "#history-filter",
            "history_list": "#history-list", "history_first": "#history-list li:nth-child(1)",
            "history_second": "#history-list li:nth-child(2)",
        })

        # ---- 장면 2: 대기 모듈 05M01 (판단 보류 + 차트 대기 구간) ----
        await select_module(pg, "05M01")
        await pg.mouse.move(5, 1195)
        await shot(pg, "idle")
        await grab(pg, "idle", {
            "trend": "#trend", "trend_module": "#trend-module", "readings": "#trend-top dl", "chart": "#chart",
            "standby_legend": "#limit-standby", "caption": "#chart-caption", "risk_brief": "#risk-brief",
            "rb_now": "#risk-brief-now", "m_05M01": '#module-grid button[aria-label^="05M01"]',
            "rb_alarm": "#risk-brief-alarm-box",
        })

        # ---- 장면 3: 근거 보기 (01M01, 향후 3시간) ----
        await select_module(pg, "01M01")
        await pg.click("#evidence-trigger-six")
        await pg.wait_for_timeout(1200)
        await shot(pg, "evidence")
        await grab(pg, "evidence", {
            "drawer": "#risk-evidence .evidence-panel, #risk-evidence > div:last-child", "close": "#evidence-close",
            "head": "#evidence-context", "value": "#evidence-value", "parts": "#evidence-parts",
            "stack": "#evidence-stack", "action": "#evidence-action", "factors_up": "#evidence-up",
            "factors_down": "#evidence-down", "all": "#evidence-all", "cutaway": "#evidence-cutaway-title",
            "cutaway_box": ".evidence-cutaway, #risk-evidence section:first-child",
        })
        await pg.click("#evidence-close")
        await pg.wait_for_timeout(500)

        # ---- 장면 4: 확대 보기 ----
        await pg.click("#chart-expand")
        await pg.wait_for_timeout(1200)
        await shot(pg, "zoom")
        await grab(pg, "zoom", {
            "dialog": "#chart-dialog", "title": "#chart-dialog-title", "close": "#chart-close",
            "actions": "#chart-dialog-actions", "history": "#chart-history", "history_list": "#chart-history-list",
            "canvas": "#chart-dialog canvas",
        })
        await pg.click("#chart-close")
        await pg.wait_for_timeout(500)

        # ---- 장면 5: 경보 확인 + 조치 기록 (차트에 표시 / 입력 창) ----
        await pg.click("#alarm-ack-button")                         # 로컬 시험 DB 에만 기록됨
        await pg.wait_for_timeout(1200)
        mark = pg.locator("#history-list li:nth-child(2) button").first   # 두 번째 기록의 '차트에 표시'
        if await mark.count():
            await mark.click()
            await pg.wait_for_timeout(800)
        await pg.mouse.move(5, 1195)
        await shot(pg, "ack")
        await grab(pg, "ack", {
            "alarm_ack": "#alarm-ack", "ack_state": "#alarm-ack-state", "ack_undo": "#alarm-ack-undo",
            "chart": "#chart", "marker": "#chart-marker", "history": "#history", "history_add": "#history-add",
            "history_filter": "#history-filter", "history_first": "#history-list li:nth-child(1)",
            "history_second": "#history-list li:nth-child(2)", "trend": "#trend",
        })
        await pg.click("#history-add")
        await pg.wait_for_timeout(800)
        # 입력 예시 문구 (저장은 하지 않음)
        await pg.fill('#history-form textarea[name=content]', '냉각수 유량계 표시값 확인, 공급 펌프 필터 점검 예정')
        await pg.mouse.move(5, 1195)
        await shot(pg, "record")
        await grab(pg, "record", {
            "history": "#history", "form": "#history-form", "datetime": "#history-datetime-controls",
            "link_alarm": "#history-link-alarm", "submit": "#history-form button[type=submit]",
            "cancel": "#history-cancel", "fields": "#history-form", "history_add": "#history-add",
            "log_type": "#history-form select[name=log_type]", "maint_status": "#history-form select[name=maint_status]",
            "content": "#history-form textarea[name=content]",
        })
        # 입력 창 안 요소 이름을 알아보기 위해 구조를 출력
        print(await pg.evaluate("[...document.querySelectorAll('#history-form label, #history-form fieldset, #history-form select, #history-form textarea, #history-form input')].map(e=>e.tagName+'#'+e.id+'.'+e.className+' '+(e.name||'')).join('\\n')"))
        await pg.click("#history-cancel")

        # ---- 장면 6: 모델 정보 창 ----
        await pg.click("#model-open")
        await pg.wait_for_timeout(1000)
        await shot(pg, "model")
        await grab(pg, "model", {
            "dialog": "#model-dialog", "overview": "#model-overview", "rules": "#model-rules",
            "perf": "#model-perf-rows", "perf_lead": "#model-perf-lead", "config": "#model-config",
            "close": "#model-close", "perf_title": "#model-perf-title", "rules_title": "#model-rules-title",
            "config_title": "#model-config-title", "overview_title": "#model-overview-title",
        })
        await pg.click("#model-close")

        # ---- 장면 7: 상태 필터 '관찰' 적용 ----
        await pg.click("#summary li:nth-child(5) button")
        await pg.wait_for_timeout(1200)
        await pg.mouse.move(5, 1195)
        await shot(pg, "filtered")
        await grab(pg, "filtered", {
            "filter_toggle": "#filter-toggle", "sum_watch": "#summary li:nth-child(5)", "grid": "#module-grid",
            "equipment": "#equipment", "summary": "#summary",
        })
        await pg.click("#summary li:nth-child(3) button")           # 전체로 되돌림

        # ---- 장면 8: 어두운 화면 (테마 전환 예시용 작은 그림) ----
        await pg.click("header [data-theme-toggle]")
        await pg.wait_for_timeout(800)
        await pg.mouse.move(5, 1195)
        await shot(pg, "dark")
        await pg.click("header [data-theme-toggle]")                # 밝은 화면으로 되돌림

        # ---- 장면 9: 과거 시점 재생 (재생 막대를 앞으로 옮긴 상태) ----
        await pg.goto(BASE + "/index.html" + API + "&replay=1800")
        await pg.wait_for_timeout(2500)
        await pg.mouse.move(5, 1195)
        await shot(pg, "replay")
        await grab(pg, "replay", {
            "replay": ".replay-bar", "replay_toggle": ".replay-toggle", "replay_speed": ".replay-speed",
            "replay_slider": ".replay-slider", "status": ".header-data-status", "model": "#model-open",
            "theme": "header [data-theme-toggle]", "header": "header",
        })

        json.dump(boxes, open(f"{OUT}/boxes.json", "w"), ensure_ascii=False, indent=1)
        await b.close()

asyncio.run(main())
