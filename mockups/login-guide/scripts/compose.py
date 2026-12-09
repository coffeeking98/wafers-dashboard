"""캡처한 실제 화면에 번호 말풍선과 한글 설명을 얹어 1920×1080 안내 이미지로 만든다.

- 원본: shots/*.png (2배 해상도 캡처), 요소 위치: shots/boxes.json (CSS 픽셀 단위)
- 슬라이드마다 HTML 을 만들어 크롬으로 찍는다 → out/NN-이름.png
"""
import asyncio, json, html
from pathlib import Path
from playwright.async_api import async_playwright

CHROME = "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome"
SHOTS = Path("/home/user/work/shots")
OUT = Path("/home/user/work/out")
B = json.load(open(SHOTS / "boxes.json"))
CW, CH = 1920, 1080                      # 결과 이미지 크기
ACCENT = "#d9480f"                       # 말풍선·강조 테두리 색 (대시보드 상태색과 겹치지 않는 주황)


def box(scene, *names, pad=4):
    """여러 요소를 감싸는 사각형 [x, y, w, h] (이름 대신 [x,y,w,h] 를 직접 줘도 됨)"""
    rects = [n if isinstance(n, list) else B[scene][n] for n in names]
    x1 = min(r[0] for r in rects) - pad; y1 = min(r[1] for r in rects) - pad
    x2 = max(r[0] + r[2] for r in rects) + pad; y2 = max(r[1] + r[3] for r in rects) + pad
    return [x1, y1, x2 - x1, y2 - y1]


# ---------------- 슬라이드 정의 ----------------
# panel: shot(장면), crop[x,y,w,h](CSS px), area[x,y,w,h](결과 이미지 위 배치 칸) → 칸 안에 비율 유지로 맞춤
# items: n(번호), title, desc, panel(패널 번호), rect(강조 사각형), at(말풍선 위치: 'tl','tr','bl','br','l','r')
S = []

# 1. 화면 한눈에 보기
S.append(dict(name="overview", title="화면 한눈에 보기", sub="로그인하면 열리는 설비 운영 현황 화면입니다. 모든 내용은 고른 모듈 하나를 기준으로 바뀝니다.",
    panels=[dict(shot="main", crop=[0, 0, 1600, 1170])],
    items=[
        dict(n=1, title="상단 막대", desc="계정·로그아웃, 재생 막대, 데이터 기준 시각, 모델 정보, 화면 밝기 전환", rect=box("main", "header", pad=-3)),
        dict(n=2, title="요약 카드", desc="확인 대상·미완료 작업과 상태별 모듈 수. 누르면 그 상태만 걸러 봅니다", rect=box("main", "summary")),
        dict(n=3, title="설비 상태판", desc="10호기 20개 모듈의 현재 상태를 색으로 표시", rect=box("main", "equipment")),
        dict(n=4, title="위험도 변화", desc="고른 모듈의 현재 위험도, 6시간 전과 비교, 권장 조치", rect=box("main", "risk_brief")),
        dict(n=5, title="위험 추이", desc="향후 3시간·12시간 위험도와 최근 24시간 그래프", rect=box("main", "trend"), at="tr"),
        dict(n=6, title="최근 조치 기록", desc="경보 발령과 점검·조치 이력을 시간순으로 표시", rect=box("main", "history"), at="tr"),
    ]))

