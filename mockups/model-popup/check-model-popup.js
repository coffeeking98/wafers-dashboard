// 모델 정보 창(간소화판) 확인 캡처: 로컬 시험 API 연결 · 예시 모드, 밝은·어두운 테마, 1600px·360px
// 실행: node check-model-popup.js <대시보드 폴더> <출력 폴더> [API 주소]
'use strict';
const { chromium } = require('/tmp/pwnode/node_modules/playwright-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.argv[2];
const OUT = process.argv[3];
const API = process.argv[4] || 'http://127.0.0.1:8100';
const PORT = 8094;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

// 정적 파일 서버 (대시보드 폴더만)
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errors = [];
  // 한 장면: 테마·크기·데이터 출처를 정해 열고 모델 창을 캡처한다
  async function shot(name, { theme, width, height, query, open = false }) {
    const ctx = await browser.newContext({ deviceScaleFactor: 2, viewport: { width, height } });
    await ctx.addInitScript(t => {
      sessionStorage.setItem('wafers.option-2.session', JSON.stringify({ user: '운영 책임자', role: 'operations', at: 'x' }));
      localStorage.setItem('wafers.theme', t);
      localStorage.setItem('wafers.guide.hide', '1');   // 첫 화면 안내 오버레이 끔
    }, theme);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
    await page.goto(`http://127.0.0.1:${PORT}/index.html?${query}`);
    await page.waitForTimeout(4000);                    // 서버 조회·모델 정보 조회 대기
    await page.click('#model-open');
    if (open) await page.evaluate(() => { document.getElementById('model-detail').open = true; });
    await page.waitForTimeout(500);
    const box = await page.locator('#model-dialog').boundingBox();
    const pad = width < 500 ? 0 : 16;
    await page.screenshot({ path: path.join(OUT, `${name}.png`), clip: { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: Math.min(width, box.width + pad * 2), height: box.height + pad * 2 } });
    const text = await page.locator('#model-dialog').innerText();
    fs.writeFileSync(path.join(OUT, `${name}.txt`), text);
    await ctx.close();
  }
  const live = `api_base=${encodeURIComponent(API)}`;
  await shot('a-api-light-1600', { theme: 'light', width: 1600, height: 2000, query: live });
  await shot('b-api-light-detail', { theme: 'light', width: 1600, height: 2600, query: live, open: true });
  await shot('c-api-dark-1600', { theme: 'dark', width: 1600, height: 2000, query: live });
  await shot('d-off-light-1600', { theme: 'light', width: 1600, height: 2000, query: 'api=off' });
  await shot('e-off-dark-detail', { theme: 'dark', width: 1600, height: 2600, query: 'api=off', open: true });
  await shot('f-off-light-360', { theme: 'light', width: 360, height: 2400, query: 'api=off' });
  await shot('g-api-dark-360', { theme: 'dark', width: 360, height: 2400, query: live });
  fs.writeFileSync(path.join(OUT, 'errors.txt'), errors.join('\n'));
  await browser.close(); server.close();
})();
