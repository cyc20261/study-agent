/* 小云动态桌宠接入层（支持多处舞台：总览 hero / C 语言闯关页）
   渲染内核来自 Pal-AI-Lab/Coopanion（GPL-3.0），经学习工作台 D:\share\_preview 落地。 */
(function () {
  const SA = window.SA = window.SA || {};
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const LINES = [
    '今天也要把任务跑完哦～', '点我一下，给你加加油！', '润色、摘要、PPT，我都会 🐳',
    '别怕复杂，一步一步来。', '做完了记得点验收自检！', '错题本我帮你盯着呢。',
    '闯关答错了也没关系，再来一次！', '累了就歇会儿，我在这儿。'
  ];
  const ACTS = ['wave', 'nod', 'jump', 'look', 'spin', 'happy'];
  const instances = [];
  let mods = null, pinned = false;

  function modules() {
    if (!mods) mods = Promise.all([
      import('../assets/whale/kit/body.js'),
      import('../assets/whale/whale/figure.js'),
      import('../assets/whale/atlas-loader.js')
    ]);
    return mods;
  }

  function loop(inst, now) {
    if (!inst.ctl) { inst.raf = null; return; }
    const dt = Math.min(.05, (now - inst.last) / 1000); inst.last = now;
    try { inst.ctl.step(dt); inst.ctl.render(); } catch (e) { /* 单帧异常不能让她定格 */ }
    inst.raf = requestAnimationFrame(t => loop(inst, t));
  }

  function sayOn(inst, text, ms) {
    if (!inst.sayEl) {
      inst.sayEl = document.createElement('div');
      inst.sayEl.className = 'pet-say';
      inst.root.appendChild(inst.sayEl);
    }
    inst.sayEl.innerHTML = '<b>小云 · </b>' + String(text).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    inst.sayEl.classList.add('on');
    // 说话时把角落里的操作提示淡出，避免气泡和提示胶囊叠成一团
    const hint = inst.root.querySelector('.pet-hint');
    if (hint) hint.style.opacity = '0';
    clearTimeout(inst.sayTimer);
    inst.sayTimer = setTimeout(() => {
      inst.sayEl && inst.sayEl.classList.remove('on');
      const h = inst.root.querySelector('.pet-hint');
      if (h) h.style.opacity = '1';
    }, ms || 2600);
  }
  function say(text, ms) { instances.forEach(i => sayOn(i, text, ms)); }
  function expr(id, dur) { instances.forEach(i => { try { i.ctl && i.ctl.setExpr(id, dur || 2); } catch (e) { } }); }
  function act(name) { instances.forEach(i => { try { if (i.ctl) { i.ctl.holdRoam(4); i.ctl.doWord(name); } } catch (e) { } }); }

  function spark(emo) {
    const inst = instances[0]; if (!inst) return;
    const R = inst.els.stage.getBoundingClientRect();
    for (let i = 0; i < 5; i++) {
      const s = document.createElement('span'); s.className = 'xy-spark'; s.textContent = emo;
      s.style.left = (R.width / 2 - 40 + Math.random() * 80) + 'px';
      s.style.top = (R.height - 70 + Math.random() * 40) + 'px';
      s.style.setProperty('--dx', ((Math.random() - .5) * 60) + 'px');
      inst.root.appendChild(s); setTimeout(() => s.remove(), 1300);
    }
  }

  function bind(inst) {
    const g = inst.els.petG, root = inst.root;
    const pt = e => { const r = root.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    g.addEventListener('pointerdown', e => {
      inst.downXY = { x: e.clientX, y: e.clientY }; inst.dragged = false;
      try { if (inst.ctl.pointerDown(pt(e))) { inst.grabbed = true; try { g.setPointerCapture(e.pointerId); } catch (err) { } } } catch (err) { }
    });
    window.addEventListener('pointermove', e => {
      if (!inst.grabbed || !inst.ctl) return;
      try { inst.ctl.pointerMove(pt(e)); } catch (err) { }
      if (inst.downXY && Math.hypot(e.clientX - inst.downXY.x, e.clientY - inst.downXY.y) > 8) inst.dragged = true;
    }, { passive: true });
    const up = () => { if (inst.grabbed && inst.ctl) { try { inst.ctl.pointerUp(); } catch (e) { } } inst.grabbed = false; };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    g.addEventListener('click', () => {
      if (inst.dragged) { inst.dragged = false; return; }
      say(LINES[Math.floor(Math.random() * LINES.length)]); expr('happy', 2.2); spark('✨');
    });
    root.addEventListener('contextmenu', e => {
      e.preventDefault(); pinned = !pinned;
      instances.forEach(i => { try { i.ctl && i.ctl.setRoam(pinned ? 'off' : 'free'); } catch (err) { } });
      $$('.pet-pin-badge').forEach(p => p.classList.toggle('hidden', !pinned));
      say(pinned ? '好啦，我站这里不动～' : '我又可以溜达啦！');
    });
    $$('.pet-pin-badge').forEach(p => p.addEventListener('click', () => {
      pinned = false;
      instances.forEach(i => { try { i.ctl && i.ctl.setRoam('free'); } catch (e) { } });
      $$('.pet-pin-badge').forEach(x => x.classList.add('hidden'));
    }));
  }

  async function mount(root, els, retry, scale) {
    if (!root || instances.some(i => i.root === root)) return null;
    retry = retry || 0;
    try {
      const [{ createPet }, { createWhaleFigure }, { makeAtlasLoader }] = await modules();
      // 图集路径相对「页面」解析，不是相对本模块文件；写 ../assets 在嵌套预览地址会 404
      const figure = await createWhaleFigure(undefined, {
        asset: p => p, loadImage: await makeAtlasLoader('./assets/whale/whale/')
      });
      const inst = { root, els, ctl: null, raf: null, last: 0, grabbed: false, dragged: false, downXY: null, sayEl: null, sayTimer: null };
      inst.ctl = createPet({ petG: els.petG, shadowEl: els.shadowEl, fxG: els.fxG }, {
        figure, roam: pinned ? 'off' : 'free', enter: 'drop',
        bounds: () => {
          const r = els.stage.getBoundingClientRect();
          const W = r.width || 190, H = r.height || 176;
          // floorY 留 18px 底部余量，别让她贴着卡片底边；S 决定立绘大小
          return { W, H, floorY: H - 18, S: scale || .42 };
        }
      });
      instances.push(inst);
      bind(inst);
      inst.last = performance.now(); inst.raf = requestAnimationFrame(t => loop(inst, t));
      els.stage.classList.add('pet-live');
      if (els.fallback) { els.fallback.style.opacity = '0'; setTimeout(() => els.fallback.classList.add('hidden'), 300); }
      return inst;
    } catch (e) {
      // 线上偶发网络抖动会让 model.json / 模块请求被重置，重试两次再降级
      if (retry < 2) {
        await new Promise(r => setTimeout(r, 600 * (retry + 1)));
        return mount(root, els, retry + 1, scale);
      }
      window.__petErr = (e && e.stack) || String(e);
      if (els.fallback) { els.fallback.classList.remove('hidden'); els.fallback.style.opacity = '1'; }
      console.warn('[小云] 动态桌宠未加载，已退回静态立绘：', e.message);
      return null;
    }
  }

  function mountBoth() {
    const a = $('#aiFab');
    return mount(a, {
      petG: $('#petG'), shadowEl: $('#petShadow'), fxG: $('#petFx'), stage: $('#petStage'), fallback: $('#fabFallback')
    }, 0, .52).then(() => {
      const g = $('#gameAiFab');
      if (g) return mount(g, {
        petG: $('#gamePetG'), shadowEl: $('#gamePetShadow'), fxG: $('#gamePetFx'), stage: $('#gamePetStage'), fallback: $('#gameFabFallback')
      });
    });
  }

  async function init() {
    await mountBoth();
    // 线上冷缓存下首次挂载可能因 DOM / 图集尚未就绪而静默失败，延后补挂一次
    if (!instances.length) {
      await new Promise(r => setTimeout(r, 700));
      if (!instances.length) await mountBoth();
    }
    document.addEventListener('visibilitychange', () => {
      instances.forEach(i => {
        if (document.hidden) { if (i.raf) { cancelAnimationFrame(i.raf); i.raf = null; } }
        else if (i.ctl && !i.raf) { i.last = performance.now(); i.raf = requestAnimationFrame(t => loop(i, t)); }
      });
    });
    window.addEventListener('resize', () => instances.forEach(i => { try { i.ctl && i.ctl.resize(); } catch (e) { } }));
    if (instances.length) setTimeout(() => say('嗨！我是小云，点我可以陪你学～'), 900);
    return instances.length > 0;
  }

  SA.pet = {
    init, mount, say, act, expr,
    ready: () => instances.length > 0,
    cheer() { say('开工啦，我陪你一起！'); act(ACTS[Math.floor(Math.random() * ACTS.length)]); },
    done(n) { say(`交付完成，共 ${n || 0} 步工具调用～`); expr('love', 3); spark('🎉'); },
    pass() { say('漂亮！这一关拿下 🐳'); expr('happy', 3); spark('⭐'); },
    levelStart() { say('这一关交给我陪你，开打！'); act('wave'); },
    levelEnd(ok) { ok ? (say('漂亮！这一关拿下 🐳'), expr('happy', 3), spark('⭐')) : say('没关系，错题本收好了，再来一次！'); },
    debug() {
      try { return { count: instances.length, mode: instances[0].ctl.pet.mode, box: instances[0].ctl.layout().box }; }
      catch (e) { return { err: String(e) }; }
    }
  };
})();