# 2. 설비 상태판과 상태 필터 (위: 전체, 아래: '관찰' 필터 적용 예)
S.append(dict(name="board-filter", title="설비 상태판과 상태 필터", sub="모듈 칸의 색이 상태입니다. 요약 카드를 누르면 해당 상태의 모듈만 남습니다.",
    panels=[dict(shot="main", crop=[40, 70, 1520, 545], area=[48, 150, 1340, 480]),
            dict(shot="filtered", crop=[40, 70, 1520, 375], area=[48, 650, 1340, 330], label="예: ‘관찰’ 카드를 누른 화면")],
    items=[
        dict(n=1, title="상태 필터", desc="요약 카드 줄을 펼치고 접습니다. 지금 걸린 필터 이름이 함께 보입니다", rect=box("main", "filter_toggle")),
        dict(n=2, title="우선 점검 수", desc="지금 바로 점검이 필요한 ‘우선’ 모듈 수", rect=box("main", "priority_count"), at="r"),
        dict(n=3, title="확인 대상 · 미완료 작업", desc="경보가 걸린 모듈 수와 끝나지 않은 작업 건수", rect=box("main", "sum_check", "sum_work")),
        dict(n=4, title="상태별 카드", desc="전체·정상·관찰·우선 중 하나를 누르면 그 모듈만 봅니다", rect=box("main", "sum_total", "sum_priority"), at="tr"),
        dict(n=5, title="모듈 칸 색", desc="초록 정상 · 노랑 관찰 · 빨강 우선 · 회색 점선 대기(비가동)", rects=[box("main", "m_02M02"), box("main", "m_01M02"), box("main", "m_05M01")], at="tr"),
        dict(n=6, title="선택된 모듈", desc="굵은 테두리. 칸을 누르면 오른쪽 위험도·추이·기록이 그 모듈로 바뀝니다", rect=box("main", "m_01M01")),
        dict(n=7, title="필터 적용 예", desc="‘관찰’ 카드를 누르면 관찰 모듈만 남고 화면 폭이 그래프 쪽으로 넓어집니다", panel=1, rects=[box("filtered", "sum_watch"), box("filtered", "filter_toggle"), box("filtered", "grid")]),
    ]))

# 3. 위험도 변화 카드
S.append(dict(name="risk-change", title="위험도 변화 카드", sub="고른 모듈의 위험이 얼마나, 어느 쪽으로 바뀌었는지와 먼저 볼 부위를 알려 줍니다.",
    panels=[dict(shot="main", crop=[56, 610, 595, 420])],
    items=[
        dict(n=1, title="현재 3시간 위험도", desc="가장 최근 예측값", rect=box("main", "rb_now")),
        dict(n=2, title="6시간 전 대비", desc="빨강 ▲ 증가, 초록 ▼ 감소. 아래에 비교 기준 시각과 값", rect=box("main", "rb_change", [270, 725, 110, 20])),
        dict(n=3, title="경보", desc="활성 경보의 경과 시간, 경보 번호·발령 시각, 발령 당시 위험도", rect=box("main", "rb_alarm"), at="tr"),
        dict(n=4, title="권장 조치", desc="경보 상세 기준으로 원인 부위를 위험 비중이 큰 순서대로 표시", rect=box("main", "rb_list")),
    ]))

# 4. 위험 추이
S.append(dict(name="risk-trend", title="위험 추이", sub="예측 위험도 두 가지와 최근 24시간 흐름을 함께 봅니다.",
    panels=[dict(shot="main", crop=[660, 213, 884, 576])],
    items=[
        dict(n=1, title="모듈 · 상태 · 원인 요약", desc="고른 모듈과 상태, 의심 원인 한 줄 설명", rect=box("main", "trend_module", [692, 314, 420, 36])),
        dict(n=2, title="경보 발령", desc="발령 시각과 당시 위험도. ‘차트에 표시’로 그래프에 세로선을 그립니다", rect=box("main", "trend_alarm")),
        dict(n=3, title="경보 확인", desc="미확인 경보를 확인 처리합니다 (다음 장 참고)", rect=box("main", "alarm_ack")),
        dict(n=4, title="향후 3시간 위험도", desc="숫자 아래 ‘근거 보기’로 산출 근거 창을 엽니다", rect=box("main", "risk_six", [1131, 340, 120, 18]), at="tr"),
        dict(n=5, title="향후 12시간 위험도", desc="기준을 넘은 횟수와 경보 관리 상태도 함께 표시", rect=box("main", "risk_day", [1303, 336, 210, 20]), at="tr"),
        dict(n=6, title="위험 그래프", desc="초록 원 3시간 · 파랑 마름모 12시간. 점선은 경보 기준선", rect=box("main", "chart")),
        dict(n=7, title="확대 보기", desc="그래프를 크게 열고 같은 기간 조치 기록을 함께 봅니다", rect=box("main", "expand"), at="tr"),
    ]))

