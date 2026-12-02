/* 智能体调度层：ReAct 闭环（思考 → 点名工具 → 观察回喂 → 再决策 → 交付） */
(function () {
  const SA = window.SA = window.SA || {};

  const KW = {
    transcribe_audio: ['录音', '音频', '语音', '转写', '听写'],
    slim_text: ['瘦身', '精简', '压缩', '太长', '缩短'],
    polish_text: ['润色', '润写', '润饰', '书面', '改写', '优化文字'],
    summarize_text: ['摘要', '总结', '概括', '提炼', '要点', '提炼摘要'],
    make_note: ['笔记', '记笔记', '整理成', '记录'],
    mindmap_text: ['思维导图', '脑图', '大纲'],
    proofread_text: ['审校', '校对', '纠错', '错别字', '检查文本'],
    make_ppt: ['ppt', 'PPT', '幻灯片', '演示文稿', '课件', '汇报'],
    make_srt: ['字幕', 'srt', 'SRT', '剪映', '剪辑'],
    defense_quiz: ['答辩', '模拟问答', '面试官', '提问', '追问'],
    make_resume: ['简历', '求职', '履历'],
    generate_doc: ['请假', '申请书', '通知', '起草', '写个', '文书']
  };
  const ORDER = ['transcribe_audio', 'slim_text', 'polish_text', 'proofread_text', 'summarize_text', 'make_note', 'mindmap_text', 'defense_quiz', 'make_resume', 'generate_doc', 'make_ppt', 'make_srt'];
  const LABEL = {
    transcribe_audio: '先把素材拿到手', slim_text: '原文偏长，先降低冗余', polish_text: '让表达更书面、更适合展示',
    proofread_text: '交付前先做一次校对', summarize_text: '从长文里提炼要点', make_note: '把结果沉淀成可复习的笔记',
    mindmap_text: '把结构画成大纲便于记忆', defense_quiz: '按答辩场景出题演练', make_resume: '按结构化信息生成简历',
    generate_doc: '按模板起草文书', make_ppt: '把内容组织成 slides', make_srt: '把转写文本打成时间轴', finish: '工具链完成，汇总交付'
  };

  function planFor(goal, hasText) {
    const g = String(goal || '');
    const hit = ORDER.filter(k => KW[k].some(w => g.toLowerCase().includes(String(w).toLowerCase())));
    if (hit.length) return hit;
    if (/写|生成|做/.test(g) && /请假|申请|通知/.test(g)) return ['generate_doc'];
    if (hasText) return ['polish_text', 'summarize_text', 'make_note'];
    return ['transcribe_audio', 'summarize_text', 'make_note'];
  }

  function mockDecision(ctx) {
    const plan = planFor(ctx.goal, ctx.work.length > 60);
    const next = plan.find(k => !ctx.used.includes(k));
    if (!next || ctx.used.length >= 6 || ctx.outputs.length >= 6) {
      return { thought: '目标涉及的工具都已执行，观察结果已经足够，结束循环并汇总交付物。', tool: 'finish', args: {} };
    }
    const last = ctx.outputs[ctx.outputs.length - 1];
    const obs = last ? `上一步「${last.title}」返回 ${last.text.length} 字，可作为下一步输入。` : `当前工作文本 ${ctx.work.length} 字。`;
    let thought = `${obs}围绕目标「${ctx.goal.slice(0, 28)}」，${LABEL[next] || '继续处理'}，因此本轮点名 ${SA.tools[next].label}。`;
    const args = { text: '@current' };
    if (next === 'transcribe_audio') args.source = '示例录音';
    if (next === 'make_ppt') args.title = ctx.goal.slice(0, 24);
    if (next === 'defense_quiz' || next === 'make_resume' || next === 'generate_doc') args.goal = ctx.goal;
    return { thought, tool: next, args };
  }

  function parseDecision(raw) {
    let s = String(raw || '').trim();
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    const m = s.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('模型未返回 JSON');
    const o = JSON.parse(m[0]);
    if (!o.tool || typeof o.thought !== 'string') throw new Error('模型字段不完整');
    return o;
  }

  async function modelDecision(ctx) {
    const cfg = ctx.state.settings;
    const names = SA.TOOL_META.map(t => `${t.name}(${t.desc})`).join('\n');
    const sys = `你是学习工作台的工具决策器。每一轮只输出一个 JSON 对象，格式：{"thought":"简短说明为什么选这个工具","tool":"工具名或 finish","args":{"text":"@current"}}。\n可用工具：\n${names}\n规则：每次只选一个工具；需要长文本时 args.text 必须写 "@current"，禁止复制原文；根据目标按需组合工具，最后调用 finish。不要输出 JSON 以外内容。`;
    const hist = ctx.history.slice(-6).map(h => `${h.role}: ${h.content.slice(0, 160)}`).join('\n');
    const body = {
      model: cfg.model || 'deepseek-chat', temperature: 0.2,
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: `目标：${ctx.goal}\n当前文本长度：${ctx.work.length}\n已调用：${ctx.used.join(',') || '无'}\n历史观察：\n${hist || '无'}\n请给出下一轮决策 JSON。` }
      ]
    };
    let lastErr;
    for (let i = 0; i < 2; i++) {
      try {
        const res = await fetch(cfg.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (cfg.key || '') },
          body: JSON.stringify(body)
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const j = await res.json();
        const content = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
        return parseDecision(content);
      } catch (e) { lastErr = e; }
    }
    const d = mockDecision(ctx);
    d.thought = '模型调用失败（' + (lastErr && lastErr.message) + '），已降级为本地模拟决策：' + d.thought;
    ctx.degraded = true;
    return d;
  }

  function resolveArgs(args, ctx) {
    const a = Object.assign({}, args || {});
    if (a.text === '@current') a.text = ctx.work;
    if (a.topic && a.topic === '@goal') a.topic = ctx.goal;
    return a;
  }

  SA.agent = {
    running: false,
    async run(goal, text, emit) {
      if (this.running) throw new Error('智能体正在运行');
      this.running = true;
      const state = SA.load();
      const ctx = {
        goal: String(goal || '完成学习任务').trim(),
        work: String(text || '').trim() || (/(录音|转写|字幕)/.test(goal) ? '' : SA.sampleText),
        state, used: [], outputs: [], history: [],
        decisionSource: state.settings.mode === 'api' && state.settings.endpoint && state.settings.key ? '真实模型' : '本地模拟'
      };
      try {
        emit({ type: 'start', decisionSource: ctx.decisionSource, goal: ctx.goal });
        for (let step = 1; step <= 8; step++) {
          const d = ctx.decisionSource === '真实模型' ? await modelDecision(ctx) : mockDecision(ctx);
          emit({ type: 'thought', step, text: d.thought, source: ctx.decisionSource, degraded: !!ctx.degraded });
          if (d.tool === 'finish' || !SA.tools[d.tool]) {
            const fin = SA.invoke('finish', {}, ctx);
            ctx.outputs.push({ tool: 'finish', title: '交付报告', text: fin.text });
            emit({ type: 'tool', step, name: 'finish', label: '交付', args: {} });
            emit({ type: 'obs', step, text: '报告已生成，共汇总 ' + ctx.outputs.length + ' 项产物。' });
            emit({ type: 'finish', report: fin.text, outputs: ctx.outputs, decisionSource: ctx.decisionSource });
            break;
          }
          const args = resolveArgs(d.args, ctx);
          emit({ type: 'tool', step, name: d.tool, label: SA.tools[d.tool].label, args });
          const out = SA.invoke(d.tool, args, ctx);
          ctx.used.push(d.tool);
          ctx.outputs.push({ tool: d.tool, title: out.title, text: out.text, kind: out.kind });
          ctx.work = out.text || ctx.work;
          ctx.state = SA.load();
          emit({ type: 'obs', step, text: out.text });
          ctx.history.push({ role: 'assistant', content: JSON.stringify(d) }, { role: 'tool', content: `${out.title}：${out.text.slice(0, 220)}` });
          if (step === 8) {
            const fin = SA.invoke('finish', {}, ctx);
            emit({ type: 'thought', step: 9, text: '达到最大轮次上限，停止调用并交付已有结果。', source: ctx.decisionSource });
            emit({ type: 'finish', report: fin.text, outputs: ctx.outputs, decisionSource: ctx.decisionSource });
          }
        }
      } finally {
        this.running = false;
      }
    },
    async testConnection() {
      const cfg = SA.load().settings;
      if (!cfg.endpoint || !cfg.key) return { ok: false, msg: '请先填写 API 地址与 Key' };
      try {
        const res = await fetch(cfg.endpoint, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
          body: JSON.stringify({ model: cfg.model || 'deepseek-chat', messages: [{ role: 'user', content: '回复 OK' }], max_tokens: 8 })
        });
        return res.ok ? { ok: true, msg: '连接成功（HTTP 200）' } : { ok: false, msg: 'HTTP ' + res.status };
      } catch (e) { return { ok: false, msg: String(e && e.message || e) }; }
    }
  };
})();
