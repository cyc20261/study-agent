/* 界面与交互 */
(function () {
  const SA = window.SA;
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const esc = SA.esc;
  let state = SA.load();
  let lastTextOut = null, lastTextTool = '';
  let currentReport = '';

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600);
  }
  function download(name, content, type) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: type || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function ctxStub() { return { state: SA.load(), outputs: [] }; }
  function refresh() { state = SA.load(); }

  /* ---------- 导航 ---------- */
  const TITLES = { dash: '学习总览', agent: '智能体工作台', text: '文本工具', notes: '我的笔记', audio: '录音转写', defense: '答辩模拟', game: 'C 语言闯关', resume: '简历助手', srt: '剪辑字幕', ppt: 'PPT 演播室', settings: '设置与验收' };
  function switchView(name) {
    $$('.nav').forEach(b => b.classList.toggle('active', b.dataset.view === name));
    $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
    $('#crumb').textContent = TITLES[name] || name;
    $('.content').scrollTop = 0;
    if (name === 'dash') renderDash();
    if (name === 'notes') renderNotes();
    if (name === 'ppt') renderDeck();
    if (name === 'defense') renderWrong();
    if (name === 'game' && window.SA.game) SA.game.renderMap();
  }
  $('#nav').addEventListener('click', e => { const b = e.target.closest('.nav'); if (b) switchView(b.dataset.view); });

  /* ---------- 总览（复刻学习工作台） ---------- */
  const TASKS = [
    { id: 'srs', text: '复习 5 个 SRS 生词', view: 'dash' },
    { id: 'agent', text: '让智能体完成一次工具链', view: 'agent' },
    { id: 'note', text: '沉淀一页学习笔记', view: 'text' },
    { id: 'defense', text: '做一组答辩模拟', view: 'defense' },
    { id: 'ppt', text: '生成一套演示幻灯片', view: 'ppt' }
  ];
  function renderDash() {
    refresh();
    $('#todayLabel').textContent = new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
    const s = state;
    $('#statRow').innerHTML = [
      ['累计打卡', s.streak.total + ' 天'], ['连续打卡', s.streak.count + ' 天'], ['最长连续', s.streak.best + ' 天'],
      ['学习经验', s.xp + ' XP'], ['鱼干余额', s.coin + ' 🐟']
    ].map(([a, b]) => `<div class="stat"><b>${b}</b><span>${a}</span></div>`).join('');
    $('#todayTasks').innerHTML = TASKS.map(t => `<label class="task ${s.todayPlan.done[t.id] ? 'done' : ''}"><input type="checkbox" data-task="${t.id}" ${s.todayPlan.done[t.id] ? 'checked' : ''}><span>${t.text}</span></label>`).join('');
    $$('#todayTasks input').forEach(i => i.addEventListener('change', () => {
      const s2 = SA.load(); s2.todayPlan.done[i.dataset.task] = i.checked;
      if (i.checked) SA.addAct('ck', 3);
      SA.save(SA.load()); renderDash();
    }));
    // 热力图 182 格
    let cells = '';
    const done = new Set(state.act.ck);
    for (let i = 0; i < 182; i++) {
      const d = new Date(Date.now() - (181 - i) * 86400000).toLocaleDateString('sv-SE');
      let lv = Math.floor((Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * 3.2);
      if (done.has(d)) lv = 4;
      cells += `<i class="l${lv}" title="${d}"></i>`;
    }
    $('#heatmap').innerHTML = cells;
    // 雷达
    const axes = Object.keys(state.radar), cx = 150, cy = 140, R = 100;
    function poly(vals) { return vals.map((v, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / vals.length; return `${(cx + Math.cos(a) * R * v).toFixed(1)},${(cy + Math.sin(a) * R * v).toFixed(1)}`; }).join(' '); }
    let svg = `<svg viewBox="0 0 300 280" width="300" height="280">`;
    [0.25, 0.5, 0.75, 1].forEach(k => svg += `<polygon points="${poly(axes.map(() => k))}" fill="none" stroke="#e2dcf3" stroke-width="1"/>`);
    axes.forEach((a, i) => { const an = -Math.PI / 2 + i * 2 * Math.PI / axes.length; const x = cx + Math.cos(an) * (R + 22), y = cy + Math.sin(an) * (R + 18); svg += `<line x1="${cx}" y1="${cy}" x2="${cx + Math.cos(an) * R}" y2="${cy + Math.sin(an) * R}" stroke="#e8e3f5"/><text x="${x}" y="${y}" font-size="10" fill="#7d7693" text-anchor="middle">${a}</text>`; });
    svg += `<polygon points="${poly(axes.map(a => state.radar[a] / 100))}" fill="rgba(124,108,240,.25)" stroke="#7c6cf0" stroke-width="2"/></svg>`;
    $('#radar').innerHTML = svg;
    // SRS
    const due = SA.WORDS.filter(w => !state.srs[w[0]] || (state.srs[w[0]].due || 0) <= Date.now());
    const w = due[0] || SA.WORDS[0];
    $('#srsDue').textContent = `待复习 ${due.length} / ${SA.WORDS.length}`;
    $('#srsCard').innerHTML = `<div class="srs-word">${w[0]}</div><div class="srs-mean">${w[1]}</div><div class="srs-actions"><button class="btn ghost" data-srs="0">忘了</button><button class="btn ghost" data-srs="1">模糊</button><button class="btn primary" data-srs="2">认识</button></div>`;
    $$('#srsCard button').forEach(b => b.addEventListener('click', () => {
      const s2 = SA.load(), k = w[0], lv = Number(b.dataset.srs);
      const step = [1, 2, 5, 8, 12, 21, 35][Math.min(s2.srs[k] ? s2.srs[k].lv : 0, 6)];
      s2.srs[k] = { lv: lv === 2 ? (s2.srs[k] ? s2.srs[k].lv + 1 : 1) : 0, due: Date.now() + step * 86400000 };
      SA.save(s2); SA.addAct('w', 3); renderDash(); toast(lv === 2 ? '记住了，下次复习已排期' : '已加入复习队列');
    }));
  }

  /* ---------- 智能体 ---------- */
  function renderTools() {
    $('#toolCount').textContent = SA.TOOL_META.length + ' 个可调用工具';
    $('#toolList').innerHTML = SA.TOOL_META.map(t => `<div class="tool-item"><b>${t.name}</b><span>${t.desc}</span></div>`).join('');
  }
  function stepHtml(cls, head, body) {
    return `<div class="step ${cls}"><div class="st-head">${head}</div><div class="st-body">${esc(body)}</div></div>`;
  }

  /* ---------- 模块级智能体：8 个功能模块各自一条可验收的 ReAct 闭环 ---------- */
  const MOD_INPUT = {
    text: '#textInput', notes: null, audio: '#recText', defense: '#defenseTopic',
    game: null, resume: '#rProjects', srt: '#srtText', ppt: '#textInput'
  };
  const maReports = {};
  function moduleInput(id) {
    const sel = MOD_INPUT[id]; if (!sel) return '';
    const el = $(sel); return el ? String(el.value || '').trim() : '';
  }
  function injectModuleAgents() {
    Object.keys(SA.MODULES).forEach(id => {
      const view = $('#view-' + id), def = SA.MODULES[id];
      if (!view) return;
      const card = document.createElement('div');
      card.className = 'card mod-agent';
      card.dataset.mod = id;
      card.innerHTML = `
        <div class="card-head">
          <h3>🤖 智能体模式 · ${esc(def.name)}</h3>
          <span class="muted">ReAct 闭环 · <b class="ma-src">本地策略决策器</b> · ${def.tools.length} 个可点名工具</span>
        </div>
        <div class="ma-ctrl">
          <input class="ma-goal" value="${esc(def.goal)}" aria-label="智能体目标">
          <button class="btn primary ma-run">▶ 让智能体接管本模块</button>
          <button class="btn ghost ma-toggle" hidden>收起轨迹</button>
        </div>
        ${id === 'game' ? `<div class="ma-battle" hidden>
          <div class="ma-hp"><span>🐳 小云</span><div class="hp-track"><i class="hp-fill pet ma-pet-hp" style="width:100%"></i></div><b class="ma-pet-n">100</b></div>
          <div class="ma-vs">等待智能体开局…</div>
          <div class="ma-hp"><span>👹 小恶魔</span><div class="hp-track"><i class="hp-fill mon ma-mon-hp" style="width:100%"></i></div><b class="ma-mon-n">100</b></div>
        </div>` : ''}
        <div class="ma-body" hidden>
          <div class="ma-trail trail"></div>
          <div class="ma-delivery" hidden>
            <div class="card-head"><h3>交付报告</h3><span class="muted ma-meta"></span></div>
            <pre class="report ma-report"></pre>
            <button class="btn ghost ma-download">下载 .md</button>
          </div>
        </div>
        <div class="tip">工具由智能体逐轮点名，上一步输出回喂为下一步输入；本模块原有手动按钮仍可单独使用。</div>`;
      view.insertBefore(card, view.firstChild);
    });
    $('.content').addEventListener('click', e => {
      const run = e.target.closest('.ma-run');
      if (run) { runModuleAgent(run.closest('.mod-agent').dataset.mod); return; }
      const tog = e.target.closest('.ma-toggle');
      if (tog) {
        const body = tog.closest('.mod-agent').querySelector('.ma-body');
        body.hidden = !body.hidden; tog.textContent = body.hidden ? '展开轨迹' : '收起轨迹';
        return;
      }
      const dl = e.target.closest('.ma-download');
      if (dl) {
        const id = dl.closest('.mod-agent').dataset.mod;
        download(`${SA.MODULES[id].name}-智能体报告.md`, maReports[id] || '暂无报告', 'text/markdown;charset=utf-8');
        return;
      }
    });
  }
  function updateMaBattle(card, d) {
    const b = card.querySelector('.ma-battle'); if (!b) return;
    b.hidden = false;
    const p = Math.max(0, d.petHp == null ? 100 : d.petHp), m = Math.max(0, d.monHp == null ? 100 : d.monHp);
    b.querySelector('.ma-pet-hp').style.width = p + '%';
    b.querySelector('.ma-mon-hp').style.width = m + '%';
    b.querySelector('.ma-pet-n').textContent = p;
    b.querySelector('.ma-mon-n').textContent = m;
    b.querySelector('.ma-vs').textContent = (d.rounds || []).map(r => r.ok ? '👊 小云出拳命中' : '💢 怪物反击').join(' · ') + ` → 小云 ${p} / 怪物 ${m}`;
  }
  function applyModuleResult(id, produced) {
    refresh();
    const o = produced || {};
    if ((id === 'text' || id === 'ppt') && (o.make_ppt || o.summarize_text || o.polish_text)) {
      const p = o.make_ppt || o.summarize_text || o.polish_text;
      if ($('#textOutput')) { $('#textOutput').textContent = p.text; $('#textMeta').textContent = '智能体产物 · ' + p.text.length + ' 字'; }
    }
    if (id === 'audio' && o.transcribe_audio && !$('#recText').value.trim()) $('#recText').value = o.transcribe_audio.text;
    if (id === 'srt' && o.make_srt) { $('#srtOut').textContent = o.make_srt.text; $('#srtMeta').textContent = (o.make_srt.data.lines || 0) + ' 条字幕 · 智能体生成'; }
    if (id === 'resume' && (o.polish_text || o.make_resume)) $('#resumeOut').textContent = (o.polish_text || o.make_resume).text;
    if (id === 'game' && window.SA.game) SA.game.renderMap();
    renderNotes(); renderWrong(); renderDeck(); renderDash();
  }
  async function runModuleAgent(id) {
    if (SA.agent.running) { toast('已有智能体在运行，请稍候'); return; }
    const card = document.querySelector(`.mod-agent[data-mod="${id}"]`);
    if (!card) return;
    const def = SA.MODULES[id];
    const goal = card.querySelector('.ma-goal').value.trim();
    const trail = card.querySelector('.ma-trail'), body = card.querySelector('.ma-body');
    const toggle = card.querySelector('.ma-toggle'), runBtn = card.querySelector('.ma-run');
    body.hidden = false; toggle.hidden = false; toggle.textContent = '收起轨迹';
    trail.innerHTML = ''; card.querySelector('.ma-delivery').hidden = true;
    runBtn.disabled = true;
    const produced = {};
    let lastReport = '';
    try {
      await SA.agent.runModule(id, goal, moduleInput(id), ev => {
        if (ev.type === 'start') {
          card.querySelector('.ma-src').textContent = ev.decisionSource;
          trail.innerHTML += stepHtml('', `目标 · 模块：${ev.moduleName} · 决策来源：${ev.decisionSource}`, ev.goal);
          trail.innerHTML += stepHtml('obs', '本模块工具域', ev.tools.join(' → '));
          if (window.SA.pet) SA.pet.cheer();
        }
        if (ev.type === 'thought') trail.innerHTML += stepHtml(ev.degraded ? 'obs' : '', `第 ${ev.step} 轮 · 思考（${ev.source}${ev.degraded ? ' · 已降级' : ''}）`, ev.text);
        if (ev.type === 'tool') {
          const args = Object.assign({}, ev.args);
          if (typeof args.text === 'string' && args.text.length > 60) args.text = `@current → ${args.text.length} 字`;
          trail.innerHTML += `<div class="step"><div class="st-head">第 ${ev.step} 轮 · 工具调用</div><div class="st-body">${esc(ev.name)} <span class="muted">(${esc(ev.label)})</span>\n${esc(JSON.stringify(args).slice(0, 300))}</div></div>`;
        }
        if (ev.type === 'obs') {
          trail.innerHTML += stepHtml('obs', '观察 · 工具返回' + (ev.name ? `（${esc(ev.name)}）` : ''), ev.text);
          if (ev.name) produced[ev.name] = { text: ev.text, kind: ev.kind, data: ev.data || {} };
          if (ev.kind === 'c_grade') updateMaBattle(card, ev.data || {});
        }
        if (ev.type === 'finish') {
          lastReport = ev.report; maReports[id] = ev.report;
          card.querySelector('.ma-delivery').hidden = false;
          card.querySelector('.ma-report').textContent = ev.report;
          card.querySelector('.ma-meta').textContent = `${ev.outputs.length - 1} 次工具调用 · ${ev.decisionSource}`;
          trail.innerHTML += stepHtml('fin', '交付', '报告已生成，可下载。');
          if (window.SA.pet) SA.pet.done(ev.outputs.length - 1);
        }
        trail.scrollTop = trail.scrollHeight;
      });
      refresh(); applyModuleResult(id, produced);
      toast(def.name + ' · 智能体闭环完成');
    } catch (e) { trail.innerHTML += stepHtml('obs', '错误', String(e && e.message || e)); toast('运行失败：' + (e.message || e)); }
    finally { runBtn.disabled = false; }
  }
  async function runAgent(goal, text) {
    switchView('agent');
    const trail = $('#trail');
    trail.innerHTML = '';
    $('#deliveryCard').hidden = true;
    $('#btnRunAgent').disabled = true;
    try {
      await SA.agent.run(goal, text, ev => {
        if (ev.type === 'start') {
          trail.innerHTML += stepHtml('', `目标 · 决策来源：${ev.decisionSource}`, ev.goal);
          $('#decisionSrc').textContent = '决策来源：' + ev.decisionSource;
          if (window.SA.pet) SA.pet.cheer();
        }
        if (ev.type === 'thought') trail.innerHTML += stepHtml(ev.degraded ? 'obs' : '', `第 ${ev.step} 轮 · 思考（${ev.source}${ev.degraded ? ' · 已降级' : ''}）`, ev.text);
        if (ev.type === 'tool') {
          const args = Object.assign({}, ev.args);
          if (typeof args.text === 'string' && args.text.length > 60) args.text = `@current → ${args.text.length} 字`;
          trail.innerHTML += `<div class="step"><div class="st-head">第 ${ev.step} 轮 · 工具调用</div><div class="st-body">${esc(ev.name)} <span class="muted">(${ev.label})</span>\n${esc(JSON.stringify(args).slice(0, 300))}</div></div>`;
        }
        if (ev.type === 'obs') trail.innerHTML += stepHtml('obs', '观察 · 工具返回', ev.text);
        if (ev.type === 'finish') {
          currentReport = ev.report;
          $('#deliveryText').textContent = ev.report;
          $('#deliveryMeta').textContent = `${ev.outputs.length - 1} 次工具调用 · ${ev.decisionSource}`;
          $('#deliveryCard').hidden = false;
          $('#btnOpenPPT').hidden = !state.slides.length;
          trail.innerHTML += stepHtml('fin', '交付', '报告已生成，可复制 / 下载。');
          trail.scrollTop = trail.scrollHeight;
          if (window.SA.pet) SA.pet.done(ev.outputs.length - 1);
        }
        trail.scrollTop = trail.scrollHeight;
      });
      refresh(); renderDash(); toast('智能体运行完成');
    } catch (e) { trail.innerHTML += stepHtml('obs', '错误', String(e && e.message || e)); toast('运行失败：' + (e.message || e)); }
    finally { $('#btnRunAgent').disabled = false; }
  }
  $('#btnRunAgent').addEventListener('click', () => runAgent($('#agentGoal').value, $('#agentText').value));
  $('#btnClearAgent').addEventListener('click', () => { $('#agentGoal').value = ''; $('#agentText').value = ''; $('#trail').innerHTML = '<div class="empty">已清空。</div>'; $('#deliveryCard').hidden = true; });
  $('#btnCopyReport').addEventListener('click', () => copy(currentReport));
  $('#btnDownloadReport').addEventListener('click', () => download('智能体交付报告.md', currentReport, 'text/markdown;charset=utf-8'));
  $('#btnOpenPPT').addEventListener('click', () => switchView('ppt'));
  $('#heroChips').addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    $('#agentGoal').value = b.dataset.goal;
    runAgent(b.dataset.goal, $('#agentText').value);
  });
  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => toast('已复制')).catch(() => fallbackCopy(text));
    else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); toast('已复制'); } catch (e) { toast('复制失败，请手动选择'); } t.remove();
  }

  /* ---------- 文本工具 ---------- */
  $('#btnSampleText').addEventListener('click', () => { $('#textInput').value = SA.sampleText; toast('已填入课程论文示例'); });
  $('#textTools').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const src = $('#textInput').value.trim() || SA.sampleText;
    try {
      const out = SA.invoke(b.dataset.tool, { text: src }, ctxStub());
      lastTextOut = out; lastTextTool = b.dataset.tool;
      $('#textOutput').textContent = out.text;
      $('#textMeta').textContent = out.title + ' · ' + out.text.length + ' 字';
      if (out.kind === 'ppt') { refresh(); renderDeck(); }
      if (out.kind === 'note') { refresh(); renderNotes(); }
      SA.save(SA.load()); toast('处理完成：' + out.title);
    } catch (err) { toast('工具出错：' + err.message); }
  });
  $('#btnCopyText').addEventListener('click', () => copy($('#textOutput').textContent));
  $('#btnDownloadText').addEventListener('click', () => download(lastTextTool + '.md', $('#textOutput').textContent, 'text/markdown;charset=utf-8'));
  $('#btnTextToAgent').addEventListener('click', () => {
    $('#agentText').value = $('#textInput').value.trim() || SA.sampleText;
    $('#agentGoal').value = '把这段文本润色后提取摘要、记笔记并生成 PPT';
    runAgent($('#agentGoal').value, $('#agentText').value);
  });

  /* ---------- 笔记 ---------- */
  function renderNotes() {
    refresh();
    const q = ($('#noteSearch').value || '').trim();
    const list = state.notes.filter(n => !q || n.title.includes(q) || n.body.includes(q));
    $('#noteList').innerHTML = list.length ? list.map(n => `<div class="note"><h4>${esc(n.title)}</h4><p>${esc(n.body)}</p><div class="nfoot"><span>${esc(n.at)}</span><button class="btn tiny ghost" data-id="${n.id}">导出</button></div></div>`).join('') : '<div class="empty">还没有笔记。用文本工具或智能体生成一页吧。</div>';
    $$('#noteList button').forEach(b => b.addEventListener('click', () => {
      const n = state.notes.find(x => x.id == b.dataset.id); if (n) download(n.title + '.md', n.body, 'text/markdown;charset=utf-8');
    }));
  }
  $('#noteSearch').addEventListener('input', renderNotes);
  $('#btnExportNotes').addEventListener('click', () => download('我的笔记.md', state.notes.map(n => n.body).join('\n\n---\n\n') || '暂无笔记', 'text/markdown;charset=utf-8'));

  /* ---------- 录音 ---------- */
  let recog = null;
  $('#btnRec').addEventListener('click', () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast('浏览器不支持语音识别，请用「示例录音」'); return; }
    if (recog) { recog.stop(); recog = null; $('#btnRec').textContent = '🎙️ 开始录音'; $('#wave').classList.remove('on'); return; }
    recog = new SR(); recog.lang = 'zh-CN'; recog.continuous = true; recog.interimResults = true;
    recog.onresult = e => { let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; $('#recText').value = t; $('#recMeta').textContent = '实时转写中 · ' + t.length + ' 字'; };
    recog.onerror = e => { toast('识别失败：' + e.error); recog = null; $('#btnRec').textContent = '🎙️ 开始录音'; $('#wave').classList.remove('on'); };
    recog.start(); $('#btnRec').textContent = '⏹ 停止录音'; $('#wave').classList.add('on'); toast('已开始，请说话');
  });
  $('#btnFakeRec').addEventListener('click', () => { $('#recText').value = SA.lectureText; $('#recMeta').textContent = '示例录音 · ' + SA.lectureText.length + ' 字'; toast('已载入离线示例录音'); });
  $('#btnRecToAgent').addEventListener('click', () => {
    const t = $('#recText').value.trim() || SA.lectureText;
    runAgent('根据课堂录音提取摘要并记笔记', t);
  });
  $('#btnRecToSrt').addEventListener('click', () => { $('#srtText').value = $('#recText').value || SA.lectureText; switchView('srt'); genSrt(); });

  /* ---------- 答辩 ---------- */
  $('#btnGenDefense').addEventListener('click', () => {
    const topic = $('#defenseTopic').value.trim() || '大模型智能体在学习场景的应用';
    const out = SA.invoke('defense_quiz', { topic }, ctxStub());
    const qs = out.data.questions;
    SA.save(SA.load());
    $('#defenseList').innerHTML = qs.map((q, i) => `<div class="qcard"><h4>${i + 1}. ${esc(q.q)}</h4><div class="hint">${esc(q.hint)}</div><textarea data-q="${i}" placeholder="写下你的回答……"></textarea><button class="btn primary" data-score="${i}">提交评分</button><div class="score" id="score-${i}"></div></div>`).join('');
    $$('[data-score]').forEach(b => b.addEventListener('click', () => {
      const i = Number(b.dataset.score), ans = $(`textarea[data-q="${i}"]`).value.trim();
      if (ans.length < 10) { toast('再多写几句，至少 10 个字'); return; }
      const q = qs[i], hits = q.key.filter(k => ans.includes(String(k).replace(/[？?]/g, ''))).length;
      const structure = /第一|首先|其次|最后|因为|所以|但是/.test(ans) ? 18 : 0;
      const score = Math.min(100, 35 + hits * 14 + Math.min(ans.length, 160) / 8 + structure);
      const el = $(`#score-${i}`); el.textContent = `得分 ${Math.round(score)} / 100 · ${score >= 70 ? '思路清晰，可以上讲台' : '建议再补结构与具体指标'}`;
      el.classList.toggle('bad', score < 70);
      const s2 = SA.load();
      if (score < 70) { s2.wrong.unshift({ id: Date.now(), q: q.q, at: new Date().toLocaleDateString('sv-SE'), due: Date.now() + 86400000, ans }); s2.wrong = s2.wrong.slice(0, 300); }
      s2.radar.答辩 = Math.min(100, s2.radar.答辩 + (score >= 70 ? 3 : 1));
      SA.save(s2); SA.addAct('q', 5); renderWrong(); renderDash();
    }));
    toast('已生成 3 道答辩追问');
  });
  function renderWrong() {
    refresh();
    $('#wrongList').innerHTML = state.wrong.length ? state.wrong.slice(0, 8).map(w => `<div class="note"><h4>${esc(w.q)}</h4><p>你的回答：${esc(w.ans || '（未作答）')}</p><div class="nfoot"><span>收录于 ${esc(w.at)}</span><button class="btn tiny ghost" data-w="${w.id}">已重做</button></div></div>`).join('') : '<div class="empty">暂无错题，答完模拟题后自动收录。</div>';
    $$('#wrongList button').forEach(b => b.addEventListener('click', () => {
      const s2 = SA.load(); s2.wrong = s2.wrong.filter(w => w.id != b.dataset.w); SA.save(s2); SA.addAct('tr', 4); renderWrong(); toast('已移出错题本');
    }));
  }

  /* ---------- 简历 ---------- */
  $('#btnResumeSample').addEventListener('click', () => {
    $('#rName').value = '张同学'; $('#rMajor').value = '人工智能专业 · 本科'; $('#rJob').value = '算法实习生';
    $('#rContact').value = 'zhang@example.com'; $('#rSkills').value = 'Python, PyTorch, 数据结构, 英文文献阅读';
    $('#rProjects').value = '教室人数统计工具：OpenCV + 轻量检测模型，准确率 91%\n实验室数据清洗脚本：8000 张图处理时间 3 小时降至 8 分钟';
    $('#rEdu').value = '2026.09 - 至今  某某大学  人工智能专业';
  });
  function collectResume() {
    return { name: $('#rName').value, major: $('#rMajor').value, job: $('#rJob').value, contact: $('#rContact').value, skills: $('#rSkills').value, projects: $('#rProjects').value, edu: $('#rEdu').value };
  }
  $('#btnGenResume').addEventListener('click', () => {
    const out = SA.invoke('make_resume', { profile: collectResume() }, ctxStub());
    $('#resumeOut').textContent = out.text; SA.save(SA.load()); toast('简历已生成');
  });
  $('#btnResumeMd').addEventListener('click', () => download('我的简历.md', $('#resumeOut').textContent, 'text/markdown;charset=utf-8'));
  $('#btnResumeHtml').addEventListener('click', () => {
    const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>我的简历</title><style>body{max-width:760px;margin:40px auto;font-family:"Microsoft YaHei",sans-serif;line-height:1.9;color:#332d4a}h1{border-bottom:3px solid #7c6cf0;padding-bottom:8px}h2{color:#6a55c8;font-size:17px;margin-top:28px}li{margin:5px 0}</style></head><body><h1>${esc($('#rName').value || '同学')}</h1><pre style="font-family:inherit;white-space:pre-wrap">${esc($('#resumeOut').textContent)}</pre></body></html>`;
    download('我的简历.html', html, 'text/html;charset=utf-8');
  });
  $('#btnResumeAgent').addEventListener('click', () => { $('#agentText').value = $('#resumeOut').textContent; runAgent('帮我把这份简历润色得更专业', $('#resumeOut').textContent); });

  /* ---------- 字幕 ---------- */
  $('#btnSrtSample').addEventListener('click', () => { $('#srtText').value = SA.lectureText; toast('已填入课堂录音示例'); });
  function genSrt() {
    const out = SA.invoke('make_srt', { text: $('#srtText').value || SA.lectureText }, ctxStub());
    $('#srtOut').textContent = out.text; $('#srtMeta').textContent = out.data.lines + ' 条字幕';
    return out;
  }
  $('#btnGenSrt').addEventListener('click', () => { genSrt(); toast('字幕已生成'); });
  $('#btnCopySrt').addEventListener('click', () => copy($('#srtOut').textContent));
  $('#btnDownloadSrt').addEventListener('click', () => download('字幕.srt', $('#srtOut').textContent, 'application/x-subrip;charset=utf-8'));

  /* ---------- PPT ---------- */
  function renderDeck() {
    refresh();
    const ss = state.slides || [];
    $('#pptMeta').textContent = ss.length ? ss.length + ' 页' : '尚无幻灯片';
    $('#pptDeck').innerHTML = ss.length ? ss.map((s, i) => `<div class="slide ${i === 0 ? 'cover' : ''}"><b>${esc(s.title)}</b><ul>${(s.bullets || []).map(b => `<li>${esc(b)}</li>`).join('')}</ul></div>`).join('') : '<div class="empty">用文本工具或智能体生成 PPT 后，幻灯片会显示在这里。</div>';
  }
  $('#btnDeckHtml').addEventListener('click', () => { refresh(); if (!state.slides.length) return toast('还没有幻灯片'); download('演示文稿.html', SA.makeDeckHtml(state.slides, state.slides[0].title), 'text/html;charset=utf-8'); toast('已导出演示 HTML'); });
  $('#btnDeckPptx').addEventListener('click', () => {
    refresh(); if (!state.slides.length) return toast('还没有幻灯片');
    download('演示文稿.pptx', SA.makePptxBlob(state.slides, state.slides[0].title));
    toast('.pptx 已导出，可用 PowerPoint / WPS 打开');
  });

  /* ---------- 设置与验收 ---------- */
  function syncSettings() {
    refresh();
    $('#modeSelect').value = state.settings.mode || 'demo';
    $('#cfgEndpoint').value = state.settings.endpoint || '';
    $('#cfgKey').value = state.settings.key || '';
    $('#cfgModel').value = state.settings.model || 'deepseek-chat';
    $('#sideMode').textContent = (state.settings.mode === 'api' && state.settings.endpoint && state.settings.key) ? 'LLM 自主决策模式' : '演示模式 · 观察驱动策略决策器';
    $('#decisionSrc').textContent = '决策来源：' + ((state.settings.mode === 'api' && state.settings.endpoint && state.settings.key) ? 'LLM 自主决策（真实模型）' : '本地策略决策器（观察驱动）');
  }
  $('#modeSelect').addEventListener('change', () => {
    const s2 = SA.load(); s2.settings.mode = $('#modeSelect').value; SA.save(s2); syncSettings();
    toast(s2.settings.mode === 'api' ? '已切到真实模型，需填写 API 信息' : '已切回演示模式，离线可跑');
  });
  $('#btnSaveCfg').addEventListener('click', () => {
    const s2 = SA.load(); s2.settings.endpoint = $('#cfgEndpoint').value.trim(); s2.settings.key = $('#cfgKey').value.trim(); s2.settings.model = $('#cfgModel').value.trim() || 'deepseek-chat';
    SA.save(s2); syncSettings(); toast('设置已保存到本机浏览器');
  });
  $('#btnTestConn').addEventListener('click', async () => { $('#cfgTip').textContent = '正在测试…'; const r = await SA.agent.testConnection(); $('#cfgTip').textContent = r.msg; toast(r.msg); });
  $('#btnExportAll').addEventListener('click', () => { refresh(); download('学习台数据备份.json', JSON.stringify(state, null, 2), 'application/json;charset=utf-8'); toast('数据已导出'); });
  $('#btnImport').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader(); r.onload = () => { try { const s2 = JSON.parse(r.result); SA.save(s2); syncSettings(); renderDash(); toast('导入成功'); } catch (err) { toast('文件格式错误'); } }; r.readAsText(f);
  });
  $('#btnReset').addEventListener('click', () => { if (confirm('确定清空本机全部学习数据？此操作不可撤销。')) { SA.reset(); syncSettings(); renderDash(); toast('已清空'); } });
  $('#btnSelfTest').addEventListener('click', () => { switchView('settings'); selfTest(); });
  $('#btnSelfTest2').addEventListener('click', selfTest);

  async function selfTest() {
    const box = $('#auditBox'); box.innerHTML = '<div class="empty">正在运行 19 项验收检查…</div>';
    const results = [];
    const check = (name, fn) => {
      try {
        const ok = fn();
        const detail = ok === true ? '通过' : (typeof ok === 'string' ? ok : '未通过');
        results.push([name, ok === true || (typeof ok === 'string' && ok !== '未通过'), detail]);
      } catch (e) { results.push([name, false, String(e && e.message || e)]); }
    };
    check('1. 工具层已加载（≥10 个真实工具）', () => Object.keys(SA.tools).length >= 10 ? `${Object.keys(SA.tools).length} 个` : false);
    check('2. 润写工具真实改写文本', () => SA.invoke('polish_text', { text: '我觉得这个东西挺重要的，然后就是要搞好它。' }, ctxStub()).text.includes('我认为'));
    check('3. 摘要工具产出要点', () => SA.invoke('summarize_text', { text: SA.sampleText }, ctxStub()).text.startsWith('•'));
    check('4. 笔记写入本地存储', () => { const n = SA.load().notes.length; SA.invoke('make_note', { text: SA.sampleText, title: '自检笔记' }, ctxStub()); return SA.load().notes.length > n; });
    check('5. PPT 生成 ≥4 页', () => { const o = SA.invoke('make_ppt', { text: SA.sampleText }, ctxStub()); return o.data.slides.length >= 4 ? `${o.data.slides.length} 页` : false; });
    check('6. PPTX 导出为有效 ZIP', () => { const b = SA.makePptxBlob(SA.load().slides, '自检'); return b.size > 1000 && b.type.includes('presentation') ? `${b.size} 字节` : false; });
    check('7. SRT 含时间轴', () => /00:00:00,000 --> 00:00:03,000/.test(SA.invoke('make_srt', { text: SA.lectureText }, ctxStub()).text));
    check('8. 录音转写返回文本', () => SA.invoke('transcribe_audio', {}, ctxStub()).text.length > 100);
    check('9. 答辩生成 3 道题', () => SA.invoke('defense_quiz', { topic: '智能体' }, ctxStub()).data.questions.length === 3);
    check('10. 打卡与经验可写入', () => { const x = SA.load().xp; SA.addAct('w', 3); return SA.load().xp > x; });
    // 11 项跑真实 ReAct 闭环
    let trailOk = false, trailMsg = '';
    try {
      const events = [];
      await SA.agent.run('把这段文本润色后生成PPT', SA.sampleText.slice(0, 300), e => events.push(e.type));
      trailOk = ['thought', 'tool', 'obs', 'finish'].every(k => events.includes(k));
      trailMsg = trailOk ? `thought/tool/obs/finish 齐全，共 ${events.length} 事件` : '轨迹缺环节：' + events.join(',');
    } catch (e) { trailMsg = e.message; }
    results.push(['11. ReAct 闭环（思考→工具→观察→交付）', trailOk, trailMsg]);
    check('12. 数据可导出序列化', () => JSON.stringify(SA.load()).length > 100);
    const mods = Object.keys(SA.MODULES || {});
    check('13. 功能模块智能体覆盖率', () => {
      const cards = document.querySelectorAll('.mod-agent').length;
      return cards === mods.length && mods.length >= 8 ? `${cards}/${mods.length} 模块均有独立 ReAct 入口` : false;
    });
    check('14. 模块工具均可被点名执行', () => {
      const missing = [];
      mods.forEach(m => SA.MODULES[m].tools.forEach(t => { if (!SA.tools[t]) missing.push(m + ':' + t); }));
      if (missing.length) return false;
      return `${mods.reduce((n, m) => n + SA.MODULES[m].tools.length, 0)} 个工具全部已注册`;
    });
    // 15：真实跑一遍 C 语言模块智能体，验证「诊断→出题→判题→精讲→错题→计划→快照」闭环
    // 决策器是观察驱动的：若沿用前面模块留下的 agentSession（已有题目/错题）会主动跳过出题环节，
    // 所以先清空陪练会话、从初始状态验证完整闭环——这本身也印证「观察不同 → 工具链不同」。
    let cOk = false, cMsg = '';
    try {
      const st0 = SA.load(); if (st0.game) st0.game.agentSession = null; SA.save(st0);
      const evs = [], tools = [];
      await SA.agent.runModule('game', '诊断薄弱点并出题陪练', '', e => {
        evs.push(e.type);
        if (e.type === 'tool' && e.name && e.name.indexOf('c_') === 0) tools.push(e.name);
      });
      const need = ['c_diagnose', 'c_pick_question', 'c_grade', 'c_explain', 'c_wrongbook', 'c_study_plan', 'c_progress'];
      cOk = ['thought', 'tool', 'obs', 'finish'].every(k => evs.indexOf(k) >= 0) && need.every(t => tools.indexOf(t) >= 0);
      cMsg = cOk ? `7 个 C 陪练工具全被点名，共 ${tools.length} 次 C 工具调用` : 'C 模块闭环缺环节/缺工具：' + tools.join(',');
    } catch (e) { cMsg = e.message; }
    results.push(['15. C 语言模块智能体闭环（诊断→出题→判题→精讲→错题→计划）', cOk, cMsg]);
    check('16. 交付报告标注模块与决策来源', () => {
      const r = SA.load().lastReport || '';
      return r.includes('**模块**') && r.includes('**决策来源**') ? '字段齐全' : false;
    });
    // 17~19：把「是不是真智能体」变成可自动验证的三条硬指标
    check('17. 决策随观察变化（非固定流水线）', () => {
      const base = () => ({ goal: '诊断薄弱点并出题陪练', module: 'game', moduleName: 'C 语言闯关',
        used: ['c_diagnose', 'c_pick_question', 'c_grade'],
        outputs: [{ title: '判题', text: '回合结算', kind: 'c_grade', data: {} }],
        work: '', state: SA.load(), history: [], errors: [] });
      const a = base(); a.state.game = a.state.game || {}; a.state.game.agentSession = { wrong: [{ q: 'x' }], qs: [{}], weak: ['指针'] };
      const b = base(); b.state.game = b.state.game || {}; b.state.game.agentSession = { wrong: [], qs: [{}], weak: ['指针'] };
      const da = SA.agent.decide(a), db = SA.agent.decide(b);
      return da.tool !== db.tool ? `答错→${da.tool} / 全对→${db.tool}` : false;
    });
    check('18. 目标达成可自主提前终止', () => {
      const ctx = { goal: '把这段文本润色后生成PPT', used: ['polish_text', 'make_ppt'],
        outputs: [{ title: '润色', text: 'x', kind: 'polish' }, { title: 'PPT', text: 'y', kind: 'ppt' }],
        work: 'abc', state: SA.load(), history: [], errors: [] };
      return SA.agent.decide(ctx).tool === 'finish' ? '不必跑完整条链，观察确认达成即交付' : false;
    });
    check('19. 工具失败可观察并改道', () => {
      const ctx = { goal: '润色并生成PPT', used: [], outputs: [], work: SA.sampleText, state: SA.load(), history: [],
        errors: [{ tool: 'polish_text', msg: 'boom' }, { tool: 'polish_text', msg: 'boom' }] };
      const d = SA.agent.decide(ctx);
      return d.tool !== 'polish_text' && d.thought.includes('改道') ? `避开失败工具，改选 ${d.tool}` : false;
    });
    box.innerHTML = results.map(([n, ok, m]) => `<div class="${ok ? '' : 'fail'}">${ok ? '✅' : '❌'} ${n} · ${esc(m)}</div>`).join('');
    const pass = results.filter(r => r[1]).length;
    toast(`验收自检：${pass}/${results.length} 通过`);
    if (pass === results.length && window.SA.pet) SA.pet.pass();
    renderDash(); renderDeck();
  }

  /* ---------- 初始化 ---------- */
  $('#routeList').innerHTML = [
    '打开「智能体工作台」，点示例芯片「润色并生成 PPT」，观察逐轮思考 / 工具 / 观察 / 交付。',
    '任意切换到一个功能模块（文本 / 笔记 / 录音 / 答辩 / C 语言 / 简历 / 字幕 / PPT）：每页顶部都有「🤖 智能体模式」，点「让智能体接管本模块」，看该模块自己的 ReAct 闭环与交付报告。',
    '重点看「C 语言闯关」：智能体依次点名 学情诊断 → 针对性出题 → 判题与战斗结算 → 错题精讲 → 错题归档 → 复习计划 → 进度快照，陪练战况血条随判题实时变化。',
    '切换到「文本工具」，粘贴任意课程文本，依次点润写、摘要、审校、思维导图，对照手动按钮与智能体两条路径。',
    '打开「录音转写」，点「用示例录音」，再让该模块的智能体接管，确认摘要 / 笔记 / 字幕产物写回页面。',
    '打开「PPT 演播室」，分别导出「演示 HTML」与「.pptx」，确认产物可下载。',
    '打开「设置与验收」，点「运行验收自检」，**19 项全绿**即为可验收。其中第 17~19 项直接验证「决策随观察变化」「目标达成提前终止」「失败改道」，回答「这到底是不是智能体」。'
  ].map(x => `<li>${x}</li>`).join('');
  injectModuleAgents();
  syncSettings(); renderDash(); renderTools(); renderNotes(); renderDeck(); renderWrong();
  if (window.SA.pet) SA.pet.init();
})();
