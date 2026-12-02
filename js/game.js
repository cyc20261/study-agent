/* C 语言闯关 · 小云陪你打怪升级
   题库来自旧学习工作台 assets/data/c-quiz.js（344 题 / 15 分类） */
(function () {
  const SA = window.SA = window.SA || {};
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const esc = SA.esc;

  const DEF = [
    { cat: '基础', icon: '🚀', name: '起步关', desc: '程序入口、标识符、关键字' },
    { cat: '类型', icon: '🔢', name: '类型关', desc: 'int / char / 浮点 / 转换' },
    { cat: '运算符', icon: '⚡', name: '运算关', desc: '优先级、自增、位运算' },
    { cat: '输入输出', icon: '📥', name: '读写关', desc: 'printf / scanf / 格式化' },
    { cat: '流程控制', icon: '🔀', name: '分支关', desc: 'if / switch / 循环' },
    { cat: '数组', icon: '📊', name: '数组关', desc: '一维 / 二维 / 初始化' },
    { cat: '字符串', icon: '🔤', name: '字符关', desc: '字符数组与 str 函数' },
    { cat: '函数', icon: '🧩', name: '函数关', desc: '参数、递归、作用域' },
    { cat: '结构体', icon: '🏗️', name: '结构关', desc: 'struct / typedef / 联合体' },
    { cat: '预处理', icon: '⚙️', name: '编译关', desc: '宏 / 头文件 / 条件编译' },
    { cat: '文件', icon: '📁', name: '文件关', desc: 'fopen / 读写 / 缓冲' },
    { cat: '指针', icon: '👉', name: '指针关', desc: '地址、间接访问、指针运算' },
    { cat: '内存', icon: '🧠', name: '内存关', desc: 'malloc / free / 泄漏' },
    { cat: '调试', icon: '🔍', name: '排错关', desc: 'gdb / core / 分段排查' },
    { cat: '算法', icon: '🧮', name: '算法关', desc: '排序、查找、复杂度' }
  ];
  const PER = 5;

  function bank() {
    const qs = window.C_QUIZ || [];
    return DEF.map(d => qs.filter(q => q.cat === d.cat));
  }
  function st() {
    const s = SA.load();
    if (!s.game) s.game = { progress: {}, unlocked: 1, current: null };
    if (!s.game.progress) s.game.progress = {};
    if (!s.game.unlocked) s.game.unlocked = 1;
    return s;
  }
  function save(s) { SA.save(s); }

  function levels() {
    const s = st(), b = bank();
    return DEF.map((d, i) => {
      const p = s.game.progress[i] || {};
      return Object.assign({}, d, {
        i, count: b[i].length, unlocked: i < s.game.unlocked,
        stars: p.stars || 0, best: p.best || 0, plays: p.plays || 0
      });
    });
  }

  function pick(level, plays) {
    const pool = bank()[level];
    const off = (plays * PER) % pool.length;
    const out = [];
    for (let i = 0; i < Math.min(PER, pool.length); i++) out.push(pool[(off + i) % pool.length]);
    return out;
  }

  function start(level) {
    const s = st();
    if (level >= s.game.unlocked) return null;
    const p = s.game.progress[level] || {};
    const qs = pick(level, p.plays || 0);
    s.game.current = { level, qs, idx: 0, correct: 0, combo: 0, maxCombo: 0, answers: [], petHp: 100, monHp: 100 };
    save(s);
    return s.game.current;
  }

  function answer(choice) {
    const s = st(), c = s.game.current;
    if (!c || c.answered) return null;
    const q = c.qs[c.idx], ok = choice === q.a;
    c.answered = true; c.lastChoice = choice; c.lastOk = ok;
    c.answers.push({ q: q.q, choice, ok });
    if (ok) {
      c.correct++; c.combo++; c.maxCombo = Math.max(c.maxCombo, c.combo);
      c.monHp = Math.max(0, (c.monHp == null ? 100 : c.monHp) - 20);
    } else {
      c.combo = 0;
      c.petHp = Math.max(0, (c.petHp == null ? 100 : c.petHp) - 20);
    }
    save(s);
    return { ok, answer: q.a, exp: q.e, combo: c.combo, q, petHp: c.petHp, monHp: c.monHp };
  }

  function next() {
    const s = st(), c = s.game.current;
    if (!c) return null;
    c.idx++; c.answered = false; c.lastOk = null;
    save(s);
    return c.idx >= c.qs.length ? finish() : { done: false, c };
  }

  function finish() {
    const s = st(), c = s.game.current;
    const ratio = c.correct / c.qs.length;
    const stars = ratio >= 1 ? 3 : ratio >= .8 ? 2 : ratio >= .6 ? 1 : 0;
    const p = s.game.progress[c.level] || { stars: 0, best: 0, plays: 0 };
    const first = p.stars === 0 && stars > 0;
    p.plays++;
    p.stars = Math.max(p.stars, stars);
    p.best = Math.max(p.best, c.correct);
    s.game.progress[c.level] = p;
    const xp = c.correct * 6 + c.maxCombo * 3 + (first ? 25 : 0);
    const coin = c.correct + (first ? 10 : 0);
    s.xp += xp; s.coin += coin;
    s.radar.编程 = Math.min(100, s.radar.编程 + (stars > 0 ? 4 : 1));
    if (stars > 0 && c.level + 1 >= s.game.unlocked) s.game.unlocked = Math.min(DEF.length, c.level + 2);
    // 错题入本
    c.answers.filter(a => !a.ok).forEach(a => s.wrong.unshift({
      id: Date.now() + Math.random(), q: a.q, ans: '', at: SA.today(), due: Date.now() + 86400000, from: 'C闯关'
    }));
    s.wrong = s.wrong.slice(0, 300);
    s.game.current = null;
    save(s);
    return {
      done: true, stars, correct: c.correct, total: c.qs.length, xp, coin, first,
      unlocked: s.game.unlocked, level: c.level,
      win: stars > 0, petHp: c.petHp == null ? 100 : c.petHp, monHp: c.monHp == null ? 100 : c.monHp
    };
  }

  /* ---------- 战斗舞台 ---------- */
  function bEls() {
    return {
      stage: $('#battleStage'), title: $('#battleTitle'), msg: $('#battleMsg'),
      petHp: $('#petHp'), monHp: $('#monHp'), petHpTxt: $('#petHpTxt'), monHpTxt: $('#monHpTxt'),
      pet: $('#petFighter'), mon: $('#monFighter'),
      petFist: $('#petFist'), monFist: $('#monFist'), fx: $('#battleFx')
    };
  }
  function renderBattle(c, msg) {
    const e = bEls(); if (!e.stage) return;
    const petHp = c.petHp == null ? 100 : c.petHp, monHp = c.monHp == null ? 100 : c.monHp;
    e.petHp.style.width = petHp + '%'; e.monHp.style.width = monHp + '%';
    e.petHpTxt.textContent = petHp; e.monHpTxt.textContent = monHp;
    if (e.title) e.title.textContent = monHp === 0 ? '怪兽被打败啦！' : petHp === 0 ? '小云倒下啦…'
      : '第 ' + (c.idx + 1) + ' / ' + c.qs.length + ' 回合';
    if (msg && e.msg) e.msg.textContent = msg;
  }
  function resetFx(e) {
    [e.pet, e.mon, e.petFist, e.monFist, e.fx].forEach(n => {
      if (!n) return;
      n.classList.remove('punch', 'hit', 'go', 'pop', 'defeat');
      void n.offsetWidth; // 强制重排，连点也能重播动画
    });
  }
  // 答对：小云出拳打怪；答错：怪物出拳打小云
  function battleAnimate(ok) {
    const e = bEls(); if (!e.stage) return;
    resetFx(e);
    const attacker = ok ? e.pet : e.mon, victim = ok ? e.mon : e.pet;
    const fist = ok ? e.petFist : e.monFist;
    attacker.classList.add('punch');
    fist.classList.add('go');
    victim.classList.add('hit');
    e.fx.textContent = ok ? '💥 -20' : '💢 -20';
    e.fx.style.color = ok ? '#df5048' : '#5b8def';
    e.fx.classList.add('pop');
  }
  // 结算：赢则怪兽倒地，输则小云倒地
  function battleFinish(win) {
    const e = bEls(); if (!e.stage) return;
    resetFx(e);
    (win ? e.mon : e.pet).classList.add('defeat');
    e.title.textContent = win ? '🏆 打败怪兽！' : '💤 小云被击败';
    e.msg.textContent = win ? '小云一套连招把小恶魔打趴下啦！' : '小恶魔暂时赢了，复盘错题再来一局！';
    e.fx.textContent = win ? '🎉 KO!' : '😵 KO';
    e.fx.style.color = win ? '#e0a43c' : '#8a7fb0';
    e.fx.classList.add('pop');
  }

  /* ---------- 渲染 ---------- */
  function renderMap() {
    const ls = levels(), totalStars = ls.reduce((a, l) => a + l.stars, 0);
    $('#gameStats').innerHTML = `<div class="stat"><b>${totalStars} / ${ls.length * 3}</b><span>累计星星</span></div>
      <div class="stat"><b>${ls.filter(l => l.stars > 0).length} / ${ls.length}</b><span>已通关卡</span></div>
      <div class="stat"><b>${st().xp} XP</b><span>学习经验</span></div>`;
    $('#gameMap').innerHTML = ls.map(l => `
      <button class="level ${l.unlocked ? '' : 'locked'} ${l.stars ? 'cleared' : ''}" data-level="${l.i}" ${l.unlocked ? '' : 'disabled'}>
        <span class="lv-icon">${l.unlocked ? l.icon : '🔒'}</span>
        <b>第 ${l.i + 1} 关 · ${l.name}</b>
        <small>${l.unlocked ? l.desc + ' · ' + l.count + ' 题' : '通关上一关解锁'}</small>
        <span class="stars">${l.stars ? '★'.repeat(l.stars) + '☆'.repeat(3 - l.stars) : (l.unlocked ? '未通关' : '')}</span>
      </button>`).join('');
    $$('#gameMap .level').forEach(b => b.addEventListener('click', () => begin(Number(b.dataset.level))));
  }

  function begin(level) {
    const c = start(level);
    if (!c) return;
    SA.pet && SA.pet.say('这一关交给我陪你，开打！');
    SA.pet && SA.pet.act('wave');
    $('#gameMapView').hidden = true; $('#gamePlayView').hidden = false;
    resetFx(bEls());
    renderBattle(c, '答对小云出拳打怪，答错会被怪物反击！');
    renderQuestion();
  }
  function renderQuestion() {
    const c = st().game.current; if (!c) return;
    const q = c.qs[c.idx], lv = levels()[c.level];
    $('#gameProgress').style.width = (c.idx / c.qs.length * 100) + '%';
    $('#gameHead').innerHTML = `<span>${lv.icon} 第 ${lv.i + 1} 关 · ${lv.name}</span><span>${c.idx + 1} / ${c.qs.length} · 连对 ${c.combo} 🔥</span>`;
    $('#gameQ').textContent = q.q;
    const opts = q.o.map((o, i) => `<button class="opt" data-i="${i}"><b>${'ABCD'[i]}</b><span>${esc(o)}</span></button>`).join('');
    $('#gameOpts').innerHTML = opts;
    $('#gameFeedback').innerHTML = ''; $('#gameNext').hidden = true;
    renderBattle(c);
    $$('#gameOpts .opt').forEach(b => b.addEventListener('click', () => {
      if (st().game.current.answered) return;
      const i = Number(b.dataset.i), r = answer(i);
      $$('#gameOpts .opt').forEach((x, j) => {
        x.classList.add('picked');
        if (j === r.answer) x.classList.add('right');
        else if (j === i && !r.ok) x.classList.add('wrong');
        x.disabled = true;
      });
      $('#gameFeedback').innerHTML = `<div class="fb ${r.ok ? 'ok' : 'bad'}"><b>${r.ok ? '✅ 答对了！' + (r.combo >= 2 ? ` 连对 ${r.combo} 🔥` : '') : '❌ 差一点，已收进错题本'}</b><p>${esc(r.exp)}</p></div>`;
      $('#gameNext').hidden = false;
      battleAnimate(r.ok);
      renderBattle(st().game.current, r.ok ? '👊 命中！小恶魔 -20 HP' : '💢 被反击！小云 -20 HP');
      SA.pet && (r.ok ? SA.pet.expr('happy', 2) : SA.pet.expr('surprised', 2));
    }));
  }
  function doNext() {
    const r = next();
    if (!r) return;
    if (!r.done) { renderQuestion(); return; }
    // 先让怪兽/小云倒地，再翻结算页，胜负反馈才看得见
    battleFinish(r.win);
    setTimeout(() => renderResult(r), 1000);
  }
  function renderResult(r) {
    $('#gamePlayView').hidden = true; $('#gameResultView').hidden = false;
    const title = r.win ? (r.stars === 3 ? '完美通关 · 怪兽被打败！' : '闯关成功 · 打趴小恶魔！') : '小云被击败了…';
    $('#gameResult').innerHTML = `
      <div class="result-icon">${r.win ? (r.stars === 3 ? '🏆' : '🎉') : '💤'}</div>
      <h2>${title}</h2>
      <div class="result-stars">${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</div>
      <p>答对 ${r.correct} / ${r.total} 题 · 获得 ${r.xp} XP · ${r.coin} 🐟</p>
      <p class="battle-score">🐳 小云剩余 <b>${r.petHp}</b> HP　·　👹 小恶魔剩余 <b>${r.monHp}</b> HP</p>
      <div class="tip">${r.win ? '小云的出拳命中啦，怪兽倒地，这一关归你 🐳' : '错题已经收进错题本，补完知识点再来一局就能反杀！'}</div>
      ${r.first ? '<div class="tip">🎁 首次通关，额外奖励已发放！</div>' : ''}
      ${r.stars > 0 && r.level + 1 < r.unlocked ? '<div class="tip">🔓 解锁了下一关！</div>' : ''}
      <div class="row gap" style="justify-content:center;margin-top:16px">
        <button class="btn ghost" id="btnRetry">再打一次</button>
        <button class="btn primary" id="btnNextLevel">${r.level + 1 < r.unlocked ? '下一关 →' : '返回地图'}</button>
      </div>`;
    $('#btnRetry').onclick = () => { $('#gameResultView').hidden = true; $('#gamePlayView').hidden = false; begin(r.level); };
    $('#btnNextLevel').onclick = () => {
      $('#gameResultView').hidden = true;
      if (r.level + 1 < r.unlocked) begin(r.level + 1);
      else { $('#gameMapView').hidden = false; renderMap(); }
    };
    SA.pet && (r.win ? (SA.pet.pass(), SA.pet.say('怪兽被我打趴啦 🐳')) : (SA.pet.expr('surprised', 2), SA.pet.say('呜…被反击了，看眼错题本再来！')));
  }

  SA.game = { DEF, levels, begin, renderMap, next: doNext, bank };

  /* 事件绑定（脚本加载时 DOM 已就位） */
  window.addEventListener('DOMContentLoaded', () => {
    if (!$('#gameNext')) return;
    $('#gameNext').addEventListener('click', doNext);
    $('#btnGameBack').addEventListener('click', () => {
      $('#gameMapView').hidden = false; $('#gamePlayView').hidden = true; $('#gameResultView').hidden = true;
      renderMap();
    });
  });
})();
