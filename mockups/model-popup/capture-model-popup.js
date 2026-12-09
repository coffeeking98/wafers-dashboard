// 모델 정보 팝업 시안 캡처 스크립트 (대시보드 코드는 고치지 않는다)
// - 대시보드를 예시 모드(?api=off)·밝은 테마로 열고, 현재 팝업을 그대로 캡처한다.
// - 이어서 브라우저 안에서만 팝업 본문을 간소화 시안 마크업으로 바꿔 끼워 캡처한다 (파일 저장 없음).
// 실행: node capture-model-popup.js <대시보드 폴더> <출력 폴더>
'use strict';
const { chromium } = require('/tmp/pwnode/node_modules/playwright-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.argv[2];          // 대시보드 폴더 (index.html 위치)
const OUT = process.argv[3];           // PNG 저장 폴더
const PORT = 8093;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };

// 정적 파일 서버: 대시보드 폴더만 내보낸다
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(ROOT, url === '/' ? 'index.html' : url);
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

// ===== 간소화 시안 마크업 =====
// 운영자·설비책임자가 보는 3덩어리(지금 모델 / 경보 기준 / 성능 4개) + 접힌 '상세 보기'
// data-src 꼬리표: 값을 어디서 가져올지 표시 (서버 = DB·레지스트리, 고정 = 코드 고정값)
const SIMPLE_CSS = `
.mp-card{display:grid;gap:6px;padding:14px 16px;border:1px solid var(--line);border-radius:4px;background:var(--page)}
.mp-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px}
.mp-name{font-size:17px;font-weight:700}
.mp-ver{font-family:var(--mono);font-size:13px;color:var(--muted)}
.mp-desc{margin:0;color:var(--muted);font-size:13px}
.mp-rules{display:grid;gap:8px;margin:0;padding:0;list-style:none;font-size:14px}
.mp-rules li{display:grid;grid-template-columns:118px 1fr;gap:10px;align-items:baseline;padding:8px 0;border-bottom:1px solid var(--line)}
.mp-rules li:last-child{border-bottom:0}
.mp-tag{display:inline-block;padding:1px 8px;border-radius:3px;font-size:12px;font-weight:700;white-space:nowrap}
.mp-tag.p1{color:var(--priority-signal,#7a1626);background:#f6d9dd;border:1px solid #e3a2ad}
.mp-tag.p2{color:#6b4410;background:#f6e6c8;border:1px solid #d9b06c}
.mp-tag.etc{color:var(--muted);background:var(--raised);border:1px solid var(--line)}
.mp-rules b{font-family:var(--mono)}
.mp-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.mp-kpi{display:grid;gap:4px;align-content:start;padding:12px;border:1px solid var(--line);border-radius:4px}
.mp-kpi span{color:var(--muted);font-size:12px}
.mp-kpi strong{font-family:var(--mono);font-size:22px;line-height:1.1}
.mp-kpi small{color:var(--muted);font-size:12px;line-height:1.45;word-break:keep-all}
.mp-scope{margin:8px 0 0;color:var(--muted);font-size:12px}
.mp-detail{border:1px solid var(--line);border-radius:4px}
.mp-detail>summary{padding:11px 14px;cursor:pointer;font-size:14px;font-weight:600;color:var(--muted)}
.mp-detail[open]>summary{border-bottom:1px solid var(--line)}
.mp-detail-body{display:grid;gap:16px;padding:14px}
.mp-detail h4{margin:0 0 6px;font-size:13px;color:var(--muted);font-weight:600}
.mp-detail .model-facts{font-size:13px}
.mp-src{margin-inline-start:6px;padding:0 5px;border-radius:3px;font-size:10px;font-weight:600;vertical-align:1px;color:#2b5b98;background:#e3ecf7}
.mp-src.fix{color:#6b6a5a;background:#ece8da}
.mp-note{margin:0;color:var(--muted);font-size:12px}
@media (max-width:580px){.mp-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.mp-rules li{grid-template-columns:1fr;gap:2px}}
`;
const SRC = '<span class="mp-src" title="서버(DB·레지스트리) 값">서버</span>';
const FIX = '<span class="mp-src fix" title="코드 고정값">고정</span>';
const SIMPLE_HTML = `
<section class="model-section"><h3>지금 쓰는 모델</h3>
 <div class="mp-card">
  <div class="mp-row"><span class="mp-name">냉각 손실 조기경보</span>
   <span class="mp-ver">cooling_3h12h_v1.0${SRC}</span>
   <span class="model-active">운영 중${SRC}</span></div>
  <p class="mp-desc">10분마다 장비별로 <b>향후 3시간</b>·<b>향후 12시간</b> 안에 냉각 고장이 날 위험도를 계산합니다.${FIX}</p>
 </div></section>
<section class="model-section"><h3>경보는 언제 울리나요</h3>
 <ul class="mp-rules">
  <li><span><span class="mp-tag p1">우선 점검</span></span><span>3시간 위험도가 <b>8.1%</b>${SRC} 이상으로 <b>20분</b>(2회 연속) 이어질 때</span></li>
  <li><span><span class="mp-tag p2">관찰</span></span><span>12시간 위험도가 <b>12.8%</b>${SRC} 이상으로 <b>20분</b> 이어질 때 · 고압 재가동 규칙(R2·R4)에 걸릴 때</span></li>
  <li><span><span class="mp-tag etc">재알림 억제</span></span><span>한 번 울린 경보는 <b>12시간</b> 동안 다시 울리지 않습니다${FIX}</span></li>
  <li><span><span class="mp-tag etc">대기</span></span><span>최근 30분 안에 기록이 없는 장비는 판단하지 않고 대기로 표시합니다${FIX}</span></li>
 </ul></section>
<section class="model-section"><h3>얼마나 잘 맞나요</h3>
 <div class="mp-kpis">
  <div class="mp-kpi"><span>고장 포착률</span><strong>73.1%</strong><small>실제 고장 171건 중 125건을 미리 경보</small></div>
  <div class="mp-kpi"><span>출동 적중률</span><strong>29.3%</strong><small>경보 564건 중 165건이 실제 고장</small></div>
  <div class="mp-kpi"><span>오경보</span><strong>주 1.68회</strong><small>장비 1대 기준 · 목표 주 2.0회 이하</small></div>
  <div class="mp-kpi"><span>미리 알린 시간</span><strong>5.7시간</strong><small>경보부터 고장까지 (중앙값)</small></div>
 </div>
 <p class="mp-scope">시험 기간(약 4.5개월 · 장비 20대) 기준 고정 값${FIX} · 고장을 놓치지 않는 쪽(포착률)을 우선해 기준을 정했습니다.</p>
</section>
<details class="mp-detail"><summary>상세 보기 (모델 관리자용)</summary>
 <div class="mp-detail-body">
  <div id="mp-mlops-slot"></div>
  <div><h4>판정 세부</h4><dl class="model-facts">
   <dt>정밀 기준값</dt><dd class="mono">3시간 0.081336 · 12시간 0.127950${SRC}</dd>
   <dt>오경보 예산</dt><dd>3시간 주 1.07회 · 12시간 주 2.0회 (장비당)${FIX}</dd>
   <dt>12시간 → 3시간 승격</dt><dd>사용 (관찰 중 3시간 기준을 넘으면 우선 점검으로)${FIX}</dd>
   <dt>고압 재가동 규칙</dt><dd>R2: 12시간 이상 정지 후 재가동 2시간 이내 · R4: R2 또는 최근 24시간 고압 재발${FIX}</dd>
  </dl></div>
  <div><h4>모델 구성 · 학습</h4><dl class="model-facts">
   <dt>F2 점수</dt><dd>0.562 (포착률에 무게를 둔 종합 점수)${FIX}</dd>
   <dt>모델 구성</dt><dd>LightGBM·XGBoost·CatBoost 앙상블 · 3시간·12시간 합계 18모델 (약 3.7MB)${FIX}</dd>
   <dt>입력 피처</dt><dd>18개 (고장 이력 8 · 센서·정비 10)${FIX}</dd>
   <dt>평가 데이터</dt><dd>시험 구간 70~100% · 관측 고장 171건 · 사건·출동 단위 집계${FIX}</dd>
  </dl></div>
 </div></details>
<p class="mp-note">서버 = DB·모델 레지스트리에서 받아 자동으로 바뀌는 값 · 고정 = 화면 코드에 넣어 둔 값 (시안 표시용 꼬리표, 실제 화면에서는 숨김)</p>
`;