# 5. 설비 대기 구간
idle_chart = B["idle"]["chart"]
standby_rect = [idle_chart[0] + idle_chart[2] - 44, idle_chart[1] + 8, 40, idle_chart[3] - 34]   # 그래프 오른쪽 회색 대기 구간
S.append(dict(name="standby", title="설비 대기(비가동) 표시", sub="30분 넘게 가동 기록이 없는 모듈은 위험도 판단을 보류하고 ‘대기’로 표시합니다.",
    panels=[dict(shot="idle", crop=[56, 213, 596, 645], area=[48, 150, 560, 890]),
            dict(shot="idle", crop=[660, 213, 884, 478], area=[630, 150, 758, 410]),
            dict(shot="idle", crop=[1000, 330, 515, 340], area=[630, 580, 758, 460], align="left", label="그래프 오른쪽 끝 확대")],
    items=[
        dict(n=1, title="대기 모듈 칸", desc="회색 점선 칸. 위험도 판단을 보류한 상태", rect=box("idle", "m_05M01"), at="tr"),
        dict(n=2, title="판단 보류", desc="위험도 변화 카드에 수치 대신 ‘판단 보류’와 사유 표시", rect=box("idle", "rb_now", "rb_alarm")),
        dict(n=3, title="대기 배지와 사유", desc="‘30분 이상 비가동 · 위험도 판단 보류’", panel=1, rect=box("idle", "trend_module")),
        dict(n=4, title="그래프의 대기 구간", desc="대기가 시작된 시각부터 회색 띠로 표시하고, 값이 없는 곳은 선을 잇지 않습니다", panel=2, rect=standby_rect, at="tr"),
        dict(n=5, title="범례", desc="대기 구간이 있으면 범례에 ‘설비 대기’가 추가됩니다", panel=1, rect=box("idle", "standby_legend")),
    ]))

# 6. 확대 보기
S.append(dict(name="zoom", title="확대 보기", sub="위험 추이 그래프를 화면 가득 키워 보고, 같은 기간의 조치 기록을 함께 확인합니다.",
    panels=[dict(shot="zoom", crop=[0, 158, 1600, 884])],
    items=[
        dict(n=1, title="모듈 · 기간", desc="고른 모듈의 최근 24시간 위험 추이", rect=box("zoom", "title")),
        dict(n=2, title="큰 그래프", desc="두 예측선과 경보 기준선을 크게 봅니다", rect=box("zoom", "canvas", pad=-6)),
        dict(n=3, title="같은 기간 조치 기록", desc="그래프 기간 안의 경보·조치 기록을 한 줄로 모아 보여 줍니다", rect=box("zoom", "history")),
        dict(n=4, title="닫기", desc="원래 화면으로 돌아갑니다", rect=box("zoom", "close"), at="tr"),
    ]))

# 7. 근거 보기
ev = B["evidence"]["cutaway_box"]
S.append(dict(name="evidence", title="근거 보기", sub="위험도 숫자 아래 ‘근거 보기’를 누르면 열립니다. 어느 부위가, 어떤 요인 때문에 위험한지 보여 줍니다.",
    panels=[dict(shot="evidence", crop=[320, 0, 1280, 900])],
    items=[
        dict(n=1, title="추정 점검 위치", desc="설비 절단도에서 의심 부위를 번호로 짚어 줍니다", rect=[ev[0], ev[1], ev[2], 270]),
        dict(n=2, title="의심 부위 설명", desc="부품 이름, 의심 내용, 관련 센서 이름", rect=[ev[0], ev[1] + 410, ev[2], 145]),
        dict(n=3, title="위험도와 경보 기준", desc="고른 예측 구간의 위험도, 경보 기준, 예측 기준 시각", rect=box("evidence", "head", "value", [1199, 190, 230, 40])),
        dict(n=4, title="부위별 위험 비중", desc="색 막대로 원인 부위별 몫과 권장 조치를 표시", rect=box("evidence", "parts")),
        dict(n=5, title="위험을 바꾼 요인", desc="빨강 ▲ 위험을 높인 요인, 초록 ▼ 낮춘 요인과 그 비중", rect=box("evidence", "factors_up", "factors_down", [1199, 538, 383, 20])),
        dict(n=6, title="전체 요인 보기", desc="모든 요인을 펼쳐 봅니다", rect=box("evidence", "all")),
        dict(n=7, title="닫기", desc="× 또는 바깥을 눌러 닫습니다", rect=box("evidence", "close"), at="tr"),
    ]))

