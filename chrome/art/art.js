/* ==========================================================================
 * art.js —— 环境层与指针交互的运行时（不依赖 HollowHost，普通浏览器也可单独跑）
 *
 * 挂载：#art-bg 只挂一次；星尘只用一颗 canvas + 预渲染光斑贴图，
 * 单帧成本与元素数量无关。所有指针处理合并到一条 rAF 里，事件里只存坐标。
 * 主题切换（hollow-theme-change）与明暗切换（data-apple-mode）会重取颜色，不重建 DOM。
 * ========================================================================== */
(function () {
  'use strict';

  var root = document.documentElement;
  if (root.__artBooted) return;
  root.__artBooted = true;

  var reduce = false;
  try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { }

  var DIAG = { booted: true, at: Math.round(performance.now()), canvas: false, particles: 0, shape: 'mote', theme: '-', vt: null, err: null };
  window.__ART_DIAG = DIAG;

  /* 设置页能把这层整块关掉，所以这里挂的每一个监听都得能一次摘干净：
     统一走一个 AbortController，__ART_OFF 里 abort 一次即可，不必逐个记住引用。 */
  var AC = window.AbortController ? new AbortController() : null;
  function onL(target, ev, fn, opts) {
    var o = Object.assign({}, opts || {});
    if (AC) o.signal = AC.signal;
    target.addEventListener(ev, fn, o);
  }

  /* 跨文档转场「真的在用」才打 html.vt-ok —— 30-motion.css 的入场兜底编排靠这个类让位。
     判定三条：浏览器有 startViewTransition（跨文档 VT 与它是同一套能力门）、
     外壳没关转场（HollowHost.vt=false）、文档里没有被 preload 插上的 #hollow-vt-off。
     漏判的后果是双向的：该打没打 → 入场动画被新页快照拍进去，页面「先灰一下再亮」；
     不该打却打了 → 老浏览器彻底没有入场。 */
  function syncVtFlag() {
    var off = false, ok = false;
    try {
      off = !!(window.HollowHost && HollowHost.vt === false) || !!document.getElementById('hollow-vt-off');
      ok = typeof document.startViewTransition === 'function';
    } catch (e) { }
    try { root.classList.toggle('vt-ok', ok && !off); } catch (e) { }
    DIAG.vt = ok && !off;
    return ok && !off;
  }
  /* 现在就校一次；preload 那颗 #hollow-vt-off 可能比本脚本晚落地，所以 DOMContentLoaded
     与 pagereveal（拍新页快照之前）各再校一次。 */
  syncVtFlag();
  onL(document, 'DOMContentLoaded', syncVtFlag);

  function fail(where, e) {
    DIAG.err = where + ': ' + ((e && e.message) || e);
    try { console.warn('[art] ' + where, e); } catch (_) { }
  }

  /* ---------- 1. 环境 DOM ---------- */
  function mount() {
    if (document.getElementById('art-bg')) return document.getElementById('art-bg');
    /* 挂载点先用 <body>，没有就退到 <html>：preload 早班车在解析头几毫秒就要把层挂上，
       而跨页快照在 pagereveal 那一刻拍。实测等 body 会踩线（art 与 reveal 都在 ~69ms，
       谁先谁后看运气），退到 <html> 能把挂载稳定提前到解析刚开始。 */
    var host = document.body || document.documentElement;
    if (!host) return null;
    var bg = document.createElement('div');
    bg.id = 'art-bg';
    bg.setAttribute('aria-hidden', 'true');
    /* 关键几何写成内联：art.js 现在比 art CSS 先到（为的是抢在跨页快照之前挂层），
       不能等样式落地再量尺寸。值与 20-surface.css 的 #art-bg 同步。 */
    bg.style.cssText = 'position:fixed;inset:0;z-index:-1;overflow:hidden;' +
      'pointer-events:none;contain:strict;background-color:var(--pw-canvas)';
    bg.innerHTML =
      '<div class="art-halo"></div>' +
      '<div class="art-aurora a1"></div>' +
      '<div class="art-aurora a2"></div>' +
      '<div class="art-aurora a3"></div>' +
      '<div class="art-beam b1"></div>' +
      '<div class="art-beam b2"></div>' +
      '<div class="art-grid"></div>' +
      '<div class="art-veil"></div>' +
      '<canvas class="art-embers"></canvas>' +
      '<div class="art-grain"></div>' +
      '<div class="art-spot"></div>';
    if (document.body) document.body.insertBefore(bg, document.body.firstChild);
    else host.appendChild(bg);
    return bg;
  }
  var bg = mount();
  var spot = bg.querySelector('.art-spot');

  /* ---------- 2. 颜色：从当前方案的 --pw-* 角色取 ---------- */
  var COLORS = ['#8ab4ff', '#ffd479', '#7ce0a3'];
  function pickColors() {
    try {
      var cs = getComputedStyle(root);
      var names = ['--pw-accent', '--pw-gold', '--pw-success'];
      for (var i = 0; i < names.length; i++) {
        var v = cs.getPropertyValue(names[i]).trim();
        if (v) COLORS[i] = v;
      }
      DIAG.theme = root.className || 'native';
      DIAG.shape = (cs.getPropertyValue('--art-ember-shape') || 'mote').trim() || 'mote';
    } catch (e) { fail('pickColors', e); }
  }
  pickColors();

  /* ---------- 3. 星尘 ---------- */
  var cv = bg.querySelector('.art-embers');
  /* 同理：画布尺寸不靠 art CSS。透明度（--art-ember-op）仍由 20-surface.css 给。 */
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  var ctx = cv.getContext('2d');
  var W = 0, H = 0, DPR = 1;
  var parts = [];
  var sprites = [];
  DIAG.canvas = !!ctx;

  function makeSprite(color) {
    var s = document.createElement('canvas');
    s.width = s.height = 32;
    var c = s.getContext('2d');
    var g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, color);
    g.addColorStop(.28, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(16, 16, 16, 0, 6.2832); c.fill();
    return s;
  }
  function rebuildSprites() {
    try { sprites = COLORS.map(makeSprite); } catch (e) { fail('sprite', e); }
  }

  function seed() {
    parts = [];
    var count = Math.round(Math.min(64, Math.max(30, W * H / 34000)));
    var shape = DIAG.shape;
    for (var i = 0; i < count; i++) {
      var warm = Math.random() < .62 ? 0 : (Math.random() < .55 ? 1 : 2);
      var p = {
        x: Math.random() * W,
        y: Math.random() * H,
        r: .7 + Math.random() * 1.7,
        vy: shape === 'snow' ? (.12 + Math.random() * .22)
            : shape === 'spark' ? (-.28 - Math.random() * .5)
            : shape === 'bubble' ? (-.16 - Math.random() * .3)
            : (-.05 - Math.random() * .2),
        vx: (Math.random() - .5) * .18,
        sw: .4 + Math.random() * 1.4,       // 摆动幅度
        sf: .15 + Math.random() * .5,       // 摆动频率
        ph: Math.random() * 6.28,
        a: .18 + Math.random() * .5,
        c: warm,
        depth: .25 + Math.random() * .75     // 指针视差深度
      };
      if (shape === 'spark') p.r *= .8;
      if (shape === 'snow') p.r *= 1.15;
      parts.push(p);
    }
    DIAG.particles = parts.length;
  }

  var ready = false;
  function resize() {
    if (!ready) return;
    // 1.25 已经足够让星尘不糊；填充率比 1.5 再少约 30%。这层是氛围，不是主体。
    DPR = Math.min(window.devicePixelRatio || 1, 1.25);
    W = cv.clientWidth || window.innerWidth;
    H = cv.clientHeight || window.innerHeight;
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    seed();
  }
  /* 画布初始化（贴图 + 尺寸 + 首帧）在 DOM 解析完就做，不再等 idle：
     跨文档转场的新页快照拍在 load 那一刻，晚一步初始化，星尘就会在淡入结束
     之后才出现，背景看着“刷新了一下”。首帧约 10ms，换背景层连续，值得。 */
  function initCanvas() {
    if (ready) return;
    ready = true;
    rebuildSprites();
    resize();
    if (reduce) draw(0); else start();
  }
  onL(window, 'resize', resize, { passive: true });
  initCanvas();

  var px = 0, py = 0;        // 指针（视口坐标）
  var hasPointer = false;
  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    var shape = DIAG.shape;
    var light = root.getAttribute('data-apple-mode') === 'light';
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      var sway = Math.sin(t * .0006 * p.sf + p.ph) * p.sw;
      p.x += p.vx + sway * .06;
      p.y += p.vy;
      if (p.y < -20) { p.y = H + 16; p.x = Math.random() * W; }
      if (p.y > H + 20) { p.y = -16; p.x = Math.random() * W; }
      if (p.x < -20) p.x = W + 16;
      if (p.x > W + 20) p.x = -16;

      var ox = 0, oy = 0;
      if (hasPointer) {
        ox = (px - W / 2) / W * 26 * p.depth;
        oy = (py - H / 2) / H * 18 * p.depth;
      }
      var tw = .55 + .45 * Math.sin(t * .0011 * p.sf + p.ph);
      var alpha = p.a * tw * (light ? .55 : 1);
      var rr = p.r * (shape === 'firefly' ? (1 + .35 * Math.sin(t * .002 + p.ph)) : 1);
      if (shape === 'bubble') rr *= 1.1;

      ctx.globalAlpha = alpha;
      var spr = sprites[p.c] || sprites[0];
      ctx.drawImage(spr, p.x + ox - rr * 3, p.y + oy - rr * 3, rr * 6, rr * 6);

      if (shape === 'spark') {
        ctx.globalAlpha = alpha * .5;
        ctx.strokeStyle = COLORS[p.c];
        ctx.lineWidth = Math.max(.6, rr * .5);
        ctx.beginPath();
        ctx.moveTo(p.x + ox, p.y + oy);
        ctx.lineTo(p.x + ox - sway * 2, p.y + oy + 7 + rr * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- 4. 指针：一处 rAF，三处消费 ---------- */
  var spotX = 0, spotY = 0;
  var tx = 0, ty = 0;
  var lastMove = 0;
  var tiltEl = null, tiltRect = null;

  function onPointer(e) {
    tx = e.clientX; ty = e.clientY;
    lastMove = performance.now();
    if (!hasPointer) {
      hasPointer = true;
      spotX = tx; spotY = ty;
      bg.classList.add('live');
    }
  }
  onL(window, 'pointermove', onPointer, { passive: true });
  onL(window, 'pointerdown', onPointer, { passive: true });

  /* 控件内的指针位置（按钮的聚光/边框点亮）——事件冒泡到 window 时已经知道 target */
  var pendingHit = null;
  onL(window, 'pointermove', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    /* 只有 .btn/.pbtn 的 ::before 真正消费 --art-mx/--art-my；旧写法把 .cell/.card
       也算进来，等于每移过一格就 getBoundingClientRect + 两次样式写入，纯浪费。 */
    var el = t.closest('.btn, .pbtn');
    if (!el) return;
    pendingHit = { el: el, x: e.clientX, y: e.clientY };
  }, { passive: true });

  function applyHit() {
    if (!pendingHit) return;
    var el = pendingHit.el, r;
    try { r = el.getBoundingClientRect(); } catch (e) { pendingHit = null; return; }
    if (r.width > 0 && r.height > 0) {
      el.style.setProperty('--art-mx', ((pendingHit.x - r.left) / r.width * 100).toFixed(1) + '%');
      el.style.setProperty('--art-my', ((pendingHit.y - r.top) / r.height * 100).toFixed(1) + '%');
    }
    pendingHit = null;
  }

  /* 卡片 3D 倾斜：只给「可点的小卡」，幅度 3°，指针离开回正。
     配色页的 .schemeopt 是内置目标；example 动效页的 [data-tilt] 是逃生口。 */
  var TILT_SEL = '.schemeopt, [data-tilt]';
  var lastTiltAt = 0;
  onL(window, 'pointermove', function (e) {
    var now = performance.now();
    if (now - lastTiltAt < 16) return;
    var t = e.target;
    if (!t || !t.closest) return;
    var el = t.closest(TILT_SEL);
    if (el !== tiltEl) {
      if (tiltEl) resetTilt(tiltEl);
      tiltEl = el;
      tiltRect = el ? el.getBoundingClientRect() : null;
    }
    if (!el || reduce) return;
    lastTiltAt = now;
    if (!tiltRect) tiltRect = el.getBoundingClientRect();
    var dx = (e.clientX - tiltRect.left) / tiltRect.width - .5;
    var dy = (e.clientY - tiltRect.top) / tiltRect.height - .5;
    el.classList.remove('art-tilt-off');
    el.classList.add('art-tilt');
    el.style.setProperty('--art-rx', (-dy * 3.2).toFixed(2) + 'deg');
    el.style.setProperty('--art-ry', (dx * 3.2).toFixed(2) + 'deg');
  }, { passive: true });
  function resetTilt(el) {
    el.classList.add('art-tilt-off');
    el.style.setProperty('--art-rx', '0deg');
    el.style.setProperty('--art-ry', '0deg');
  }
  onL(document, 'pointerleave', function () {
    if (tiltEl) resetTilt(tiltEl);
    tiltEl = null;
  }, { capture: true });

  /* ---------- 5. 主循环：星尘 + 聚光（文档隐藏时停） ---------- */
  var raf = 0;
  var live = true;
  var lastDraw = 0, lastPX = -1e9, lastPY = -1e9;
  function loop(t) {
    raf = 0;
    if (!live) return;
    if (hasPointer) {
      spotX += (tx - spotX) * .12;
      spotY += (ty - spotY) * .12;
      // 指针停住后不再写自定义属性：旧写法每帧都写，等于每帧强制一次样式重算。
      if (Math.abs(spotX - lastPX) > .4 || Math.abs(spotY - lastPY) > .4) {
        /* 直接写合成层的 transform：不再经 html 自定义属性继承，避免每帧整棵 #art-bg 重算样式。 */
        spot.style.transform = 'translate3d(' + spotX.toFixed(1) + 'px,' + spotY.toFixed(1) + 'px,0)';
        lastPX = spotX; lastPY = spotY;
      }
    }
    // 星尘是慢速氛围：~34fps 足够，主线程占用约为逐帧绘制的一半以下。
    if (!reduce && t - lastDraw >= 29) { lastDraw = t; draw(t); }
    if (pendingHit) applyHit();
    raf = requestAnimationFrame(loop);
  }
  function start() {
    if (raf) return;
    live = true;
    raf = requestAnimationFrame(loop);
  }
  function stop() { live = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } }

  onL(document, 'visibilitychange', function () {
    if (document.hidden) stop(); else if (!reduce && ready) start();
  });
  onL(window, 'focus', function () { if (!reduce && ready) start(); });
  /* 窗口失焦（人在别处）时星尘没有观看价值：停掉，把 GPU 让给前台程序。 */
  onL(window, 'blur', stop);
  onL(window, 'pagehide', stop);

  /* ---------- 6. 主题 / 明暗切换：重取颜色，清一次画布 ---------- */
  function retint() {
    pickColors();
    if (!ready) return;
    rebuildSprites();
    if (reduce) draw(0);
  }
  onL(document, 'hollow-theme-change', retint);
  var MO = null;
  try {
    MO = new MutationObserver(retint);
    MO.observe(root, { attributes: true, attributeFilter: ['data-apple-mode', 'class'] });
  } catch (e) { fail('observer', e); }

  /* ---------- 7. 键盘聚焦时也点亮聚光（无障碍不是鼠标专属） ---------- */
  onL(document, 'focusin', function (e) {
    var el = e.target && e.target.closest && e.target.closest('.btn, .pbtn');
    if (!el) return;
    el.style.setProperty('--art-mx', '50%');
    el.style.setProperty('--art-my', '30%');
  });

  /* ---------- 8. 分支切换：药丸先滑，页面随后跟上 ----------
     踩过的坑：为了“快”把药丸改成一帧落位，结果切页看着像硬切——
     用户要的是“有动画的连贯”，不是“零延时”。正确节奏是：
       · 点击当帧起弹簧，药丸按页面的 PW.spring 滑向目标格（约 180ms）；
       · 180ms 后发导航；此时药丸已基本到位，旧页快照拍到的就是它滑完的样子，
         新页快照里的药丸也在同一格 —— 顶栏交接不会重影；
       · 内容层的上浮/淡出由 30-motion.css 负责，两段动画首尾相接。
     减少动态效果时直接让页面自己跳（返回 false，不拦默认行为）。 */
  var navBusy = 0;
  function navGo(link) {
    var to = link.getAttribute('data-nav');
    if (!to || reduce) return false;
    var now = performance.now();
    // 有 navBusy 才判连点：初值 0 会让「加载后 0.9 秒内的第一次点击」被误吞。
    if (navBusy && now - navBusy < 900) return true;
    navBusy = now;

    var nav = link.parentElement;
    var pill = nav && nav.querySelector('.pill');
    var go = function () { location.href = to; };

    // 选中态先切：键盘/读屏立刻拿到结果，动画只是视觉层
    var onEl = nav.querySelector('.bn.on');
    if (onEl && onEl !== link) {
      onEl.classList.remove('on');
      onEl.removeAttribute('aria-current');
    }
    link.classList.add('on');
    link.setAttribute('aria-current', 'page');

    if (!pill) { go(); return true; }

    var x = link.offsetLeft - nav.clientLeft;
    var w = link.offsetWidth;
    var y = link.offsetTop - nav.clientTop;
    var h = link.offsetHeight;
    pill.style.opacity = '1';
    pill.style.width = w + 'px';
    pill.style.top = y + 'px';
    pill.style.height = h + 'px';

    var from = pill._x;
    if (pill._sp) { pill._sp.stop(); pill._sp = 0; }
    if (from == null || Math.abs(from - x) < 0.5) {
      pill.style.transform = 'translateX(' + x + 'px)';
      pill._x = x;
    } else {
      var PW = window.PW;
      if (PW && PW.spring) {
        // response 0.2 / bounce 0.12：到 180ms 时只剩 1~2px，看起来就是“滑过去”
        pill._sp = PW.spring({
          from: from, to: x, response: 0.2, bounce: 0.12, epsilon: 0.4,
          onUpdate: function (v) {
            pill.style.transform = 'translateX(' + v.toFixed(2) + 'px)';
            pill._x = v;
          },
          onEnd: function () { pill._sp = 0; }
        });
      } else {
        // 页面没给 PW（极旧外壳）：退化成一段 CSS 过渡，同样有动画
        pill.style.transition = 'transform 180ms cubic-bezier(.22,1,.36,1)';
        pill.style.transform = 'translateX(' + x + 'px)';
        pill._x = x;
        setTimeout(function () { pill.style.transition = ''; }, 220);
      }
    }

    // 固定 180ms 发导航：不跟着弹簧的实际时长走（后台窗里 rAF 会冻住，
    // 弹簧可能永远到不了 onEnd；用墙钟保证“有动画也一定会跳”）。 */
    setTimeout(function () {
      pill._x = x;
      go();
    }, 180);
    return true;
  }
  onL(window, 'click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('.branchnav .bn[data-nav]') : null;
    if (!a || a.classList.contains('on')) return;
    if (!navGo(a)) return;
    e.preventDefault();
    e.stopPropagation();
  }, { capture: true });
  onL(window, 'keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var a = document.activeElement;
    if (!a || !a.closest) return;
    a = a.closest('.branchnav .bn[data-nav]');
    if (!a || a.classList.contains('on')) return;
    if (!navGo(a)) return;
    e.preventDefault();
    e.stopPropagation();
  }, { capture: true });

  /* ---------- 9. 切页：各区块依次落位 ----------
     跨文档转场里整页只有 root 一张快照，只能整体淡入/上浮。想让「各个部分依次出来」，
     必须让新页的顶层区块在**快照之前**各自拿到 view-transition-name：
     pagereveal 是规范给的时机（拍新页快照之前），在这里命名，转场就会把每块
     单独拍成一张，30-motion.css 再按名字错开时间。旧页不命名——它整页一张快照退场，
     新页各块再依次接上，方向感清楚，也不会出现旧块和新块按名字乱配对的错位。
     只在真有转场（e.viewTransition）时命名：没有转场时命名没有意义，反而让同文档
     转场凭空多出几张快照。 */
  /* 模板版：不认具体页面 id，只按文档顺序取可见的顶层区块，最多 8 块。
     新页把顶层区块直接放在 <main> 下（main 里只有一个包裹容器时往里看一层）；
     页内若用了 .tabpage，就把当前可见的那一页展开成它的 .card 子块，
     这样「页签条 + 当前页卡片」各自成像，切页时能逐块错开落位。 */
  function collectSections() {
    var host = document.querySelector('main') || document.body;
    if (!host) return [];
    function shown(n) {
      if (!n || n.nodeType !== 1 || n.hidden || n.classList.contains('hollow-lamps')) return false;
      try { if (getComputedStyle(n).display === 'none') return false; } catch (e) { }
      return true;
    }
    var kids = Array.prototype.slice.call(host.children).filter(shown);
    if (kids.length <= 1 && kids[0]) kids = Array.prototype.slice.call(kids[0].children).filter(shown);
    var out = [];
    for (var i = 0; i < kids.length && out.length < 8; i++) {
      var k = kids[i];
      if (k.classList && k.classList.contains('tabpage')) {
        var sub = Array.prototype.slice.call(k.children).filter(shown);
        if (sub.length) { out = out.concat(sub); continue; }
      }
      out.push(k);
    }
    return out.slice(0, 8);
  }
  onL(window, 'pagereveal', function (e) {
    syncVtFlag();                                  // 快照之前把 vt-ok 校准
    if (!e || !e.viewTransition) return;
    var kids = collectSections();
    for (var i = 0; i < kids.length; i++) {
      try { kids[i].style.viewTransitionName = 'hsec' + (i + 1); } catch (err) { }
    }
    DIAG.sections = kids.length;
  });

  /* ---------- 10. 拆台：设置页把「背景动效」关掉时走这里 ----------
     一次 abort 摘掉本文件挂的全部监听，停 rAF，撤 MutationObserver，再把 #art-bg 与
     它那份样式从文档里拿走——样式没了，页面就回到纯设计系统的样子（与启动时就关着同源同形）。
     闸门 __artBooted 一并清掉：之后再打开就是重新跑一遍本文件，不留半截状态。
     html.vt-ok 不动——那是 hollow-boot.js 也在维护的类，不该由这层说了算。 */
  function teardown() {
    stop();
    try { if (AC) AC.abort(); } catch (e) { }
    try { if (MO) MO.disconnect(); } catch (e) { }
    try { if (bg && bg.parentNode) bg.parentNode.removeChild(bg); } catch (e) { }
    try {
      var st = document.getElementById('hollow-art-css');
      if (st && st.parentNode) st.parentNode.removeChild(st);
    } catch (e) { }
    parts = []; sprites = []; tiltEl = null; pendingHit = null;
    DIAG.booted = false; DIAG.particles = 0; DIAG.ok = 'off';
    try { delete root.__artBooted; } catch (e) { root.__artBooted = false; }
    window.__ART_OFF = null;
  }
  window.__ART_OFF = teardown;

  DIAG.ok = true;
})();
