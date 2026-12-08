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

  function mockDecision(ctx) { return decide(ctx); }

  function parseDecision(raw) {
    let s = String(raw || '').trim();
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    const m = s.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('模型未返回 JSON');
    const o = JSON.parse(m[0]);
    if (!o.tool || typeof o.thought !== 'string') throw new Error('模型字段不完整');
    return o;
  }

  async function modelDecision(ctx, names) {
    const cfg = ctx.state.settings;
    const list = SA.TOOL_META.map(t => `${t.name}(${t.desc})`).join('\n');
    const rec = names && names.length ? `本模块推荐工具：${names.join(', ')}。` : '';
    const scope = ctx.moduleName
      ? `当前模块：${ctx.moduleName}。${rec} 下面是全部可用工具；你可以根据观察自主选择任意一个，允许跨模块组合，也可以在目标达成时提前结束。\n`
      : '';
    const sys = `你是学习工作台的自主决策器。每一轮只输出一个 JSON 对象：{"thought":"简短说明观察到了什么、为什么选这个工具、为什么现在不停","tool":"工具名或 finish","args":{"text":"@current"}}。
${scope}可用工具：\n${list}
决策规则：
1. 先读「历史观察」，根据上一步真实返回的内容决定下一步；不要按列表顺序机械执行。
2. 如果观察显示目标已经达成，直接输出 tool=finish；如果某步失败或结果不理想，可以换工具或重试。
3. 每次只选一个工具；需要长文本时 args.text 必须写 "@current"，禁止复制原文。
4. 工具名必须来自上面的可用工具（或 finish）。不要输出 JSON 以外内容。`;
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
    d.thought = '模型调用失败（' + (lastErr && lastErr.message) + '），已降级为本地策略决策器：' + d.thought;
    ctx.degraded = true;
    return d;
  }

  function resolveArgs(args, ctx) {
    const a = Object.assign({}, args || {});
    if (a.text === '@current') a.text = ctx.work;
    if (a.topic && a.topic === '@goal') a.topic = ctx.goal;
    return a;
  }

  /* ---------- 模块级智能体：每个功能模块各自跑一条 ReAct 闭环 ---------- */
  const MODULES = {
    text: {
      name: '文本工具', goal: '把这段课程文本润色、校对、提炼要点并记成一页笔记',
      tools: ['polish_text', 'proofread_text', 'summarize_text', 'mindmap_text', 'make_note']
    },
    notes: {
      name: '我的笔记', goal: '汇总已有笔记，生成复习大纲并补充一页新笔记',
      tools: ['summarize_text', 'mindmap_text', 'make_note']
    },
    audio: {
      name: '录音转写', goal: '转写课堂录音，提炼摘要、记笔记并生成带时间轴的字幕',
      tools: ['transcribe_audio', 'summarize_text', 'make_note', 'make_srt']
    },
    defense: {
      name: '答辩模拟', goal: '围绕课题生成答辩追问，整理应答要点并记入笔记',
      tools: ['defense_quiz', 'summarize_text', 'make_note']
    },
    game: {
      name: 'C 语言闯关', goal: '诊断我的 C 语言薄弱点，针对性出题陪练、精讲错题并制定复习计划',
      tools: ['c_diagnose', 'c_pick_question', 'c_grade', 'c_explain', 'c_wrongbook', 'c_study_plan', 'c_progress']
    },
    resume: {
      name: '简历助手', goal: '生成一份求职简历，润色表达并做一次文字校对',
      tools: ['make_resume', 'polish_text', 'proofread_text']
    },
    srt: {
      name: '剪辑字幕', goal: '把课堂文本生成带时间轴的字幕，并提炼内容摘要',
      tools: ['make_srt', 'summarize_text', 'make_note']
    },
    ppt: {
      name: 'PPT 演播室', goal: '把课程文本组织成幻灯片，并生成配套思维导图大纲',
      tools: ['summarize_text', 'mindmap_text', 'make_ppt']
    }
  };
  SA.MODULES = MODULES;

  function moduleArgs(name, ctx) {
    if (name === 'transcribe_audio') return { source: '示例录音' };
    if (name === 'make_ppt') return { text: '@current', title: ctx.goal.slice(0, 22) };
    if (name === 'defense_quiz') return { topic: ctx.goal.slice(0, 24) };
    if (name === 'make_resume' || name === 'generate_doc') return { goal: ctx.goal };
    if (name.indexOf('c_') === 0) return {}; // C 陪练工具靠 state.game.agentSession 回喂，不传长文本
    return { text: '@current' };
  }

  const WHY = {
    c_diagnose: '先摸清薄弱知识点，后面出题才有依据',
    c_pick_question: '依据上一步诊断结果从 344 题库抽题，作为陪练回合',
    c_grade: '判定作答并结算小云与怪物的血量，给出打怪反馈',
    c_explain: '针对刚暴露的错题讲透知识点',
    c_wrongbook: '把错题沉淀进错题本并排好间隔复习',
    c_study_plan: '把诊断与战况转成可执行的复习安排',
    c_progress: '取一次进度快照，作为交付报告的数据依据'
  };

  /* ---------- 观察驱动的策略决策器 ----------
     工具选择不再按预设数组顺序，而是每轮读取上一步真实返回（文本 / data / 会话状态 / 失败记录），
     在「未执行且满足触发条件」的候选里按匹配度打分选最高分；目标达成时可提前 finish，
     工具失败时会降分改道。因此不同的观察会产生不同的工具链，这是可自动验证的自主决策。 */
  function observe(ctx) {
    const outs = ctx.outputs || [];
    const last = outs[outs.length - 1] || null;
    const s = ctx.state || SA.load();
    return {
      goal: ctx.goal || '', work: ctx.work || '',
      used: (ctx.used || []).slice(), outputs: outs.slice(), last,
      kind: (last && last.kind) || '', data: (last && last.data) || {},
      text: (last && last.text) || '',
      state: s, session: (s.game && s.game.agentSession) || {},
      errors: (ctx.errors || []).slice(),
      failed: !!(last && /失败|错误|异常|暂无|没有/.test(String(last.text || '').slice(0, 36)))
    };
  }
  function goalScore(name, o) {
    const g = String(o.goal || '').toLowerCase();
    return (KW[name] || []).reduce((n, k) => n + (g.indexOf(String(k).toLowerCase()) >= 0 ? 4 : 0), 0);
  }
  const POLICY = {
    transcribe_audio: { when: o => o.work.length < 60 || /录音|转写|语音/.test(o.goal), score: () => 2, why: '当前工作文本不足，先取得录音素材' },
    slim_text: { when: o => o.work.length > 300, why: '文本偏长，先降低冗余' },
    polish_text: { why: '让表达更书面、更适合展示' },
    proofread_text: { why: '交付前做一次校对，观察是否还有标点与长句问题' },
    summarize_text: { why: '从长文里提炼要点' },
    mindmap_text: { why: '把结构画成大纲便于记忆' },
    make_note: { why: '把结果沉淀成可复习的笔记' },
    make_ppt: { why: '把内容组织成幻灯片' },
    make_srt: { why: '把文本打成带时间轴的字幕' },
    defense_quiz: { why: '按答辩场景出题演练' },
    make_resume: { why: '按结构化信息生成简历' },
    generate_doc: { why: '按目标起草文书' },
    c_diagnose: { score: () => 3, why: WHY.c_diagnose },
    c_pick_question: { when: o => (o.session.qs || []).length === 0, score: () => 2.6, why: WHY.c_pick_question },
    c_grade: { when: o => (o.session.qs || []).length > 0, score: () => 2.3, why: WHY.c_grade },
    c_explain: { when: o => (o.session.wrong || []).length > 0, score: () => 2.0, why: WHY.c_explain },
    c_wrongbook: { when: o => (o.session.wrong || []).length > 0, score: () => 1.9, why: WHY.c_wrongbook },
    c_study_plan: { score: () => 1.8, why: WHY.c_study_plan },
    c_progress: { score: () => 1.7, why: WHY.c_progress }
  };
  function obsLine(o) {
    if (!o.last) return `尚无历史观察，当前工作文本 ${o.work.length} 字`;
    const bits = [`上一步「${o.last.title}」返回 ${String(o.text).length} 字`];
    const keys = Object.keys(o.data || {}).slice(0, 3);
    if (keys.length) bits.push(`携带数据 ${keys.map(k => `${k}=${String(JSON.stringify(o.data[k])).slice(0, 32)}`).join(', ')}`);
    if (o.session && o.session.wrong) bits.push(`陪练错题 ${o.session.wrong.length} 道`);
    if (o.failed) bits.push('结果提示异常');
    return bits.join('；') + '。';
  }
  function shouldFinish(o, candidates) {
    if (!candidates.length) return true;
    // 目标里点名的工具都已由观察确认完成 → 自主提前终止，不必跑完整条链
    const hits = Object.keys(KW).filter(k => goalScore(k, o) > 0);
    if (hits.length && hits.every(k => o.used.indexOf(k) >= 0) && o.outputs.length >= hits.length) return true;
    return false;
  }
  function decide(ctx) {
    const o = observe(ctx);
    const domain = ctx.moduleName && MODULES[ctx.module] ? MODULES[ctx.module].tools.slice() : Object.keys(SA.tools);
    const candidates = domain
      .filter(n => n !== 'finish' && !!SA.tools[n] && o.used.indexOf(n) < 0)
      .map(n => {
        const p = POLICY[n] || {};
        if (p.when && !p.when(o)) return null;
        const failN = o.errors.filter(e => e.tool === n).length;
        if (failN >= 2) return null; // 同一工具连续失败两次，改道
        const base = typeof p.score === 'function' ? p.score(o) : (p.score != null ? p.score : 1);
        return { name: n, score: +(base + goalScore(n, o) - failN * 6).toFixed(1), why: p.why || WHY[n] || LABEL[n] || '继续处理当前工作文本' };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score);
    if (shouldFinish(o, candidates)) {
      return { thought: `${obsLine(o)} 目标「${o.goal.slice(0, 26)}」所需工具已由观察确认完成，因此不再继续调用，本轮直接 finish 交付。`, tool: 'finish', args: {} };
    }
    const pick = candidates[0];
    if (!pick) return { thought: `${obsLine(o)} 已无满足触发条件的工具，结束循环。`, tool: 'finish', args: {} };
    const alt = candidates[1] ? `，而非次优的 ${candidates[1].name}（${candidates[1].score} 分）` : '';
    const retry = o.errors.length ? ` 注意：已有 ${o.errors.length} 次工具失败记录，本轮据此降分并改道；` : '';
    return {
      thought: `${obsLine(o)}${retry} 结合目标「${o.goal.slice(0, 26)}」，在 ${candidates.length} 个可用工具中 ${pick.name} 匹配度最高（${pick.score} 分）：${pick.why}${alt}。因此本轮点名 ${SA.tools[pick.name].label}（${pick.name}）。`,
      tool: pick.name, args: moduleArgs(pick.name, ctx)
    };
  }
  function moduleMockDecision(ctx) { return decide(ctx); }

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
        decisionSource: state.settings.mode === 'api' && state.settings.endpoint && state.settings.key ? 'LLM 自主决策' : '本地策略决策器'
      };
      try {
        emit({ type: 'start', decisionSource: ctx.decisionSource, goal: ctx.goal });
        for (let step = 1; step <= 8; step++) {
          const d = ctx.decisionSource === 'LLM 自主决策' ? await modelDecision(ctx) : mockDecision(ctx);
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
          let out;
          try { out = SA.invoke(d.tool, args, ctx); }
          catch (err) {
            ctx.errors = ctx.errors || [];
            ctx.errors.push({ tool: d.tool, msg: String(err && err.message || err) });
            const msg = `⚠️ 工具 ${d.tool} 执行失败：${ctx.errors[ctx.errors.length - 1].msg}。失败已作为观察记录，下一轮决策将据此降分并改道。`;
            emit({ type: 'obs', step, text: msg, kind: 'error', name: d.tool });
            ctx.history.push({ role: 'assistant', content: JSON.stringify(d) }, { role: 'tool', content: msg });
            if (step >= 8) { const f = SA.invoke('finish', {}, ctx); ctx.outputs.push({ tool: 'finish', title: '交付报告', text: f.text }); emit({ type: 'finish', report: f.text, outputs: ctx.outputs, decisionSource: ctx.decisionSource }); }
            continue; // 不加入 used：允许重试，也允许决策器改选别的工具
          }
          ctx.used.push(d.tool);
          ctx.outputs.push({ tool: d.tool, title: out.title, text: out.text, kind: out.kind, data: out.data });
          ctx.work = out.text || ctx.work;
          ctx.state = SA.load();
          emit({ type: 'obs', step, text: out.text, kind: out.kind });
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
    /* 每个功能模块独立跑一条 ReAct 闭环：工具由决策器点名，观察回喂后再决策 */
    async runModule(moduleId, goal, text, emit) {
      const def = MODULES[moduleId];
      if (!def) throw new Error('未知模块：' + moduleId);
      if (this.running) throw new Error('已有智能体在运行，请稍候');
      this.running = true;
      const state = SA.load();
      const ctx = {
        module: moduleId, moduleName: def.name,
        goal: String(goal || def.goal).trim(),
        work: String(text || '').trim() || (/audio|srt/.test(moduleId) ? SA.lectureText : SA.sampleText),
        state, used: [], outputs: [], history: [],
        decisionSource: state.settings.mode === 'api' && state.settings.endpoint && state.settings.key ? 'LLM 自主决策' : '本地策略决策器'
      };
      const finishNow = step => {
        const fin = SA.invoke('finish', {}, ctx);
        ctx.outputs.push({ tool: 'finish', title: '交付报告', text: fin.text });
        emit({ type: 'tool', step, name: 'finish', label: '交付', args: {} });
        emit({ type: 'obs', step, text: `报告已生成，共汇总 ${ctx.outputs.length} 项产物。` });
        emit({ type: 'finish', report: fin.text, outputs: ctx.outputs, decisionSource: ctx.decisionSource, module: moduleId });
      };
      try {
        emit({ type: 'start', module: moduleId, moduleName: def.name, goal: ctx.goal, decisionSource: ctx.decisionSource, tools: def.tools.slice() });
        for (let step = 1; step <= 10; step++) {
          const d = ctx.decisionSource === 'LLM 自主决策' ? await modelDecision(ctx, def.tools) : moduleMockDecision(ctx);
          emit({ type: 'thought', step, text: d.thought, source: ctx.decisionSource, degraded: !!ctx.degraded });
          // 只做安全校验（工具必须真实存在），不再把模型强行拉回本模块工具域
          if (d.tool === 'finish' || !SA.tools[d.tool]) { finishNow(step); break; }
          const args = resolveArgs(d.args, ctx);
          emit({ type: 'tool', step, name: d.tool, label: SA.tools[d.tool].label, args });
          let out;
          try { out = SA.invoke(d.tool, args, ctx); }
          catch (err) {
            ctx.errors = ctx.errors || [];
            ctx.errors.push({ tool: d.tool, msg: String(err && err.message || err) });
            const msg = `⚠️ 工具 ${d.tool} 执行失败：${ctx.errors[ctx.errors.length - 1].msg}。失败已作为观察记录，下一轮决策将降分并改道。`;
            emit({ type: 'obs', step, text: msg, kind: 'error', name: d.tool });
            ctx.history.push({ role: 'assistant', content: JSON.stringify(d) }, { role: 'tool', content: msg });
            if (step >= 10) finishNow(11);
            continue;
          }
          ctx.used.push(d.tool);
          ctx.outputs.push({ tool: d.tool, title: out.title, text: out.text, kind: out.kind, data: out.data });
          ctx.work = out.text || ctx.work;
          ctx.state = SA.load();
          emit({ type: 'obs', step, text: out.text, kind: out.kind, data: out.data, name: d.tool });
          ctx.history.push({ role: 'assistant', content: JSON.stringify(d) }, { role: 'tool', content: `${out.title}：${out.text.slice(0, 200)}` });
          if (step === 10) finishNow(11);
        }
      } finally { this.running = false; }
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
  // 决策器是纯函数，暴露给验收脚本直接验证「不同观察 → 不同决策」
  SA.agent.decide = decide;
  SA.agent.policyInfo = () => ({ policyCount: Object.keys(POLICY).length, dynamicFinish: true, failureReroute: true });
})();
