"""3단계 클릭형 화면 안내 시안: 단계별 1920×1080 PNG 3장 + 클릭으로 넘겨 보는 HTML 목업 1개.

- 바탕: shots/board.png · evidence.png · model.png (capture_steps.py 결과, 2배 해상도)
- 위치: shots/boxes3.json (CSS px)
- 단계 묶음
    1단계 현황 파악   : ① 상태판·필터  ② 위험도 변화  ③ 위험 추이
    2단계 원인과 대응 : ④ 근거 보기  ④-1 근거 창(미리보기)  ⑤ 경보 확인·조치 기록
    3단계 도구        : ⑥ 모델 정보  ⑥-1 모델 정보 창(미리보기)  ⑦ 재생 막대·화면 밝기
- HTML 한 파일 안에 세 단계를 모두 넣고, 화면 클릭(또는 → 키)으로 다음 단계, 마지막은 '시작하기'.
  ?step=N&static=1 로 열면 N단계만 고정해서 보여 주며, 이 상태를 캡처해 PNG 를 만든다.
- 결과: out/guide-step1.png ~ guide-step3.png, out/guide-steps.html (이미지 내장, 파일 하나로 열림)
"""
import asyncio, base64, html, io, json
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright

CHROME = "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome"
HERE = Path(__file__).parent
SHOTS, OUT = HERE / "shots", HERE / "out"
B = json.load(open(SHOTS / "boxes3.json"))
BB = B["board"]                       # 기본 화면 요소 위치
CW, CH = 1920, 1080
ACCENT = "#d9480f"                    # 배지·테두리 주황 (기존 시안과 같은 색)
DIM = "rgba(14, 16, 12, 0.74)"        # 덮개 어둡기


# ---------------- 이미지 준비 ----------------
def b64(img, q=86):
    """PIL 이미지 → data URL (JPEG). HTML 한 파일에 넣기 위해 사용"""
    buf = io.BytesIO()
    img.convert("RGB").save(buf, "JPEG", quality=q, optimize=True)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


def crop(name, x1, y1, x2, y2):
    """캡처(2배 해상도)에서 CSS px 좌표 영역을 잘라 낸다"""
    return Image.open(SHOTS / f"{name}.png").crop((x1 * 2, y1 * 2, x2 * 2, y2 * 2))


def r(x1, y1, x2, y2):
    """좌상단·우하단 → [x, y, w, h]"""
    return [x1, y1, x2 - x1, y2 - y1]


def grow(name, pad=6):
    """요소 사각형을 pad 만큼 넓힌다"""
    x, y, w, h = BB[name]
    return [x - pad, y - pad, w + 2 * pad, h + 2 * pad]


# ---------------- 미리보기 창(④-1, ⑥-1) 구성 ----------------
# 근거 창: 오른쪽 서랍(부위별 위험 비중·요인)과 가운데 추정 점검 위치 그림을 잘라 나란히 놓는다
EV_DRAWER = (1500, 70, 1920, 872)     # 서랍: 제목 줄 아래 ~ '전체 요인 보기' 까지
EV_CUT = (495, 235, 1005, 845)        # 추정 점검 위치(절단도) 카드
# 모델 정보 창: 윗부분(버전·게이트 표 + 개요)만 잘라 놓는다
MD_TOP = (600, 8, 1320, 590)

