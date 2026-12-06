/* 鲸云学习台 · 工具层：全部真实执行，演示模式只替换“决策来源” */
(function () {
  const SA = window.SA = window.SA || {};
  const KEY = 'studyAgent_v1';

  const today = () => new Date().toLocaleDateString('sv-SE');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function defaultState() {
    return {
      savedAt: Date.now(),
      settings: { mode: 'demo', endpoint: '', key: '', model: 'deepseek-chat' },
      act: { w: 0, q: 0, m: 0, mk: 0, ck: [] },
      streak: { count: 1, best: 1, total: 1, last: today() },
      xp: 0, coin: 5,
      notes: [], slides: [], wrong: [], srs: {},
      todayPlan: { date: today(), done: {} },
      radar: { 写作: 58, 表达: 52, 逻辑: 60, 词汇: 55, 编程: 42, 答辩: 48 },
      resume: {}, agentRuns: [], lastReport: ''
    };
  }

  SA.load = function () {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaultState();
      const s = JSON.parse(raw), d = defaultState();
      const out = Object.assign(d, s);
      out.settings = Object.assign(d.settings, s.settings || {});
      out.act = Object.assign(d.act, s.act || {});
      out.streak = Object.assign(d.streak, s.streak || {});
      out.radar = Object.assign(d.radar, s.radar || {});
      return out;
    } catch (e) { return defaultState(); }
  };
  SA.save = function (s) {
    try { s.savedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { }
  };
  SA.reset = function () { try { localStorage.removeItem(KEY); } catch (e) { } };
  SA.today = today;
  SA.esc = esc;

  /* ---------- 文本分析基础 ---------- */
  const STOP = new Set(('我们 你们 他们 这个 那个 可以 但是 因为 所以 如果 然后 就是 一个 没有 自己 已经 还是 这样 那样 通过 进行 以及 对于 关于 目前 主要 一些 很多 非常 可能 需要 应该 认为 觉得 这些 那些 其中 同时 方面 问题 时候 东西 影响 情况 工作 学习 研究 方法 结果 分析').split(/\s+/));
  const SENT = /[^。！？!?；;\n]+[。！？!?；;]?/g;

  function sentences(text) {
    return String(text || '').match(SENT) || [];
  }
  function tokens(text) {
    const s = String(text || '').toLowerCase();
    const out = [];
    const en = s.match(/[a-z][a-z0-9_-]{1,}/g) || [];
    en.forEach(w => { if (!STOP.has(w)) out.push(w); });
    const zh = s.match(/[\u4e00-\u9fa5]{2,}/g) || [];
    zh.forEach(seg => {
      for (let i = 0; i < seg.length - 1; i++) {
        const bg = seg.slice(i, i + 2);
        if (!STOP.has(bg)) out.push(bg);
      }
    });
    return out;
  }
  function freq(text) {
    const f = {};
    tokens(text).forEach(t => f[t] = (f[t] || 0) + 1);
    return Object.entries(f).sort((a, b) => b[1] - a[1]);
  }
  function keywords(text, n) {
    const out = [], used = [];
    for (const [w, c] of freq(text)) {
      if (c < 2 && out.length) continue;
      if (used.some(u => u.includes(w) || w.includes(u))) continue;
      out.push(w); used.push(w);
      if (out.length >= (n || 8)) break;
    }
    return out;
  }
  SA.sentences = sentences;
  SA.keywords = keywords;

  const SAMPLE = '在人工智能技术快速普及的背景下，大模型智能体正在成为大学生学习的重要助手。与传统搜索工具不同，智能体能够理解自然语言目标，并把复杂任务拆成可执行的步骤，再调用相应工具完成。以课程论文写作为例，学生可以先让智能体润色文本，再自动提取摘要、整理笔记，并生成答辩用的演示文稿，整个过程从原来的两三个小时缩短到十几分钟。另一方面，智能体并不是替代思考，而是把重复劳动接过去，让学生把精力放在观点判断和结构设计上。我们在实际使用中发现，先给出明确目标、再让模型逐步决策，比一次性生成长文更可靠，因为每一步的中间结果都可以检查和修正。对于大学生而言，掌握与智能体协作的能力，本身也是一项值得训练的数字素养。';

  const LECTURE = '同学们好，今天我们讲大模型智能体的基本结构。智能体由三个部分组成，分别是感知、决策和行动。感知负责接收用户输入和外部工具返回的信息。决策部分通常由大语言模型承担，它根据当前目标与历史观察，决定下一步调用哪个工具。行动就是执行工具并把结果回写，形成闭环。大家注意，闭环和一次性生成有本质区别：闭环允许纠错，也允许中间结果被复用。举一个学习场景的例子，当我们说帮我把这段录音整理成笔记并做成PPT时，智能体先转写音频，再提取摘要，再生成笔记，最后把笔记变成幻灯片。每一步的输出都是下一步的输入，这就是工具调用链。最后留一个思考题，你觉得在答辩场景里，智能体该怎么判断回答质量？可以从关键词覆盖、逻辑结构和表达长度三个角度去想。';

  /* ---------- 具体工具 ---------- */
  const T = {};
  T.slim_text = {
    label: '文本瘦身', desc: '去掉冗余与口头语，保留信息密度高的句子',
    run(a) {
      const src = a.text || '';
      const kw = keywords(src, 8);
      let out = sentences(src).filter(s => kw.some(k => s.includes(k)) || s.length > 26).slice(0, 6).join('');
      out = out.replace(/（[^）]{0,40}）/g, '').replace(/ basically | basically/g, ' ');
      return { title: '文本瘦身', kind: 'text', text: out || src.slice(0, 300), data: { from: src.length, to: out.length } };
    }
  };
  T.polish_text = {
    label: '润写文本', desc: '替换口语表达、补足衔接，输出更正式的书面语',
    run(a) {
      let out = String(a.text || '');
      const reps = [
        [/我觉得/g, '我认为'], [/感觉/g, '可以认为'], [/然后/g, '随后'], [/就是/g, '即'],
        [/挺(好|不错|重要)/g, '较为$1'], [/搞(g定|清楚|懂)/g, '完成$1'], [/东西/g, '内容'],
        [/超(级)?(好|快|多)/g, '非常$2'], [/很多/g, '大量'], [/ basically /g, ' '],
        [/因为所以/g, '因此'], [/比如说/g, '例如'], [/弄/g, '处理'], [/这个/g, '该'],
        [/，,/g, '，'], [/。。/g, '。'], [/\s{2,}/g, ' ']
      ];
      reps.forEach(([re, to]) => out = out.replace(re, to));
      if (out && !/[。！？!?]$/.test(out.trim())) out = out.trim() + '。';
      const n = (a.text || '').length - out.length;
      return { title: '润写结果', kind: 'text', text: out, data: { delta: n } };
    }
  };
  T.summarize_text = {
    label: '提取摘要', desc: '按关键词权重抽取核心句，生成要点式摘要',
    run(a) {
      const ss = sentences(a.text || ''), kw = keywords(a.text || '', 10);
      const scored = ss.map((s, i) => ({
        i, s, score: kw.reduce((v, k) => v + (s.includes(k) ? 1 : 0), 0) / Math.sqrt(Math.max(s.length, 8))
      }));
      const top = scored.sort((x, y) => y.score - x.score).slice(0, 4).sort((x, y) => x.i - y.i);
      const text = top.map(x => '• ' + x.s.trim()).join('\n');
      return { title: '内容摘要', kind: 'text', text, data: { sentences: top.length, keywords: kw.slice(0, 6) } };
    }
  };
  T.proofread_text = {
    label: '审校纠错', desc: '检查长句、重复标点、缺失句末标点并给出建议',
    run(a) {
      const src = String(a.text || ''), issues = [];
      sentences(src).forEach((s, i) => { if (s.length > 62) issues.push(`第 ${i + 1} 句偏长（${s.length} 字），建议拆成两句。`); });
      if (/[，。！？]{2,}/.test(src)) issues.push('存在连续标点，建议合并。');
      if (src.trim() && !/[。！？!?]$/.test(src.trim())) issues.push('末尾缺少句号。');
      if (/\s{2,}/.test(src)) issues.push('存在多余空格。');
      const fixed = src.replace(/[，。]{2,}/g, '。').replace(/\s{2,}/g, ' ').trim().replace(/(?<![\。！？!?])$/, '。');
      const text = `审校建议 ${issues.length} 条：\n` + (issues.length ? issues.map((x, i) => `${i + 1}. ${x}`).join('\n') : '未发现明显问题。') + `\n\n修正稿：\n${fixed}`;
      return { title: '审校报告', kind: 'text', text, data: { issues: issues.length } };
    }
  };
  T.mindmap_text = {
    label: '思维导图', desc: '从文本抽取关键词，生成树状大纲与 Mermaid 代码',
    run(a) {
      const kw = keywords(a.text || '', 6), ss = sentences(a.text || '');
      const root = (ss[0] || '主题').trim().slice(0, 22);
      const tree = `${root}\n` + kw.map((k, i) => `${i === kw.length - 1 ? '└─' : '├─'} ${k}（${(a.text.match(new RegExp(k, 'g')) || []).length} 次）`).join('\n');
      const mermaid = 'mindmap\n  root((' + root + '))\n' + kw.map(k => '    ' + k).join('\n');
      return { title: '思维导图', kind: 'mindmap', text: tree + '\n\n```mermaid\n' + mermaid + '\n```', data: { keywords: kw } };
    }
  };
  T.make_note = {
    label: '记笔记', desc: '整理为标题 / 要点 / 金句 / 待办，并存入笔记本',
    run(a, ctx) {
      const src = a.text || '';
      const ss = sentences(src), kw = keywords(src, 6);
      const title = (a.title || (ss[0] || '未命名笔记').trim().slice(0, 24));
      const points = ss.slice(1, 5).map(s => '- ' + s.trim()).join('\n');
      const quote = ss.find(s => s.length > 26 && s.length < 80) || ss[0] || '';
      const text = `# ${title}\n\n## 核心观点\n${ss[0] || ''}\n\n## 关键要点\n${points}\n\n## 关键词\n${kw.join(' · ')}\n\n## 金句摘录\n> ${quote.trim()}\n\n## 待办\n- [ ] 用自己的话复述这段内容\n- [ ] 找出 1 个可以提问的点`;
      const s = ctx.state;
      s.notes.unshift({ id: Date.now(), title, body: text, at: new Date().toLocaleString('zh-CN') });
      s.notes = s.notes.slice(0, 100);
      return { title: '笔记已保存', kind: 'note', text, data: { title } };
    }
  };
  T.make_ppt = {
    label: '生成 PPT', desc: '把文本拆成封面 + 要点页，进入 PPT 演播室并可导出 pptx',
    run(a, ctx) {
      const src = a.text || '', ss = sentences(src), kw = keywords(src, 6);
      const title = (a.title || (ss[0] || '学习汇报').trim().replace(/[。！？]$/, '').slice(0, 26));
      const slides = [{ title, bullets: [kw.join(' · ') || '智能体学习工作台', '汇报人：大学生学习者'] }];
      const body = ss.slice(1).map(s => s.trim().replace(/[。！？]$/, ''));
      for (let i = 0; i < body.length && slides.length < 8; i += 2) {
        slides.push({ title: `要点 ${slides.length}`, bullets: body.slice(i, i + 2) });
      }
      if (slides.length === 1) slides.push({ title: '要点', bullets: [src.slice(0, 60)] });
      slides.push({ title: '谢谢观看', bullets: ['Q & A', '工具由智能体逐轮调用生成'] });
      ctx.state.slides = slides;
      const text = `已生成 ${slides.length} 页幻灯片：\n` + slides.map((s, i) => `${i + 1}. ${s.title}\n   - ${s.bullets.join('\n   - ')}`).join('\n');
      return { title: 'PPT 大纲', kind: 'ppt', text, data: { slides } };
    }
  };
  T.transcribe_audio = {
    label: '录音转写', desc: '演示模式返回内置课堂录音文本；真实模式使用浏览器语音识别',
    run(a) {
      const text = a.text || LECTURE;
      return { title: '转写结果', kind: 'audio', text, data: { chars: text.length, source: a.source || '示例录音' } };
    }
  };
  T.make_srt = {
    label: '生成字幕', desc: '按语义切分并打时间轴，导出剪映 / PR 可用 SRT',
    run(a) {
      const src = String(a.text || '');
      const chunks = [];
      let buf = '';
      sentences(src).forEach(s => {
        s = s.trim();
        if (!s) return;
        if ((buf + s).length > 24 && buf) { chunks.push(buf); buf = s; }
        else buf += s;
      });
      if (buf) chunks.push(buf);
      let out = '';
      chunks.forEach((c, i) => {
        const st = i * 4, en = st + 3;
        const fmt = t => `00:${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')},000`;
        out += `${i + 1}\n${fmt(st)} --> ${fmt(en)}\n${c}\n\n`;
      });
      return { title: 'SRT 字幕', kind: 'srt', text: out.trim(), data: { lines: chunks.length } };
    }
  };
  T.defense_quiz = {
    label: '答辩模拟', desc: '围绕主题生成 3 道追问，支持作答评分与错题收录',
    run(a, ctx) {
      const topic = (a.topic || keywords(a.text || '', 4).join('与') || '大模型智能体').slice(0, 30);
      const qs = [
        { q: `请简述「${topic}」的核心价值，以及它解决的传统痛点。`, hint: '建议结构：背景 → 痛点 → 方案 → 价值', key: [topic.slice(0, 4), '价值', '效率'] },
        { q: `你的方案里最关键的一步是什么？为什么不是其他做法？`, hint: '用对比说明取舍，给出具体指标', key: ['关键', '因为', '对比', '指标'] },
        { q: `如果现场演示失败或数据不理想，你会怎么解释和改进？`, hint: '承认限制 + 给出兜底方案 + 下一步', key: ['失败', '限制', '改进', '兜底'] }
      ];
      ctx.state.defenseQuestions = qs;
      return { title: '答辩问题', kind: 'defense', text: qs.map((x, i) => `${i + 1}. ${x.q}\n   提示：${x.hint}`).join('\n'), data: { questions: qs, topic } };
    }
  };
  T.make_resume = {
    label: '简历模板', desc: '结构化信息生成一页式中文简历，可导出 md / html',
    run(a, ctx) {
      const p = Object.assign({}, ctx.state.resume || {}, a.profile || {});
      const skills = String(p.skills || '').split(/[,，、]/).map(x => x.trim()).filter(Boolean);
      const projects = String(p.projects || '').split('\n').map(x => x.trim()).filter(Boolean);
      const text = `# ${p.name || '同学'}\n\n**${p.job || '目标岗位'}** · ${p.major || '专业'} · ${p.contact || '联系方式'}\n\n## 教育经历\n${p.edu || '本科在读 · 相关专业'}\n\n## 核心技能\n${skills.length ? skills.map(s => '- ' + s).join('\n') : '- 待填写'}\n\n## 项目经历\n${projects.length ? projects.map(s => '- ' + s).join('\n') : '- 待填写'}\n\n## 自我评价\n做事有闭环意识，习惯把目标拆成可验收的步骤；愿意用工具提升效率，也能说清楚每一步为什么这么做。`;
      ctx.state.resume = p;
      return { title: '简历草稿', kind: 'resume', text, data: { profile: p } };
    }
  };
  T.generate_doc = {
    label: '文书起草', desc: '按意图生成请假条 / 申请 / 通知等常用模板',
    run(a) {
      const g = a.goal || '';
      let text;
      if (/请假/.test(g)) text = `请假条\n\n尊敬的老师：\n  因个人事务需要处理，我申请于 ____ 请假 ____ 天，期间课程会自行补齐笔记并向同学请教。恳请批准。\n\n申请人：____\n日期：____`;
      else if (/申请/.test(g)) text = `申请书\n\n尊敬的老师：\n  我申请参与 ____ 项目。理由如下：一是已有相关基础，二是可以保证每周固定投入时间，三是希望能把课堂知识用于真实任务。\n\n申请人：____\n日期：____`;
      else text = `通知\n\n各位同学：\n  现定于 ____ 在 ____ 开展 ____ 活动，请大家提前安排时间并准时参加。\n\n联系人：____\n日期：____`;
      return { title: '文书草稿', kind: 'doc', text, data: {} };
    }
  };
  T.finish = {
    label: '交付', desc: '汇总本轮工具产物为可下载的验收报告',
    run(a, ctx) {
      const outs = ctx.outputs || [];
      const text = `# 智能体交付报告\n\n**模块**：${ctx.moduleName || '智能体工作台'}\n**目标**：${ctx.goal}\n**决策来源**：${ctx.decisionSource}\n**工具调用**：${outs.length} 次\n**生成时间**：${new Date().toLocaleString('zh-CN')}\n\n` +
        outs.map((o, i) => `## ${i + 1}. ${o.title}\n\n\`\`\`\n${o.text.slice(0, 1600)}\n\`\`\`\n`).join('\n') +
        `\n---\n验收口径：每一步工具由${ctx.decisionSource === '真实模型' ? '模型' : '本地模拟决策'}点名，执行结果作为观察回喂后继续决策。`;
      ctx.state.lastReport = text;
      return { title: '交付报告', kind: 'finish', text, data: { tools: outs.length } };
    }
  };

  SA.tools = T;
  SA.TOOL_META = Object.keys(T).map(k => ({ name: k, label: T[k].label, desc: T[k].desc }));
  SA.sampleText = SAMPLE;
  SA.lectureText = LECTURE;

  SA.invoke = function (name, args, ctx) {
    const t = T[name];
    if (!t) throw new Error('未知工具：' + name);
    const c = ctx || { state: SA.load(), outputs: [] };
    const r = t.run(args || {}, c) || {};
    // 先把工具对 state 的写入落盘（笔记 / 幻灯片等），再记学习账本，避免后写覆盖
    SA.save(c.state);
    SA.addAct(name === 'make_ppt' ? 'm' : name === 'make_note' ? 'mk' : 'w', name === 'make_ppt' ? 10 : 4);
    return r;
  };

  /* ---------- 学习足迹（复刻学习工作台） ---------- */
  SA.addAct = function (type, xp) {
    const s = SA.load();
    if (!s.act[type]) s.act[type] = 0;
    s.act[type] += 1;
    s.xp += xp || 4;
    if (!s.act.ck.includes(today())) s.act.ck.push(today());
    const d = today();
    if (s.streak.last !== d) {
      const yest = new Date(Date.now() - 86400000).toLocaleDateString('sv-SE');
      s.streak.count = s.streak.last === yest ? s.streak.count + 1 : 1;
      s.streak.best = Math.max(s.streak.best, s.streak.count);
      s.streak.total += 1; s.streak.last = d;
    }
    if (type === 'q' || type === 'tr') { s.coin += 2; s.radar.答辩 = Math.min(100, s.radar.答辩 + 2); }
    if (type === 'w' || type === 'mk') { s.radar.写作 = Math.min(100, s.radar.写作 + 1); }
    SA.save(s);
    return s;
  };

  SA.WORDS = [
    ['abandon', 'v. 放弃，抛弃'], ['benefit', 'n. 益处 v. 受益'], ['campaign', 'n. 运动，活动'], ['decline', 'v./n. 下降，婉拒'],
    ['efficient', 'adj. 高效的'], ['fundamental', 'adj. 基本的'], ['generate', 'v. 产生，生成'], ['guarantee', 'v./n. 保证'],
    ['identify', 'v. 识别，确认'], ['implement', 'v. 实施，执行'], ['maintain', 'v. 维持，保养'], ['obvious', 'adj. 明显的'],
    ['participate', 'v. 参与'], ['potential', 'n./adj. 潜力，潜在的'], ['recognize', 'v. 认出，承认'], ['reduce', 'v. 减少'],
    ['significant', 'adj. 显著的'], ['substitute', 'n./v. 替代'], ['sufficient', 'adj. 充足的'], ['tendency', 'n. 趋势'],
    ['transform', 'v. 转变'], ['undertake', 'v. 承担'], ['vary', 'v. 变化'], ['witness', 'v./n. 见证，目击']
  ];
})();
