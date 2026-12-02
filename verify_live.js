/* 线上验收：https://cyc20261.github.io/study-agent/ */
const { spawn } = require('child_process');
const fs = require('fs'), http = require('http'), WebSocket = require('ws');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const get = u => new Promise((res, rej) => http.get(u, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d))); }).on('error', rej));
(async () => {
  const url = 'https://cyc20261.github.io/study-agent/';
  const c = spawn('D:/share/chrome.exe', ['--headless=new', '--no-proxy-server', '--disable-quic', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--remote-debugging-port=9348', '--remote-allow-origins=*', '--user-data-dir=D:/tmp/wb-live-final', url], { stdio: 'ignore' });
  try {
    let p; for (let i = 0; i < 80; i++) { try { p = (await get('http://127.0.0.1:9348/json')).find(x => x.type === 'page' && x.url.includes('github.io')); if (p) break; } catch (e) { } await sleep(300); }
    const ws = new WebSocket(p.webSocketDebuggerUrl); await new Promise(r => ws.on('open', r));
    let id = 0; const q = new Map(), errors = [];
    ws.on('message', m => { m = JSON.parse(m); if (q.has(m.id)) { q.get(m.id)(m); q.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text); if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text); });
    const s = (method, params = {}) => new Promise(r => { q.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    const ev = async e => { const r = await s('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.result?.result?.value; };
    await s('Runtime.enable'); await s('Log.enable'); await s('Page.enable');
    // 冷缓存下 GitHub Pages 的桌宠模块 / 怪物立绘可能要十几秒，轮询等就绪而非死等
    for (let i = 0; i < 24; i++) {
      const petOk = await ev('!!(window.SA && SA.pet && SA.pet.ready())');
      const imgOk = await ev('(()=>{const f=document.querySelector("#monFighter");const i=f&&f.querySelector("img");return !!(f&&((i&&i.complete&&i.naturalWidth>0)||f.classList.contains("img-fallback")))})()');
      if (petOk && imgOk) break;
      await sleep(1000);
    }
    await sleep(800);
    await s('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(1000);
    console.log('线上标题:', await ev('document.title'));
    console.log('工具数:', await ev('Object.keys(SA.tools).length'));
    console.log('题库数:', await ev('window.C_QUIZ.length'));
    console.log('桌宠实例数:', await ev('SA.pet.debug().count'));
    console.log('桌宠诊断:', await ev('JSON.stringify(SA.pet.debug())'));
    console.log('桌宠舞台 live 标记:', await ev('document.querySelector("#petStage").className'));
    console.log('桌宠错误:', await ev('window.__petErr||"无"'));
    console.log('静态兜底隐藏:', await ev('document.querySelector("#fabFallback").classList.contains("hidden")'));
    console.log('hero 小云完整在卡片内:', await ev(`(()=>{
      const h=document.querySelector('.hero').getBoundingClientRect(),b=SA.pet.ready()?SA.pet.debug().box:null;
      if(!b) return false; const s=document.querySelector('#petStage').getBoundingClientRect();
      return s.left+b.x>=h.left-2 && s.left+b.x+b.w<=h.right+2 && s.top+b.y>=h.top-2 && s.top+b.y+b.h<=h.bottom+2;
    })()`));
    await ev("document.querySelector('[data-view=game]').click()"); await sleep(800);
    console.log('关卡数:', await ev('document.querySelectorAll("#gameMap .level").length'));
    console.log('闯关页桌宠就绪:', await ev('SA.pet.debug().count'));
    const shot = await s('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync('live_shot.png', Buffer.from(shot.result.data, 'base64'));

    // 线上打怪模式：进第一关、答对一题，看出拳与掉血
    await ev('document.querySelector("#gameMap .level[data-level=\\"0\\"]").click()'); await sleep(700);
    console.log('战斗舞台:', await ev('!!document.querySelector("#battleStage")'));
    console.log('怪物角色呈现:', await ev('(()=>{const f=document.querySelector("#monFighter");const i=f.querySelector("img");return (i&&i.complete&&i.naturalWidth>0)?"图片":(f.classList.contains("img-fallback")?"emoji 兜底":"缺失")})()'));
    const ans = await ev('SA.load().game.current.qs[0].a');
    await ev(`document.querySelector('#gameOpts .opt[data-i="${ans}"]').click()`); await sleep(450);
    console.log('答对后血量 小云/怪物:', await ev('document.querySelector("#petHpTxt").textContent + " / " + document.querySelector("#monHpTxt").textContent'));
    console.log('出拳反馈:', await ev('document.querySelector("#petFighter").className + " | " + document.querySelector("#battleMsg").textContent'));
    const bshot = await s('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync('live_battle.png', Buffer.from(bshot.result.data, 'base64'));
    const netErrors = errors.filter(e => /ERR_CONNECTION_RESET|ERR_QUIC|net::/.test(e));
    const jsErrors = errors.filter(e => !/ERR_CONNECTION_RESET|ERR_QUIC|net::/.test(e));
    console.log('网络抖动（资源重试/兜底已覆盖）:', netErrors.length ? netErrors.length + ' 条' : '无');
    console.log('JS / 控制台错误:', jsErrors.length ? jsErrors.slice(0, 5) : '无');
  } finally { c.kill(); }
})().catch(e => { console.error('线上验收失败:', e); process.exit(1); });