PREVIEWS = {
    # 2단계 ④-1: 왼쪽 어두운 자리(상태판·위험도 변화 위)
    2: dict(n="4-1", x=65, y=150, title="근거 창", sub="‘근거 보기’를 누르면 오른쪽에서 열립니다",
            parts=[dict(src=EV_CUT, shot="evidence", scale=0.60, dx=22, dy=0),
                   dict(src=EV_DRAWER, shot="evidence", scale=0.80, dx=344, dy=0)],
            marks=[  # 가·나·다 표시: (부분 번호, 원본 CSS 좌표 x, y, 글자)
                (1, 1519, 284, "가"), (1, 1519, 488, "나"), (0, 510, 259, "다")],
            notes=[("가", "부위별 위험 비중", "어느 부위가 위험을 얼마나 차지하는지와 권장 조치"),
                   ("나", "위험을 바꾼 요인", "위험을 높이고 낮춘 요인 상위 목록 (전체 보기 가능)"),
                   ("다", "추정 점검 위치", "의심 부위를 설비 단면 그림에서 바로 짚어 줍니다")],
            note_at=(22, 384), note_w=306),
    # 3단계 ⑥-1: 헤더 말풍선 아래 오른쪽
    3: dict(n="6-1", x=1132, y=214, title="모델 정보 창", sub="‘모델 정보’를 누르면 가운데에 열립니다",
            parts=[dict(src=MD_TOP, shot="model", scale=0.88, dx=24, dy=0)],
            marks=[(0, 625, 92, "가"), (0, 625, 372, "나")],
            notes=[("가", "버전 · 승격 게이트", "운영 중인 모델 버전과 재현율·F2·주간 오경보 수"),
                   ("나", "개요", "모델 구성, 예측 간격(10분마다 3시간·12시간 위험도 계산)"),
                   ("", "", "창을 내리면 경보 판정 규칙과 성능 지표가 이어집니다.")],
            note_at=(24, 522), note_w=634),
}


def preview_html(step):
    """미리보기 창 HTML: 잘라 낸 실제 캡처 + 가·나·다 표시 + 짧은 설명"""
    p = PREVIEWS[step]
    imgs, marks = [], []
    w_tot = h_tot = 0
    for i, part in enumerate(p["parts"]):
        x1, y1, x2, y2 = part["src"]
        w, h = (x2 - x1) * part["scale"], (y2 - y1) * part["scale"]
        img = crop(part["shot"], *part["src"])
        imgs.append(f'<img class="pv-img" src="{b64(img)}" style="left:{part["dx"]}px;top:{part["dy"]}px;'
                    f'width:{w:.0f}px;height:{h:.0f}px">')
        w_tot, h_tot = max(w_tot, part["dx"] + w), max(h_tot, part["dy"] + h)
    for i, sx, sy, ch in p["marks"]:
        part = p["parts"][i]
        x1, y1 = part["src"][:2]
        mx = part["dx"] + (sx - x1) * part["scale"] - 30               # 원본 좌표 → 미리보기 좌표 (제목 왼쪽 바깥)
        my = part["dy"] + (sy - y1) * part["scale"] - 12
        marks.append(f'<span class="pv-mark" style="left:{mx:.0f}px;top:{my:.0f}px">{ch}</span>')
    nx, ny = p["note_at"]
    notes = "".join(
        (f'<li><span class="pv-mark in">{c}</span><div><b>{html.escape(t)}</b>{html.escape(d)}</div></li>' if c
         else f'<li class="more">{html.escape(d)}</li>') for c, t, d in p["notes"])
    return f'''<div class="pv" style="left:{p["x"]}px;top:{p["y"]}px">
  <div class="pv-head"><span class="num wide">{p["n"]}</span><b>{p["title"]}</b><small>{html.escape(p["sub"])}</small></div>
  <div class="pv-body" style="width:{w_tot:.0f}px;height:{max(h_tot, ny + 150):.0f}px">
    {"".join(imgs)}{"".join(marks)}
    <ul class="pv-notes" style="left:{nx}px;top:{ny}px;width:{p["note_w"]}px">{notes}</ul>
  </div>
</div>'''


