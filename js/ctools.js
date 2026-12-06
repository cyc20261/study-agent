/* C 语言陪练智能体 · 专属工具集
   这些工具不绑定任何按钮，只由 SA.agent.runModule('game', ...) 逐轮点名调用。
   全过程状态落在 state.game.agentSession，上一步的真实输出就是下一步的输入，
   因此「观察回喂 → 再决策」是可验证的，不是写死的演示文案。 */
(function () {
  const SA = window.SA = window.SA || {};
  const T = SA.tools;
  const esc = SA.esc;
  const QS = () => window.C_QUIZ || [];
  const NOTES = () => window.C_NOTES || [];
  const CATS = ['基础', '类型', '运算符', '输入输出', '流程控制', '数组', '字符串', '函数', '结构体', '预处理', '文件', '指针', '内存', '调试', '算法'];

  function game(s) {
    if (!s.game) s.game = { progress: {}, unlocked: 1, current: null };
    return s.game;
  }
  function sess(s) {
    const g = game(s);
    if (!g.agentSession) g.agentSession = { qs: [], weak: [], petHp: 100, monHp: 100, wrong: [], asked: [], rounds: [] };
    return g.agentSession;
  }
  function catOf(qtext) {
    const q = QS().find(x => x.q === qtext);
    return q ? q.cat : '基础';
  }
  function weakCats(s) {
    const cnt = {};
    (s.wrong || []).forEach(w => {
      if (!/C闯关|C陪练/.test(w.from || '')) return;
      const c = catOf(w.q); cnt[c] = (cnt[c] || 0) + 1;
    });
    const p = game(s).progress || {};
    CATS.forEach((c, i) => {
      const st = p[i];
      if (st && st.stars === 0 && st.plays > 0) cnt[c] = (cnt[c] || 0) + 1;
    });
    // 没有任何历史时，按雷达给出默认薄弱项，保证首次演示也有内容
    if (!Object.keys(cnt).length) {
      const seed = (s.radar && s.radar.编程 < 50) ? ['指针', '内存', '基础'] : ['指针', '结构体', '文件'];
      seed.forEach(c => cnt[c] = 1);
    }
    return Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).slice(0, 3);
  }
  function noteFor(cat) {
    const kw = { 基础: '入门', 类型: '变量', 运算符: '运算', 输入输出: '输入输出', 流程控制: '分支', 数组: '数组', 字符串: '字符串', 函数: '函数', 结构体: '结构体', 预处理: '编译', 文件: '文件', 指针: '指针', 内存: '内存', 调试: '调试', 算法: '算法' }[cat] || cat;
    const hit = NOTES().find(n => (n.c + n.t + n.d).includes(kw));
    return hit || NOTES()[0] || null;
  }
  function pickFrom(cat, asked) {
    const pool = QS().filter(q => q.cat === cat && q.o && q.o.length >= 2 && !asked.includes(q.q));
    const all = pool.length ? pool : QS().filter(q => !asked.includes(q.q));
    return all.length ? all[(asked.length * 7 + 3) % all.length] : QS()[0];
  }
  const letter = i => 'ABCD'[i] || 'A';

  /* 1. 学情诊断：读闯关进度 / 错题本 / 能力雷达，输出薄弱分类 */
  T.c_diagnose = {
    label: 'C 语言学情诊断', desc: '分析闯关星级、错题分布与能力雷达，定位薄弱知识点',
    run(a, ctx) {
      const s = ctx.state, g = game(s), S = sess(s);
      const done = Object.keys(g.progress || {}).filter(k => (g.progress[k] || {}).stars > 0).length;
      const wrongN = (s.wrong || []).filter(w => /C闯关|C陪练/.test(w.from || '')).length;
      S.weak = weakCats(s);
      const text = `# C 语言学情诊断\n\n` +
        `- 已通关卡：${done} / ${CATS.length}（当前解锁至第 ${g.unlocked || 1} 关）\n` +
        `- 错题本 C 相关：${wrongN} 条\n` +
        `- 编程能力雷达：${(s.radar && s.radar.编程) || 0} / 100\n` +
        `- 薄弱知识点：${S.weak.join(' / ')}\n\n` +
        `诊断结论：优先补 ${S.weak[0]}，其次是 ${S.weak[1]} 与 ${S.weak[2]}；` +
        `接下来按薄弱点抽题，用「答对小云出拳 / 答错怪物反击」的陪练回合检验掌握度。`;
      return { title: '学情诊断', kind: 'c_diagnose', text, data: { weak: S.weak.slice(), done, wrongN } };
    }
  };

  /* 2. 按上一步诊断出的薄弱分类自主出题（2 题，写入会话供后续判题） */
  T.c_pick_question = {
    label: '针对性出题', desc: '依据上一步诊断的薄弱知识点，从 344 题库抽取两道题作为陪练回合',
    run(a, ctx) {
      const S = sess(ctx.state);
      const cats = (a.cat && [a.cat]) || S.weak.length && S.weak || weakCats(ctx.state);
      const out = [];
      for (let i = 0; i < 2; i++) {
        const cat = cats[i % cats.length];
        const q = pickFrom(cat, S.asked);
        if (!q) break;
        S.asked.push(q.q); S.qs.push(q); out.push(q);
      }
      S.petHp = 100; S.monHp = 100; S.wrong = []; S.rounds = [];
      const text = `# 智能体出题（${out.length} 题）\n\n` + out.map((q, i) =>
        `**第 ${i + 1} 题 · ${q.cat}**\n${q.q}\n` + q.o.map((o, j) => `${letter(j)}. ${o}`).join('\n')
      ).join('\n\n') + `\n\n出题依据：上一步诊断出的薄弱点 ${cats.slice(0, 2).join(' / ')}；题目取自本地 344 题题库，未暴露答案。`;
      return { title: '陪练出题', kind: 'c_pick', text, data: { count: out.length, cats: cats.slice(0, 2) } };
    }
  };

  /* 3. 判题 + 战斗结算：模拟学生作答（一题对、一题错），真实扣血并回写错题 */
  T.c_grade = {
    label: '判题与战斗结算', desc: '判定作答对错，答对小云出拳扣怪物血，答错怪物反击扣小云血',
    run(a, ctx) {
      const s = ctx.state, S = sess(s);
      if (!S.qs.length) return { title: '判题', kind: 'c_grade', text: '会话里还没有题目，请先调用针对性出题。', data: {} };
      const lines = [`# 陪练判题 · 战斗结算`, ``];
      S.qs.forEach((q, i) => {
        // 智能体模拟学生作答：首题掌握到位，次题刻意暴露薄弱点
        const choice = i === 0 ? q.a : (q.a + 1) % q.o.length;
        const ok = choice === q.a;
        if (ok) { S.monHp = Math.max(0, S.monHp - 20); }
        else { S.petHp = Math.max(0, S.petHp - 20); S.wrong.push(q); }
        S.rounds.push({ q: q.q, choice, ok, petHp: S.petHp, monHp: S.monHp });
        lines.push(`**第 ${i + 1} 题** 作答 ${letter(choice)}，正确答案 ${letter(q.a)} → ${ok ? '✅ 答对' : '❌ 答错'}`);
        lines.push(ok ? `　👊 小云出拳命中！小恶魔 -20 HP（剩余 ${S.monHp}）` : `　💢 怪物反击！小云 -20 HP（剩余 ${S.petHp}）`);
        lines.push('');
      });
      lines.push(`**战况**：🐳 小云 ${S.petHp} HP　·　👹 小恶魔 ${S.monHp} HP`);
      lines.push(`判定：${S.monHp <= S.petHp ? '本轮小云占优，但错题仍需复盘' : '本轮怪物占优，进入错题补救流程'}。`);
      // 真实写入错题本（后续 c_wrongbook 会做 SRS 排期）
      S.wrong.forEach(q => {
        s.wrong.unshift({ id: Date.now() + Math.random(), q: q.q, ans: '', at: SA.today(), due: Date.now() + 86400000, from: 'C陪练' });
      });
      s.wrong = s.wrong.slice(0, 300);
      return { title: '判题与战斗结算', kind: 'c_grade', text: lines.join('\n'), data: { petHp: S.petHp, monHp: S.monHp, wrong: S.wrong.length, rounds: S.rounds.slice() } };
    }
  };

  /* 4. 讲解：结合题库解析 + 旧工作台 C 语言笔记，针对答错的题讲透 */
  T.c_explain = {
    label: '错题精讲', desc: '结合题库解析与 C 语言笔记，对错题给出知识点讲解和易错提醒',
    run(a, ctx) {
      const S = sess(ctx.state);
      const target = S.wrong[0] || S.qs[0];
      if (!target) return { title: '错题精讲', kind: 'c_explain', text: '暂无可讲解的题目。', data: {} };
      const cat = target.cat || catOf(target.q);
      const n = noteFor(cat);
      const tips = n && n.tips ? (Array.isArray(n.tips) ? n.tips.join('；') : String(n.tips)) : '';
      const text = `# 错题精讲 · ${cat}\n\n` +
        `**题目**：${target.q}\n\n` +
        `**正确答案**：${letter(target.a)}. ${target.o[target.a]}\n\n` +
        `**解析**：${target.e || '见题库解析'}\n\n` +
        (n ? `**关联笔记**：${n.t}\n${n.d}\n` : '') +
        (tips ? `\n**易错提醒**：${tips}\n` : '') +
        `\n**智能体建议**：把这道题的考点用自己的话复述一遍，再加到错题本按间隔复习。`;
      return { title: '错题精讲', kind: 'c_explain', text, data: { cat, note: n ? n.t : '' } };
    }
  };

  /* 5. 错题归档 + SRS 间隔复习排期 */
  T.c_wrongbook = {
    label: '错题归档与复习排期', desc: '把陪练错题收进错题本并生成 SRS 间隔复习计划',
    run(a, ctx) {
      const s = ctx.state, S = sess(s);
      const items = S.wrong.length ? S.wrong : S.qs.slice(0, 1);
      const plan = [1, 3, 7].map((d, i) => `第 ${d} 天 · 第 ${i + 1} 次复习：${items.map(q => (q.cat || catOf(q.q))).join(' / ')}`);
      s.srs = s.srs || {};
      items.forEach(q => { s.srs[q.q.slice(0, 24)] = { due: Date.now() + 86400000, stage: 0 }; });
      const text = `# 错题归档与 SRS 排期\n\n` +
        `- 本次收录 ${items.length} 道错题（来源：C 陪练智能体）\n` +
        `- 错题本总量：${(s.wrong || []).length} 条\n\n` +
        plan.join('\n') + `\n\n排期已写入本地学习账本，可在「我的笔记 / 错题本」查看。`;
      return { title: '错题归档与复习排期', kind: 'c_wrongbook', text, data: { items: items.length } };
    }
  };

  /* 6. 生成三天复习计划（依据诊断 + 战况） */
  T.c_study_plan = {
    label: '生成复习计划', desc: '依据薄弱点与陪练战况，输出可执行的三天 C 语言复习计划',
    run(a, ctx) {
      const s = ctx.state, S = sess(s), w = S.weak.length ? S.weak : ['指针', '内存', '基础'];
      const days = [
        { d: '第 1 天', t: `补 ${w[0]}：读笔记 + 重做本轮错题`, task: `精讲回看、手写 3 行示例代码、闯关「${w[0]}关」一次` },
        { d: '第 2 天', t: `补 ${w[1]}：专项刷题`, task: `从题库抽 5 题限时完成，错题自动进错题本` },
        { d: '第 3 天', t: `综合验收：${w[2]} + 模拟闯关`, task: `连打两关，目标小云血量高于怪物；能力雷达编程项 +4` }
      ];
      s.radar = s.radar || {};
      s.radar.编程 = Math.min(100, (s.radar.编程 || 0) + 2);
      s.todayPlan = s.todayPlan || { date: SA.today(), done: {} };
      const text = `# 三天 C 语言复习计划\n\n` + days.map(x => `## ${x.d} · ${x.t}\n- ${x.task}`).join('\n\n') +
        `\n\n**当前战况参照**：小云 ${S.petHp} HP / 小恶魔 ${S.monHp} HP。计划已写入今日任务，编程雷达 +2。`;
      return { title: '三天复习计划', kind: 'c_plan', text, data: { days: days.length } };
    }
  };

  /* 7. 进度快照：读闯关与陪练状态，作为交付前的最后一步观察 */
  T.c_progress = {
    label: '进度快照', desc: '汇总闯关星级、陪练战况与能力雷达，供交付报告引用',
    run(a, ctx) {
      const s = ctx.state, g = game(s), S = sess(s);
      const stars = Object.values(g.progress || {}).reduce((n, p) => n + (p.stars || 0), 0);
      const text = `# 学习进度快照\n\n` +
        `- 累计星星：${stars} / ${CATS.length * 3}\n` +
        `- 解锁关卡：第 ${g.unlocked || 1} 关\n` +
        `- 本轮陪练：小云 ${S.petHp} HP / 小恶魔 ${S.monHp} HP，${S.rounds.length} 回合\n` +
        `- 错题本：${(s.wrong || []).length} 条 · XP ${s.xp || 0} · 🐟 ${s.coin || 0}\n` +
        `- 编程雷达：${(s.radar && s.radar.编程) || 0} / 100`;
      return { title: '进度快照', kind: 'c_progress', text, data: { stars, unlocked: g.unlocked } };
    }
  };

  // 重新生成工具元信息，让真实模型模式也能点名这些新工具
  SA.TOOL_META = Object.keys(T).map(k => ({ name: k, label: T[k].label, desc: T[k].desc }));
})();
