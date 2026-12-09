"""캡처한 대시보드 화면 위에 '화면 안내 오버레이(코치마크)'를 얹어 1920×1080 시안 한 장을 만든다.

- 바탕: shots/base.png (capture_base.py 결과, 2배 해상도) / 요소 위치: shots/boxes.json (CSS px)
- 화면 전체를 어둡게 덮고(SVG 마스크), 핵심 영역만 둥근 사각형으로 뚫어 밝게 남긴다.
- 뚫린 곳마다 번호 배지, 가까운 어두운 자리에 번호 말풍선(제목 + 짧은 설명)을 둔다.
- 하단 안내 상자: 닫기 / 다시 보지 않기 버튼, 헤더 '?' 버튼으로 다시 열 수 있다는 안내.
- 결과: out/overlay-guide.png (1920×1080)
"""
import asyncio, json, html
from pathlib import Path
from playwright.async_api import async_playwright

CHROME = "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome"
HERE = Path(__file__).parent
SHOTS, OUT = HERE / "shots", HERE / "out"
B = json.load(open(SHOTS / "boxes.json"))
CW, CH = 1920, 1080
ACCENT = "#d9480f"          # 배지·테두리 색 (login-guide 와 같은 주황: 대시보드 상태색과 겹치지 않음)
DIM = "rgba(14, 16, 12, 0.74)"   # 덮개 어둡기


def r(x1, y1, x2, y2):
    """좌상단·우하단 좌표 → [x, y, w, h]"""
    return [x1, y1, x2 - x1, y2 - y1]


def grow(name, pad=6):
    """boxes.json 요소 사각형을 pad 만큼 넓힌다"""
    x, y, w, h = B[name]
    return [x - pad, y - pad, w + 2 * pad, h + 2 * pad]


# ---------------- 뚫을 영역(구멍) ----------------
# n: 말풍선 번호, rect: [x,y,w,h], badge: 배지 위치('tl' 왼쪽 위, 'tr' 오른쪽 위, 'bl', 'br')
HOLES = [
    dict(n=1, rect=r(300, 80, 516, 136), badge="tl"),                 # 상태 필터 버튼 + 우선 점검 수
    dict(n=1, rect=r(80, 310, 756, 588), badge="tl"),                 # 모듈 칸(상태판)
    dict(n=2, rect=r(65, 617, 771, 772), badge="tl"),                 # 위험도 변화 카드 윗줄
    dict(n=3, rect=r(814, 585, 1836, 812), badge="bl"),               # 위험 추이 그래프 선·기준선 범례
    dict(n=4, rect=r(1424, 238, 1840, 366), badge="tl"),              # 향후 3시간·12시간 + 근거 보기
    dict(n=5, rect=r(812, 360, 986, 403), badge="tl"),                # 미확인 경보 · 경보 확인 버튼
    dict(n=5, rect=r(800, 852, 1850, 946), badge="bl"),               # 최근 조치 기록 머리줄 (+ 조치 기록, 거르기)
    dict(n=6, rect=grow("model", 4), badge="bl"),                     # 모델 정보 버튼
    dict(n=7, rect=grow("replay", 5), badge="bl"),                    # 재생 막대
    dict(n=7, rect=grow("theme", 4), badge="b"),                     # 밝기(테마) 버튼
]
HELP = grow("help", 4)                                                # 헤더 ? 버튼 (점선 강조)

# ---------------- 말풍선 ----------------
# at: [x, y, 너비] (높이는 글 길이로 자동), tail: 꼬리 방향('up','down','left','right','none')
TIPS = [
    dict(n=1, at=[240, 226, 516], tail="none", title="설비 상태판 · 상태 필터",
         desc="칸 색이 모듈 상태(정상·관찰·우선·대기)입니다. 칸을 누르면 오른쪽 내용이 그 모듈로 바뀌고, 상태 필터로 원하는 상태만 골라 봅니다."),
    dict(n=2, at=[90, 790, 660], tail="up", title="위험도 변화",
         desc="고른 모듈의 현재 3시간 위험도, 6시간 전 대비 증감, 경보 경과 시간과 먼저 볼 부위(권장 조치)를 보여 줍니다."),
    dict(n=3, at=[846, 430, 520], tail="down", title="위험 추이",
         desc="최근 24시간 위험도 그래프입니다. 점선이 3시간·12시간 경보 기준선이며, ‘확대 보기’로 크게 봅니다."),
    dict(n=4, at=[1430, 412, 404], tail="up", title="근거 보기",
         desc="향후 3시간·12시간 위험도를 끌어올린 요인과 부위를 엽니다."),
    dict(n=5, at=[1080, 958, 750], tail="up", title="경보 확인 · 조치 기록",
         desc="새 경보는 ‘경보 확인’으로 받고, 점검·조치 내용은 ‘+ 조치 기록’으로 남깁니다. 기록은 이 목록에 시간순으로 쌓입니다."),
    dict(n=6, at=[1410, 70, 318], tail="up", title="모델 정보",
         desc="예측 모델 버전과 성능 지표를 확인합니다."),
    dict(n=7, at=[975, 70, 404], tail="up", title="재생 막대 · 화면 밝기",
         desc="지난 시점을 재생해 위험 변화를 다시 봅니다. 오른쪽 끝 달 모양 버튼은 밝은·어두운 화면 전환입니다."),
]