# ---------------- 단계 정의 ----------------
# holes: 밝게 뚫을 영역(n 배지 번호, rect, badge 위치) / tips: 말풍선 [x, y, 너비], tail 꼬리 방향
STEPS = [
    dict(name="현황 파악", lead="지금 어떤 설비가 위험한지 한눈에 봅니다",
         holes=[dict(n=1, rect=r(300, 80, 516, 136), badge="tl"),           # 상태 필터 + 우선 점검 수
                dict(n=1, rect=r(80, 310, 756, 588), badge="tl"),           # 모듈 칸(상태판)
                dict(n=2, rect=r(65, 617, 771, 772), badge="tl"),           # 위험도 변화 카드 윗줄
                dict(n=3, rect=r(814, 585, 1836, 812), badge="bl")],        # 위험 추이 그래프
         tips=[dict(n=1, at=[240, 226, 516], tail="none", title="설비 상태판 · 상태 필터",
                    desc="칸 색이 모듈 상태(정상·관찰·우선·대기)입니다. 칸을 누르면 오른쪽 내용이 그 모듈로 바뀌고, 상태 필터로 원하는 상태만 골라 봅니다."),
               dict(n=2, at=[90, 790, 660], tail="up", title="위험도 변화",
                    desc="고른 모듈의 현재 3시간 위험도, 6시간 전 대비 증감, 경보 경과 시간과 먼저 볼 부위(권장 조치)를 보여 줍니다."),
               dict(n=3, at=[846, 430, 520], tail="down", title="위험 추이",
                    desc="최근 24시간 위험도 그래프입니다. 점선이 3시간·12시간 경보 기준선이며, ‘확대 보기’로 크게 봅니다.")]),
    dict(name="원인과 대응", lead="위험이 오른 이유를 확인하고 경보에 대응합니다",
         holes=[dict(n=4, rect=r(1424, 238, 1840, 366), badge="tl"),        # 향후 3시간·12시간 + 근거 보기
                dict(n=5, rect=r(812, 360, 986, 403), badge="tl"),          # 미확인 경보 · 경보 확인 버튼
                dict(n=5, rect=r(800, 852, 1850, 946), badge="bl")],        # 최근 조치 기록 머리줄
         tips=[dict(n=4, at=[1430, 412, 404], tail="up", title="근거 보기",
                    desc="향후 3시간·12시간 위험도 아래 ‘근거 보기’를 누르면 ④-1 근거 창이 열립니다."),
               dict(n=5, at=[1080, 958, 750], tail="up", title="경보 확인 · 조치 기록",
                    desc="새 경보는 ‘경보 확인’으로 받고, 점검·조치 내용은 ‘+ 조치 기록’으로 남깁니다. 기록은 이 목록에 시간순으로 쌓입니다.")]),
    dict(name="모델 정보와 화면 도구", lead="예측 모델을 확인하고 지난 시점을 다시 봅니다",
         holes=[dict(n=6, rect=grow("model", 4), badge="bl"),                # 모델 정보 버튼
                dict(n=7, rect=grow("replay", 5), badge="bl"),               # 재생 막대
                dict(n=7, rect=grow("theme", 4), badge="b")],                # 밝기(테마) 버튼
         help=True,                                                         # ? 버튼 점선 강조
         tips=[dict(n=6, at=[1410, 70, 318], tail="up", title="모델 정보",
                    desc="누르면 ⑥-1 모델 정보 창이 열립니다."),
               dict(n=7, at=[975, 70, 404], tail="up", title="재생 막대 · 화면 밝기",
                    desc="지난 시점을 재생해 위험 변화를 다시 봅니다. 오른쪽 끝 달 모양 버튼은 밝은·어두운 화면 전환입니다.")]),
]
HELP = grow("help", 4)


def rrect(x, y, w, h, rad):
    """둥근 사각형 SVG 경로 (구멍 하나)"""
    return (f"M{x + rad},{y} H{x + w - rad} A{rad},{rad} 0 0 1 {x + w},{y + rad} V{y + h - rad} "
            f"A{rad},{rad} 0 0 1 {x + w - rad},{y + h} H{x + rad} A{rad},{rad} 0 0 1 {x},{y + h - rad} "
            f"V{y + rad} A{rad},{rad} 0 0 1 {x + rad},{y} Z")