# 8. 경보 확인과 기록을 그래프에 표시
S.append(dict(name="alarm-ack", title="경보 확인과 조치 기록 보기", sub="경보를 봤다는 표시를 남기고, 기록을 그래프 위 시각과 맞춰 봅니다.",
    panels=[dict(shot="ack", crop=[660, 206, 884, 962])],
    items=[
        dict(n=1, title="경보 확인", desc="‘경보 확인’을 누르면 확인자·시각이 남습니다. 잘못 눌렀으면 ‘확인 취소’", rect=box("ack", "alarm_ack")),
        dict(n=2, title="그래프에 표시", desc="기록의 ‘차트에 표시’를 누르면 그 시각에 세로선이 그려집니다", rect=[1180, 432, 56, 280], at="tr"),
        dict(n=3, title="표시한 기록", desc="세로선이 가리키는 기록의 시각과 내용", rect=box("ack", "marker", pad=2)),
        dict(n=4, title="기록 필터", desc="전체 · 진행 중·보류 · 경보 관련으로 골라 봅니다", rect=box("ack", "history_filter")),
        dict(n=5, title="기록 항목", desc="시각, 구분, 내용, 처리 상태·작업자·연결 경보", rect=box("ack", "history_second"), at="tr"),
    ]))

# 9. 조치 기록 남기기
S.append(dict(name="record", title="조치 기록 남기기", sub="‘+ 조치 기록’을 누르면 입력 칸이 열립니다. 고른 모듈에 기록됩니다.",
    panels=[dict(shot="record", crop=[660, 805, 884, 392])],
    items=[
        dict(n=1, title="+ 조치 기록", desc="입력 칸을 열고 닫습니다", rect=box("record", "history_add"), at="tr"),
        dict(n=2, title="작업 시각", desc="날짜와 시각(KST)을 고릅니다", rect=box("record", "datetime", [705, 890, 120, 18])),
        dict(n=3, title="작업 구분 · 처리 상태", desc="점검·조치 등 구분과 진행 중·완료 등 상태", rects=[box("record", "log_type"), box("record", "maint_status")], at="tr"),
        dict(n=4, title="경보와 연결", desc="활성 경보가 있으면 그 경보에 기록을 묶습니다", rect=box("record", "link_alarm")),
        dict(n=5, title="조치 내용 · 저장", desc="내용을 적고 ‘저장’. 그만두려면 ‘취소’", rect=box("record", "content", "submit", "cancel")),
    ]))

# 10. 모델 정보
S.append(dict(name="model", title="예측 모델 정보", sub="상단의 ‘모델’ 단추를 누르면 지금 쓰는 예측 모델과 경보 규칙을 볼 수 있습니다 (조회 전용).",
    panels=[dict(shot="model", crop=[440, 8, 720, 600], area=[48, 150, 660, 890], label="창 위쪽"),
            dict(shot="model", crop=[440, 596, 720, 596], area=[728, 150, 660, 890], label="창 아래쪽 (계속)"),
            dict(shot="main", crop=[1110, 6, 440, 50], area=[48, 770, 660, 76], align="left", label="상단 막대의 모델 단추")],
    items=[
        dict(n=1, title="모델 단추", desc="상단 막대에 현재 모델 버전이 적혀 있습니다. 누르면 이 창이 열립니다", panel=2, rect=box("main", "model")),
        dict(n=2, title="버전 · 승격 게이트", desc="모델 버전별 상태와 재현율·오경보 지표", rect=[465, 82, 670, 172]),
        dict(n=3, title="개요", desc="모델 이름·버전·구성·예측 간격", rect=box("model", "overview_title", "overview")),
        dict(n=4, title="경보 판정 규칙", desc="경보 기준값, 연속 판정, 대기 판단, 경보 유지 시간 등", panel=1, rect=box("model", "rules_title", [465, 640, 670, 418])),
        dict(n=5, title="모델 성능 · 학습 구성", desc="창 안에서 아래로 내리면 이어서 나옵니다", panel=1, rect=[465, 1082, 670, 106]),
        dict(n=6, title="닫기", desc="", rect=box("model", "close"), at="tr"),
    ]))