def rrect(x, y, w, h, rad):
    """둥근 사각형 SVG 경로 (구멍 하나)"""
    return (f"M{x + rad},{y} H{x + w - rad} A{rad},{rad} 0 0 1 {x + w},{y + rad} V{y + h - rad} "
            f"A{rad},{rad} 0 0 1 {x + w - rad},{y + h} H{x + rad} A{rad},{rad} 0 0 1 {x},{y + h - rad} "
            f"V{y + rad} A{rad},{rad} 0 0 1 {x + rad},{y} Z")


def dim_path():
    """화면 전체 사각형 + 구멍들 → fill-rule evenodd 로 구멍만 비게 칠한다"""
    d = [f"M0,0 H{CW} V{CH} H0 Z"]
    d += [rrect(*h["rect"], 10) for h in HOLES]
    d.append(rrect(*HELP, 8))
    return " ".join(d)


def rings():
    """구멍 테두리(주황 실선) + 번호 배지"""
    out = []
    for h in HOLES:
        x, y, w, hh = h["rect"]
        out.append(f'<div class="ring" style="left:{x}px;top:{y}px;width:{w}px;height:{hh}px"></div>')
        # 배지 중심 좌표: 모서리에 반쯤 걸치게
        bx = x if h["badge"] in ("tl", "bl") else (x + w / 2 if h["badge"] == "b" else x + w)
        by = y if h["badge"] in ("tl", "tr") else y + hh
        out.append(f'<div class="badge" style="left:{bx - 15}px;top:{by - 15}px">{h["n"]}</div>')
    x, y, w, hh = HELP
    out.append(f'<div class="ring help" style="left:{x}px;top:{y}px;width:{w}px;height:{hh}px"></div>')
    # ? 버튼 아래 작은 꼬리표
    out.append(f'<div class="help-tag" style="right:{CW - (x + w) - 2}px;top:{y + hh + 24}px">안내 다시 보기</div>')
    return "\n".join(out)


def tips():
    """번호 말풍선"""
    out = []
    for t in TIPS:
        x, y, w = t["at"]
        out.append(f'''<div class="tip tail-{t["tail"]}" style="left:{x}px;top:{y}px;width:{w}px">
  <span class="num">{t["n"]}</span>
  <div><b>{html.escape(t["title"])}</b><p>{html.escape(t["desc"])}</p></div>
</div>''')
    return "\n".join(out)