def step_html(i, st):
    """한 단계: 덮개(구멍) + 테두리·배지 + 말풍선 + 미리보기 + 하단 진행 상자"""
    n = i + 1
    # 화면 전체를 덮고 구멍만 비운다 (fill-rule evenodd)
    d = [f"M0,0 H{CW} V{CH} H0 Z"] + [rrect(*h["rect"], 10) for h in st["holes"]]
    if st.get("help"):
        d.append(rrect(*HELP, 8))
    parts = [f'<svg class="dim" width="{CW}" height="{CH}"><path d="{" ".join(d)}" fill="{DIM}" fill-rule="evenodd"/></svg>']
    # 구멍 테두리 + 번호 배지 (모서리에 반쯤 걸치게)
    for h in st["holes"]:
        x, y, w, hh = h["rect"]
        parts.append(f'<div class="ring" style="left:{x}px;top:{y}px;width:{w}px;height:{hh}px"></div>')
        bx = x if h["badge"] in ("tl", "bl") else (x + w / 2 if h["badge"] == "b" else x + w)
        by = y if h["badge"] in ("tl", "tr") else y + hh
        parts.append(f'<div class="badge" style="left:{bx - 15}px;top:{by - 15}px">{h["n"]}</div>')
    if st.get("help"):
        x, y, w, hh = HELP
        parts.append(f'<div class="ring help" style="left:{x}px;top:{y}px;width:{w}px;height:{hh}px"></div>')
        parts.append(f'<div class="help-tag" style="right:{CW - (x + w) - 2}px;top:{y + hh + 24}px">안내 다시 보기</div>')
    # 말풍선
    for t in st["tips"]:
        x, y, w = t["at"]
        parts.append(f'''<div class="tip tail-{t["tail"]}" style="left:{x}px;top:{y}px;width:{w}px">
  <span class="num">{t["n"]}</span><div><b>{html.escape(t["title"])}</b><p>{html.escape(t["desc"])}</p></div></div>''')
    # 창 미리보기 (2·3단계)
    if n in PREVIEWS:
        parts.append(preview_html(n))
    # 하단 진행 상자: 진행 표시 · 클릭 안내 · 다시 보지 않기 · 건너뛰기 · 다음/시작하기
    dots = "".join(f'<i class="{"on" if k == i else ("done" if k < i else "")}"></i>' for k in range(len(STEPS)))
    last = n == len(STEPS)
    nums = {1: "①②③", 2: "④ ④-1 ⑤", 3: "⑥ ⑥-1 ⑦"}[n]
    hint = "화면을 클릭하면 안내를 마치고 대시보드를 시작합니다" if last else "화면 아무 곳이나 클릭하면 다음 단계로 넘어갑니다"
    parts.append(f'''<div class="panel" data-stop>
  <div class="ptop">
    <span class="prog">{n} / {len(STEPS)}</span><span class="dots">{dots}</span>
    <h2>{n}단계 · {st["name"]} <small>{nums}</small></h2>
  </div>
  <p class="lead">{html.escape(st["lead"])}</p>
  <p class="hint"><span class="click"></span>{hint}</p>
  {"<p class='hint again'>안내는 오른쪽 위 <span class='q'>?</span> 버튼으로 언제든 다시 볼 수 있습니다.</p>" if last else ""}
  <div class="row">
    <label class="never" data-act="never"><span class="box"></span>다시 보지 않기</label>
    <span class="sp"></span>
    {"" if last else '<button class="btn ghost" data-act="skip">건너뛰기</button>'}
    {'<button class="btn ghost" data-act="prev">이전</button>' if n > 1 else ''}
    <button class="btn main" data-act="next">{"시작하기" if last else "다음 →"}</button>
  </div>
</div>''')
    return f'<section class="step" data-step="{n}">' + "\n".join(parts) + "</section>"


