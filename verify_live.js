/* 线上验收：https://cyc20261.github.io/study-agent/ */
const { spawn } = require('child_process');
const fs = require('fs'), http = require('http'), WebSocket = require('ws');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const get = u => new Promise((res, rej) => http.get(u, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d))); }).on('error', rej));
(async () => {
  const url = 'https://cyc20261.github.io/study-agent/';
  const c = spawn('D:/share/chrome.exe', ['--headless=new', '--no-proxy-server', '--disable-quic', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--remote-debugging-port=9348', '--remote-allow-origins=*', '--user-data-dir=D:/tmp/wb-live-check2', url], { stdio: 'ignore' });
  try {
    let p; for (let i = 0; i < 80; i++) { try { p = (await get('http://127.0.0.1:9348/json')).find(x => x.type === 'page' && x.url.includes('github.io')); if (p) break; } catch (e) { } await sleep(300); }
    const ws = new WebSocket(p.webSocketDebuggerUrl); await new Promise(r => ws.on('open', r));
    let id = 0; const q = new Map(), errors = [];
    ws.on('message', m => { m = JSON.parse(m); if (q.has(m.id)) { q.get(m.id)(m); q.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text); if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text); });
    const s = (method, params = {}) => new Promise(r => { q.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    const ev = async e => { const r = await s('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.result?.result?.value; };
    await s('Runtime.enable'); await s('Log.enable'); await s('Page.enable'); await sleep(6000);
    await s('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(1000);
    console.log('线上标题:', await ev('document.title'));
    console.log('工具数:', await ev('Object.keys(SA.tools).length'));
    console.log('题库数:', await ev('window.C_QUIZ.length'));
    console.log('桌宠实例数:', await ev('SA.pet.debug().count'));
    console.log('桌宠错误:', await ev('window.__petErr||"无"'));
    console.log('静态兜底隐藏:', await ev('document.querySelector("#fabFallback").classList.contains("hidden")'));
    await ev("document.querySelector('[data-view=game]').click()"); await sleep(800);
    console.log('关卡数:', await ev('document.querySelectorAll("#gameMap .level").length'));
    console.log('闯关页桌宠就绪:', await ev('SA.pet.debug().count'));
    const shot = await s('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync('live_shot.png', Buffer.from(shot.result.data, 'base64'));
    console.log('控制台错误:', errors.length ? errors.slice(0, 5) : '无');
  } finally { c.kill(); }
})().catch(e => { console.error('线上验收失败:', e); process.exit(1); });