PAGE = f"""<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
  * {{ box-sizing: border-box; margin: 0; }}
  body {{ width: {CW}px; height: {CH}px; position: relative; overflow: hidden;
         font-family: "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif; }}
  .bg {{ position: absolute; inset: 0; width: {CW}px; height: {CH}px; }}
  svg.dim {{ position: absolute; inset: 0; }}
  .ring {{ position: absolute; border: 2.5px solid {ACCENT}; border-radius: 10px;
           box-shadow: 0 0 0 4px rgba(255,255,255,.35); }}
  .ring.help {{ border: 2.5px dashed #fff; border-radius: 8px; box-shadow: 0 0 0 4px rgba(217,72,15,.55); }}
  .badge {{ position: absolute; width: 30px; height: 30px; border-radius: 50%; background: {ACCENT}; color: #fff;
            font: 800 16px/30px sans-serif; text-align: center; border: 2px solid #fff;
            box-shadow: 0 2px 6px rgba(0,0,0,.35); }}
  .help-tag {{ position: absolute; background: #fff; color: #222; font-size: 13px; font-weight: 700;
               padding: 4px 10px; border-radius: 6px; box-shadow: 0 2px 8px rgba(0,0,0,.3); }}
  .help-tag::before {{ content: ""; position: absolute; right: 12px; top: -6px; border: 6px solid transparent;
                       border-top: 0; border-bottom-color: #fff; }}
  .tip {{ position: absolute; display: flex; gap: 12px; align-items: flex-start; background: #fffdf7;
          border-radius: 12px; padding: 13px 16px 14px 13px; box-shadow: 0 6px 22px rgba(0,0,0,.38); }}
  .tip .num {{ flex: none; width: 28px; height: 28px; border-radius: 50%; background: {ACCENT}; color: #fff;
               font: 800 15px/28px sans-serif; text-align: center; margin-top: 1px; }}
  .tip b {{ display: block; font-size: 18px; color: #1f2118; letter-spacing: -.01em; }}
  .tip p {{ font-size: 14.5px; line-height: 1.5; color: #45473a; margin-top: 3px; }}
  /* 말풍선 꼬리 */
  .tip::after {{ content: ""; position: absolute; left: 30px; border: 9px solid transparent; }}
  .tail-up::after {{ top: -17px; border-bottom-color: #fffdf7; }}
  .tail-down::after {{ bottom: -17px; border-top-color: #fffdf7; }}
  .tail-none::after {{ display: none; }}
  /* 하단 안내 상자 */
  .panel {{ position: absolute; left: 65px; top: 930px; width: 706px; background: #1f2118; color: #f3f1e8;
            border-radius: 14px; padding: 18px 22px; box-shadow: 0 8px 28px rgba(0,0,0,.45);
            border: 1px solid rgba(255,255,255,.12); }}
  .panel h2 {{ font-size: 19px; font-weight: 800; letter-spacing: -.01em; }}
  .panel h2 small {{ font-size: 13px; font-weight: 600; color: #b9b8a6; margin-left: 8px; }}
  .panel p {{ font-size: 14px; color: #d6d4c6; margin-top: 5px; }}
  .panel p .q {{ display: inline-block; width: 22px; height: 22px; line-height: 20px; text-align: center;
                 border: 1.5px solid #f3f1e8; border-radius: 5px; font-weight: 800; font-size: 13px; margin: 0 2px; }}
  .panel {{ display: flex; align-items: center; gap: 20px; }}
  .panel .txt {{ flex: 1; }}
  .panel .row {{ flex: none; display: flex; gap: 10px; align-items: center; }}
  .btn {{ font-size: 14.5px; font-weight: 700; padding: 9px 18px; border-radius: 8px; }}
  .btn.ghost {{ border: 1.5px solid rgba(255,255,255,.45); color: #f3f1e8; }}
  .btn.main {{ background: {ACCENT}; color: #fff; }}
  .dots {{ display: flex; gap: 6px; margin-top: 10px; }}
  .dots i {{ width: 7px; height: 7px; border-radius: 50%; background: {ACCENT}; }}
</style></head><body>
<img class="bg" src="file://{SHOTS / 'base.png'}">
<svg class="dim" width="{CW}" height="{CH}">
  <path d="{dim_path()}" fill="{DIM}" fill-rule="evenodd"/>
</svg>
{rings()}
{tips()}
<div class="panel">
  <div class="txt">
    <h2>처음 오셨나요? 화면 구성 안내 <small>번호 1~7</small></h2>
    <p>로그인 후 처음 한 번만 보여 드립니다.<br>다시 보려면 오른쪽 위 <span class="q">?</span> 버튼을 누르세요.</p>
  </div>
  <div class="row">
    <span class="btn ghost">다시 보지 않기</span>
    <span class="btn main">닫기</span>
  </div>
</div>
</body></html>"""


async def main():
    OUT.mkdir(exist_ok=True)
    (OUT / "overlay-guide.html").write_text(PAGE, encoding="utf-8")   # 확인용 원본 HTML
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--allow-file-access-from-files"])
        pg = await b.new_page(viewport={"width": CW, "height": CH}, device_scale_factor=1)
        await pg.goto(f"file://{OUT / 'overlay-guide.html'}")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=str(OUT / "overlay-guide.png"))
        await b.close()
    print("저장", OUT / "overlay-guide.png")

asyncio.run(main())