CSS = f"""
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{ background: #1b1c17; }}
  body {{ font-family: "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif; }}
  /* 1920×1080 무대: 창 크기에 맞춰 통째로 줄이고 늘린다 */
  #stage {{ position: absolute; left: 0; top: 0; width: {CW}px; height: {CH}px; transform-origin: 0 0; overflow: hidden; }}
  .bg {{ position: absolute; inset: 0; width: {CW}px; height: {CH}px; }}
  .step {{ position: absolute; inset: 0; display: none; cursor: pointer; }}
  .step.on {{ display: block; animation: fade .25s ease; }}
  @keyframes fade {{ from {{ opacity: 0; }} to {{ opacity: 1; }} }}
  svg.dim {{ position: absolute; inset: 0; }}
  .ring {{ position: absolute; border: 2.5px solid {ACCENT}; border-radius: 10px; box-shadow: 0 0 0 4px rgba(255,255,255,.35); }}
  .ring.help {{ border: 2.5px dashed #fff; border-radius: 8px; box-shadow: 0 0 0 4px rgba(217,72,15,.55); }}
  .badge {{ position: absolute; width: 30px; height: 30px; border-radius: 50%; background: {ACCENT}; color: #fff;
            font: 800 16px/26px sans-serif; text-align: center; border: 2px solid #fff; box-shadow: 0 2px 6px rgba(0,0,0,.35); }}
  .help-tag {{ position: absolute; background: #fff; color: #222; font-size: 13px; font-weight: 700;
               padding: 4px 10px; border-radius: 6px; box-shadow: 0 2px 8px rgba(0,0,0,.3); }}
  .help-tag::before {{ content: ""; position: absolute; right: 12px; top: -6px; border: 6px solid transparent; border-top: 0; border-bottom-color: #fff; }}
  .tip {{ position: absolute; display: flex; gap: 12px; align-items: flex-start; background: #fffdf7;
          border-radius: 12px; padding: 13px 16px 14px 13px; box-shadow: 0 6px 22px rgba(0,0,0,.38); }}
  .num {{ flex: none; width: 28px; height: 28px; border-radius: 50%; background: {ACCENT}; color: #fff;
          font: 800 15px/28px sans-serif; text-align: center; margin-top: 1px; }}
  .num.wide {{ width: auto; padding: 0 9px; border-radius: 14px; }}
  .tip b {{ display: block; font-size: 18px; color: #1f2118; letter-spacing: -.01em; }}
  .tip p {{ font-size: 14.5px; line-height: 1.5; color: #45473a; margin-top: 3px; }}
  .tip::after {{ content: ""; position: absolute; left: 30px; border: 9px solid transparent; }}
  .tail-up::after {{ top: -17px; border-bottom-color: #fffdf7; }}
  .tail-down::after {{ bottom: -17px; border-top-color: #fffdf7; }}
  .tail-none::after {{ display: none; }}
  /* 창 미리보기 (④-1, ⑥-1) */
  .pv {{ position: absolute; background: #fffdf7; border-radius: 14px; padding: 12px 14px 14px;
         box-shadow: 0 10px 30px rgba(0,0,0,.45); outline: 2.5px dashed rgba(217,72,15,.9); outline-offset: 4px; }}
  .pv-head {{ display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }}
  .pv-head b {{ font-size: 18px; color: #1f2118; }}
  .pv-head small {{ font-size: 13.5px; color: #6b6d5c; }}
  .pv-body {{ position: relative; }}
  .pv-img {{ position: absolute; border-radius: 6px; box-shadow: 0 0 0 1px rgba(0,0,0,.14); }}
  .pv-mark {{ position: absolute; width: 24px; height: 24px; border-radius: 50%; background: #1f2118; color: #fff;
              font-size: 13px; font-weight: 800; line-height: 22px; text-align: center; border: 1.5px solid #fff;
              box-shadow: 0 0 0 2px {ACCENT}; }}
  .pv-mark.in {{ position: static; flex: none; }}
  .pv-notes {{ position: absolute; list-style: none; display: grid; gap: 8px; }}
  .pv-notes li {{ display: flex; gap: 9px; align-items: flex-start; font-size: 13.5px; line-height: 1.45; color: #45473a; }}
  .pv-notes li b {{ display: block; font-size: 14.5px; color: #1f2118; }}
  .pv-notes li.more {{ color: #6b6d5c; font-size: 13px; padding-left: 33px; }}
  /* 하단 진행 상자 */
  .panel {{ position: absolute; left: 65px; bottom: 14px; width: 706px; background: #1f2118; color: #f3f1e8;
            border-radius: 14px; padding: 16px 20px 16px; box-shadow: 0 8px 28px rgba(0,0,0,.45);
            border: 1px solid rgba(255,255,255,.12); cursor: default; }}
  .ptop {{ display: flex; align-items: center; gap: 12px; }}
  .prog {{ font: 800 14px/1 sans-serif; background: {ACCENT}; color: #fff; padding: 5px 10px; border-radius: 12px; }}
  .dots {{ display: flex; gap: 5px; }}
  .dots i {{ width: 22px; height: 5px; border-radius: 3px; background: rgba(255,255,255,.25); }}
  .dots i.done {{ background: rgba(217,72,15,.55); }}
  .dots i.on {{ background: {ACCENT}; }}
  .panel h2 {{ font-size: 18px; font-weight: 800; margin-left: 4px; }}
  .panel h2 small {{ font-size: 13px; font-weight: 600; color: #b9b8a6; margin-left: 6px; }}
  .lead {{ font-size: 14px; color: #d6d4c6; margin-top: 7px; }}
  .hint {{ font-size: 13px; color: #b9b8a6; margin-top: 3px; display: flex; align-items: center; gap: 7px; }}
  .hint.again {{ padding-left: 21px; }}
  .hint .q {{ display: inline-block; width: 20px; height: 20px; line-height: 18px; text-align: center; border: 1.5px solid #f3f1e8;
              border-radius: 5px; font-weight: 800; font-size: 12px; color: #f3f1e8; }}
  .click {{ width: 14px; height: 18px; border: 1.5px solid #b9b8a6; border-radius: 7px; position: relative; flex: none; }}
  .click::after {{ content: ""; position: absolute; left: 5px; top: 3px; width: 1.5px; height: 4px; background: #b9b8a6; }}
  .row {{ display: flex; align-items: center; gap: 8px; margin-top: 11px; }}
  .sp {{ flex: 1; }}
  .never {{ display: flex; align-items: center; gap: 7px; font-size: 13.5px; color: #d6d4c6; cursor: pointer; user-select: none; }}
  .never .box {{ width: 16px; height: 16px; border: 1.5px solid #b9b8a6; border-radius: 4px; position: relative; }}
  .never.on .box {{ background: {ACCENT}; border-color: {ACCENT}; }}
  .never.on .box::after {{ content: ""; position: absolute; left: 4px; top: 0; width: 5px; height: 9px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(45deg); }}
  .btn {{ font: 700 14px/1 inherit; font-family: inherit; padding: 10px 16px; border-radius: 8px; cursor: pointer; border: 0; }}
  .btn.ghost {{ background: transparent; border: 1.5px solid rgba(255,255,255,.4); color: #f3f1e8; }}
  .btn.main {{ background: {ACCENT}; color: #fff; min-width: 92px; }}
  /* 안내를 마친 뒤 (목업 전용 알림) */
  .toast {{ position: absolute; left: 50%; bottom: 40px; transform: translateX(-50%); display: none; background: #1f2118; color: #f3f1e8;
            padding: 12px 18px; border-radius: 10px; font-size: 14px; box-shadow: 0 6px 20px rgba(0,0,0,.35); }}
  .toast button {{ margin-left: 12px; background: {ACCENT}; color: #fff; border: 0; border-radius: 6px; padding: 6px 10px; font: inherit; font-weight: 700; cursor: pointer; }}
  .done .toast {{ display: block; }}
"""