(async () => {
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  // 로그인 기록·밝은 테마를 페이지 로드 전에 넣는다
  const ctx = await browser.newContext({ deviceScaleFactor: 2 });
  await ctx.addInitScript(() => {
    sessionStorage.setItem('wafers.option-2.session', JSON.stringify({ user: '운영 책임자', role: 'operations' }));
    localStorage.setItem('wafers.theme', 'light');
    localStorage.setItem('wafers.guide.hide', '1');   // 첫 화면 안내 오버레이가 뜨지 않게
  });
  const page = await ctx.newPage();
  const open = async (w, h) => {
    // 크기를 정해 예시 모드로 열고 모델 팝업을 띄운다
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`http://127.0.0.1:${PORT}/index.html?api=off`);
    await page.waitForTimeout(800);
    await page.click('#model-open');
    await page.waitForTimeout(400);
  };
  const simplify = async () => {
    // 브라우저 안에서만 본문을 시안으로 바꾼다. 기존 버전 표(mlops)는 상세 보기 안으로 옮긴다
    await page.evaluate(([css, html]) => {
      const style = document.createElement('style'); style.textContent = css; document.head.append(style);
      const body = document.querySelector('#model-dialog .model-dialog-body');
      const mlops = document.getElementById('mlops-models');
      body.innerHTML = html;
      if (mlops) {
        mlops.querySelector('h3').textContent = '버전 관리 · 전환/롤백';
        mlops.style.borderBottom = '0'; mlops.style.paddingBottom = '0';
        document.getElementById('mp-mlops-slot').replaceWith(mlops);
      }
      document.getElementById('header-model-version').textContent = 'cooling_3h12h_v1.0';
    }, [SIMPLE_CSS, SIMPLE_HTML]);
    await page.waitForTimeout(200);
  };

  // 0) 현재 팝업: 긴 화면으로 열어 팝업 전체가 한 장에 들어오게
  await open(1280, 3000);
  const box = await page.locator('#model-dialog').boundingBox();
  await page.screenshot({ path: path.join(OUT, '00-current.png'), clip: { x: box.x - 20, y: box.y - 20, width: box.width + 40, height: box.height + 40 } });
  // 1) 간소화 시안 (상세 접힘) · 데스크톱 1600x1000
  await open(1600, 1000);
  await simplify();
  await page.screenshot({ path: path.join(OUT, '01-simple.png') });
  // 2) 상세 보기 펼침: 긴 화면에서 팝업만 잘라 저장
  await open(1280, 2400);
  await simplify();
  await page.evaluate(() => { document.querySelector('.mp-detail').open = true; });
  await page.waitForTimeout(200);
  const b2 = await page.locator('#model-dialog').boundingBox();
  await page.screenshot({ path: path.join(OUT, '02-simple-detail-open.png'), clip: { x: b2.x - 20, y: b2.y - 20, width: b2.width + 40, height: b2.height + 40 } });
  // 3) 좁은 화면(360) 확인용
  await open(360, 1600);
  await simplify();
  const b3 = await page.locator('#model-dialog').boundingBox();
  await page.screenshot({ path: path.join(OUT, '03-simple-360.png'), clip: { x: 0, y: Math.max(0, b3.y - 8), width: 360, height: b3.height + 16 } });
  await browser.close(); server.close();
})();