# 11. 재생 막대와 화면 밝기 (위: 상단 막대 확대, 아래: 과거 시점 재생 예 / 어두운 화면)
S.append(dict(name="replay-theme", title="재생 막대와 화면 밝기", sub="지난 시점의 상태를 다시 돌려 보고, 화면을 밝게·어둡게 바꿀 수 있습니다.",
    panels=[dict(shot="replay", crop=[690, 4, 870, 54], area=[48, 150, 1340, 84]),
            dict(shot="replay", crop=[660, 0, 900, 720], area=[48, 262, 660, 700], label="시점 막대를 옮긴 예: 기준 시각과 그래프 기간이 그 시점으로 바뀜"),
            dict(shot="dark", crop=[660, 0, 900, 720], area=[728, 262, 660, 700], label="달 모양 단추를 누른 예: 어두운 화면")],
    items=[
        dict(n=1, title="재생 · 정지", desc="기록된 기간을 시간 순서로 다시 돌려 봅니다", rect=box("replay", "replay_toggle")),
        dict(n=2, title="재생 속도", desc="1초에 흐를 시간 (4초 ~ 6시간)", rect=box("replay", "replay_speed")),
        dict(n=3, title="시점 막대", desc="끌어서 원하는 과거 시점으로 이동. 맨 오른쪽이 가장 최근", rect=box("replay", "replay_slider")),
        dict(n=4, title="데이터 출처 · 기준 시각", desc="지금 보고 있는 데이터의 시점", rect=[1118, 16, 200, 30]),
        dict(n=5, title="모델 단추", desc="예측 모델 정보 창을 엽니다", rect=box("replay", "model")),
        dict(n=6, title="화면 밝기 전환", desc="밝은 화면 ↔ 어두운 화면. 다음 접속에도 유지됩니다", rect=box("replay", "theme"), at="tr"),
    ]))


# ---------------- HTML 만들기 ----------------
def fit(crop, area):
    """crop 을 area 안에 비율 유지로 맞출 때의 배율과 실제 칸 [x, y, w, h]"""
    s = min(area[2] / crop[2], area[3] / crop[3])
    w, h = crop[2] * s, crop[3] * s
    return s, [area[0] + (area[2] - w) / 2, area[1], w, h]   # 세로는 위쪽 정렬