# 단계 넘김 동작: 화면 클릭 = 다음, 버튼, 키보드(→ Enter 다음 / ← 이전 / Esc 건너뛰기)
JS = r"""
(() => {
  const stage = document.getElementById('stage');
  const steps = [...document.querySelectorAll('.step')];
  const q = new URLSearchParams(location.search);
  let cur = Math.min(Math.max(parseInt(q.get('step') || '1', 10), 1), steps.length) - 1;
  const fixed = q.get('static') === '1';                 // PNG 캡처용: 한 단계 고정
  let never = false;

  // 창 크기에 맞춰 1920×1080 무대를 비율 유지로 맞춘다
  const fit = () => {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.transform = `translate(${(innerWidth - 1920 * s) / 2}px, ${(innerHeight - 1080 * s) / 2}px) scale(${s})`;
  };
  addEventListener('resize', fit); fit();

  const show = i => {
    cur = i;
    steps.forEach((el, k) => el.classList.toggle('on', k === i));
    document.body.classList.toggle('done', i < 0);
  };
  const finish = () => {                                   // 건너뛰기·시작하기: 안내 닫기
    show(-1);
    document.getElementById('toast-text').textContent =
      never ? '안내를 닫았습니다. 다음 로그인부터 자동으로 열리지 않습니다 (오른쪽 위 ? 로 다시 보기).'
            : '안내를 닫았습니다. 오른쪽 위 ? 버튼으로 언제든 다시 볼 수 있습니다.';
  };
  const next = () => (cur < steps.length - 1 ? show(cur + 1) : finish());
  const prev = () => cur > 0 && show(cur - 1);

  document.addEventListener('click', e => {
    if (fixed) return;
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'never') {                                 // 다시 보지 않기: 모든 단계 체크 상자 함께 바꿈
      never = !never;
      document.querySelectorAll('.never').forEach(el => el.classList.toggle('on', never));
      return;
    }
    if (act === 'skip') return finish();
    if (act === 'prev') return prev();
    if (act === 'restart') return show(0);
    if (act === 'next') return next();
    if (e.target.closest('[data-stop]') || cur < 0) return; // 하단 상자 빈 곳·안내 끝난 뒤는 무시
    next();                                                 // 그 밖의 화면 클릭 = 다음 단계
  });
  document.addEventListener('keydown', e => {
    if (fixed || cur < 0) return;
    if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next(); }
    if (e.key === 'ArrowLeft') prev();
    if (e.key === 'Escape') finish();
  });
  show(cur);
})();
"""


