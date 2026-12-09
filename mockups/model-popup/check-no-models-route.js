// /api/models/* 경로가 없는 서버(develop API)를 흉내: 그 경로만 404 로 돌려 기준값 판별이 되는지 본다
const { chromium } = require('/tmp/pwnode/node_modules/playwright-core');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = '/tmp/dash';
const server = http.createServer((req, res) => { const f = path.join(ROOT, req.url.split('?')[0]); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(f).pipe(res); });
(async () => {
  await new Promise(r => server.listen(8095, r));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 1800 } });
  await ctx.addInitScript(() => { sessionStorage.setItem('wafers.option-2.session', '{"user":"x","at":"x"}'); localStorage.setItem('wafers.guide.hide', '1'); });
  await ctx.route('**/api/models/**', r => r.fulfill({ status: 404, body: '{}' }));
  const p = await ctx.newPage();
  await p.goto('http://127.0.0.1:8095/index.html?api_base=' + encodeURIComponent('http://127.0.0.1:8100'));
  await p.waitForTimeout(4000); await p.click('#model-open');
  await p.evaluate(() => { document.getElementById('model-detail').open = true; });
  console.log((await p.locator('#model-dialog').innerText()).split('\n').filter(l => /d0_|cooling|버전 확인|포착률|70\.3|DB 성능|이 버전/.test(l)).join('\n'));
  await b.close(); server.close();
})();