def slide_html(idx, total, sd):
    default_area = [48, 150, 1340, 890]                     # 그림 칸 기본 위치
    parts, bubbles = [], []
    placed = []
    for pi, p in enumerate(sd["panels"]):
        s, a = fit(p["crop"], p.get("area", default_area))
        if p.get("align") == "left":
            a[0] = p["area"][0]
        placed.append((s, a, p["crop"]))
        img = SHOTS / f'{p["shot"]}.png'
        cx, cy = p["crop"][0], p["crop"][1]
        # 원본(1600 CSS px 폭)을 배율 s 로 키우고 crop 위치만큼 밀어서 보이게 함
        parts.append(f'<div class="panel" style="left:{a[0]}px;top:{a[1]}px;width:{a[2]}px;height:{a[3]}px">'
                     f'<img src="file://{img}" style="width:{1600 * s}px;left:{-cx * s}px;top:{-cy * s}px"></div>')
        if p.get("label"):
            parts.append(f'<div class="plabel" style="left:{a[0]}px;top:{a[1] + a[3] + 6}px">{html.escape(p["label"])}</div>')
    for it in sd["items"]:
        s, a, crop = placed[it.get("panel", 0)]
        rects = it.get("rects") or [it["rect"]]               # 강조 사각형 여러 개 가능, 말풍선은 첫 번째에
        first = None
        for r in rects:
            # 원본 좌표 → 결과 이미지 좌표 (칸 밖으로 나가지 않게 자름)
            x1 = max(a[0], a[0] + (r[0] - crop[0]) * s); y1 = max(a[1], a[1] + (r[1] - crop[1]) * s)
            x2 = min(a[0] + a[2], a[0] + (r[0] + r[2] - crop[0]) * s); y2 = min(a[1] + a[3], a[1] + (r[1] + r[3] - crop[1]) * s)
            big = (x2 - x1) * (y2 - y1) > 60000                # 넓은 영역은 테두리만
            bubbles.append(f'<div class="hl{" big" if big else ""}" style="left:{x1}px;top:{y1}px;width:{x2 - x1}px;height:{y2 - y1}px"></div>')
            first = first or (x1, y1, x2, y2)
        x1, y1, x2, y2 = first
        at = it.get("at", "tl")
        if at == "r":                                         # 사각형 오른쪽 바깥 가운데
            bx, by = x2 + 26, (y1 + y2) / 2
        else:                                                 # 사각형 왼쪽/오른쪽 위 모서리
            bx = x2 if at.endswith("r") else x1
            by = y1
            bx = min(max(bx, a[0] + 6), a[0] + a[2] - 6); by = max(by, a[1] + 6)
        bubbles.append(f'<div class="bubble" style="left:{bx}px;top:{by}px">{it["n"]}</div>')
    legend = "".join(
        f'<li><span class="num">{it["n"]}</span><div><b>{html.escape(it["title"])}</b>'
        + (f'<p>{html.escape(it["desc"])}</p>' if it["desc"] else "") + "</div></li>" for it in sd["items"])
    return f'''<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><style>
  * {{ box-sizing: border-box; margin: 0; }}
  body {{ width: {CW}px; height: {CH}px; overflow: hidden; background: #f2efe3; color: #22241a;
         font-family: "Noto Sans CJK KR", "Malgun Gothic", sans-serif; position: relative; }}
  .top {{ position: absolute; left: 48px; right: 48px; top: 30px; display: flex; align-items: baseline; gap: 20px; }}
  .step {{ font: 700 22px/1 "Noto Sans Mono CJK KR", monospace; color: {ACCENT}; letter-spacing: .02em; }}
  .step small {{ color: #8a8b78; font-weight: 500; }}
  h1 {{ font-size: 40px; font-weight: 800; letter-spacing: -.02em; }}
  .sub {{ position: absolute; left: 48px; top: 92px; font-size: 21px; color: #535544; }}
  .brand {{ position: absolute; right: 48px; top: 38px; font: 700 18px/1 sans-serif; letter-spacing: .18em; color: #546810; }}
  .panel {{ position: absolute; overflow: hidden; border-radius: 10px; background: #fbf9f2;
           box-shadow: 0 0 0 1px #d6d0bb, 0 10px 28px rgb(40 38 25 / .14); }}
  .panel img {{ position: absolute; max-width: none; }}
  .plabel {{ position: absolute; font-size: 17px; color: #535544; }}
  .hl {{ position: absolute; border: 3px solid {ACCENT}; border-radius: 6px; background: rgb(217 72 15 / .06);
        box-shadow: 0 0 0 2px rgb(255 255 255 / .7); }}
  .hl.big {{ background: none; }}
  .bubble {{ position: absolute; width: 38px; height: 38px; margin: -19px 0 0 -19px; border-radius: 50%;
            background: {ACCENT}; color: #fff; font: 800 21px/38px sans-serif; text-align: center;
            box-shadow: 0 0 0 3px #fff, 0 3px 8px rgb(0 0 0 / .3); }}
  .side {{ position: absolute; left: 1424px; right: 40px; top: 150px; bottom: 40px; padding: 30px 26px;
          background: #fbf9f2; border-radius: 12px; box-shadow: 0 0 0 1px #d6d0bb; }}
  .side ol {{ list-style: none; padding: 0; display: flex; flex-direction: column; gap: 22px; }}
  .side li {{ display: flex; gap: 14px; align-items: flex-start; }}
  .num {{ flex: none; width: 32px; height: 32px; border-radius: 50%; background: {ACCENT}; color: #fff;
         font: 800 18px/32px sans-serif; text-align: center; margin-top: 1px; }}
  .side b {{ display: block; font-size: 21px; line-height: 1.35; }}
  .side p {{ margin-top: 4px; font-size: 17px; line-height: 1.5; color: #535544; word-break: keep-all; }}
</style></head><body>
  <div class="top"><span class="step">{idx:02d} <small>/ {total:02d}</small></span><h1>{html.escape(sd["title"])}</h1></div>
  <div class="brand">WAFERS 사용법</div>
  <p class="sub">{html.escape(sd["sub"])}</p>
  {"".join(parts)}{"".join(bubbles)}
  <aside class="side"><ol>{legend}</ol></aside>
</body></html>'''


async def main():
    OUT.mkdir(exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--allow-file-access-from-files"])
        pg = await b.new_page(viewport={"width": CW, "height": CH}, device_scale_factor=1)
        for i, sd in enumerate(S, 1):
            f = OUT / f"slide.html"
            f.write_text(slide_html(i, len(S), sd), encoding="utf-8")
            await pg.goto(f"file://{f}")
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=str(OUT / f"{i:02d}-{sd['name']}.png"))
            print("만듦", f"{i:02d}-{sd['name']}.png")
        await b.close()

asyncio.run(main())