def page():
    """세 단계를 모두 담은 HTML 한 파일 (이미지는 data URL 로 내장)"""
    bg = b64(Image.open(SHOTS / "board.png"), q=88)          # 2배 해상도 바탕 (선명하게)
    body = "\n".join(step_html(i, st) for i, st in enumerate(STEPS))
    return f"""<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>WAFERS 화면 안내 3단계 시안</title><style>{CSS}</style></head><body>
<div id="stage">
<img class="bg" src="{bg}" alt="대시보드 화면">
{body}
<div class="toast"><span id="toast-text"></span><button data-act="restart">안내 다시 보기</button></div>
</div>
<script>{JS}</script>
</body></html>"""


async def main():
    OUT.mkdir(exist_ok=True)
    html_path = OUT / "guide-steps.html"
    html_path.write_text(page(), encoding="utf-8")
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        pg = await b.new_page(viewport={"width": CW, "height": CH}, device_scale_factor=1)
        for n in range(1, len(STEPS) + 1):                  # 단계마다 고정 화면 캡처
            await pg.goto(f"file://{html_path}?step={n}&static=1")
            await pg.wait_for_timeout(600)
            await pg.screenshot(path=str(OUT / f"guide-step{n}.png"))
            print("저장", OUT / f"guide-step{n}.png")
        await b.close()

if __name__ == "__main__":
    asyncio.run(main())
