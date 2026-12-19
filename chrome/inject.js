/* ===== hollow-app / chrome/inject.js =====
   宿主注入脚本（由 host/main.js 在每次整页加载完成后 executeJavaScript 跑）。

   为什么走注入而不是直接改 web/ 里的文件：页面必须永远能在纯浏览器里打开。
   外壳（窗控、标题栏配色、下拉逃逸）只在 Electron 里存在，就不该把 Electron 的
   假设焊进设计系统。

   只在 Electron 里生效：入口第一行就认 window.HollowHost（preload 才有）。
   手机 / 普通浏览器访问同一个地址时这脚本根本不跑，页面外观与纯静态站完全一致。

   两档分工：
     overlay   —— 系统画那三颗钮，我们负责 (a) 量出该给它们留多宽（env(titlebar-area-width)）
                  (b) 把当前配色方案的顶栏底色/字色喂给 setTitleBarOverlay，让钮跟着方案翻。
     frameless —— 三颗灯由我们画，挂在页面自己的 header.pbar 右端。

   ⚠ 灯的形状不引用页面 sprite 的符号 id：那是 web/assets/icons-sprite.js 的内容，
   哪天页面换了图标文件名，外壳就瞎了。这里自带内联 path（形状取自 Lucide 1.69.0，
   ISC 许可，与项目 sprite 同源同许可），保持外壳自足。 */
(function () {
  'use strict';

  var H = window.HollowHost;
  if (!H || !H.isHost) return;

  var root = document.documentElement;
  if (root.__hollowHostBooted) return;      // 同一份文档只装一次（重复注入不留第二套观察者）
  root.__hollowHostBooted = true;

  var DIAG = { booted: true, mode: '?', barFound: false, lamps: 0, pad: null,
               padSrc: '-', ovfH: null, color: null, symbol: null, err: null,
               geom: null, ts: Date.now() };
  window.__HOLLOW_DIAG = DIAG;

  function fail(where, e) {
    DIAG.err = where + ': ' + ((e && e.message) || e);
    try { console.warn('[HollowHost inject] ' + where, e); } catch (_) { }
  }

  /* ---------- 三颗灯的图案（Windows 习惯的「— □ ×」，不是 mac 圆点）---------- */
  var GLYPH = {
    close:    '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    minimize: '<path d="M5 12h14"/>',
    maximize: '<rect x="5" y="5" width="14" height="14" rx="1.4"/>',
    restore:  '<rect x="8" y="8" width="11" height="11" rx="1.2"/>' +
              '<path d="M8 8V6.5A1.5 1.5 0 0 1 9.5 5h8A1.5 1.5 0 0 1 19 6.5v8a1.5 1.5 0 0 1-1.5 1.5H16"/>'
  };
  function svg(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"' +
      ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + GLYPH[name] + '</svg>';
  }

  /* ---------- 颜色：把 computed 的 rgb()/rgba()/#hex 归一成 {r,g,b,a} ---------- */
  function parseCol(s) {
    s = (s || '').trim();
    if (!s) return null;
    if (s[0] === '#') {
      var h = s.slice(1);
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      if (h.length < 6) return null;
      return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16),
               b: parseInt(h.slice(4, 6), 16), a: h.length >= 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
    }
    var m = /^rgba?\(([^)]+)\)$/.exec(s);
    if (!m) {
      /* Chromium 对 color-mix()/现代色彩函数的 computed 值可能写成 color(srgb ...) */
      var c = /^color\(srgb\s+([^)]+)\)$/.exec(s);
      if (!c) return null;
      var q = c[1].replace(/\//g, ' ').replace(/,/g, ' ').trim().split(/\s+/).map(parseFloat);
      if (q.length < 3 || q.some(isNaN)) return null;
      return { r: q[0] * 255, g: q[1] * 255, b: q[2] * 255, a: q.length >= 4 ? q[3] : 1 };
    }
    var p = m[1].replace(/\//g, ' ').replace(/,/g, ' ').trim().split(/\s+/).map(parseFloat);
    if (p.length < 3 || p.some(isNaN)) return null;
    var a = p.length >= 4 ? p[3] : 1;
    if (a > 1) a = a / 255;                       // 兼容 0-255 写法
    return { r: p[0], g: p[1], b: p[2], a: a };
  }
  function hex(c) {
    function t(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }
    return '#' + t(c.r) + t(c.g) + t(c.b);
  }
  /* 半透明（毛玻璃方案）时 setTitleBarOverlay 拿不到好看的底：按页面底色手动压一层。 */
  function blend(fg, bg) {
    if (!bg || fg.a >= 1) return fg;
    var a = fg.a;
    return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
  }
  function colOf(el, prop) {
    try { return parseCol(getComputedStyle(el).getPropertyValue(prop)); } catch (e) { return null; }
  }
  function mix(a, b, t) {
    return { r: a.r * t + b.r * (1 - t), g: a.g * t + b.g * (1 - t),
             b: a.b * t + b.b * (1 - t), a: 1 };
  }
  function lum(c) {
    function f(v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }
    return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b);
  }
  function contrast(a, b) {
    var x = lum(a), y = lum(b), hi = Math.max(x, y), lo = Math.min(x, y);
    return (hi + .05) / (lo + .05);
  }
  /* 顶栏是渐变 + 玻璃，background-color 往往是透明；直接读它会把三颗钮算成纯黑。
     这里用一块 1px 探针把 --pw-panel / --pw-canvas / --pw-ink 解析成真实颜色，
     再按顶栏顶部那道面板的配比混出不透明底色。 */
  var swatch = null;
  function resolveVar(name) {
    if (!document.body) return null;
    if (!swatch) {
      swatch = document.createElement('div');
      swatch.setAttribute('aria-hidden', 'true');
      swatch.style.cssText = 'position:fixed;left:-4px;top:-4px;width:1px;height:1px;' +
        'pointer-events:none;visibility:hidden';
      document.body.appendChild(swatch);
    }
    swatch.style.backgroundColor = '';
    swatch.style.backgroundColor = 'var(' + name + ')';
    var c = parseCol(getComputedStyle(swatch).backgroundColor);
    return (c && c.a > 0) ? c : null;
  }

  function findBar() {
    return document.querySelector('header.pbar') || document.querySelector('body > header') || null;
  }

  /* ======================= overlay 档 ======================= */
  /* 系统钮占多宽：env(titlebar-area-width) 给出的是「内容区宽度」，
     所以 留白 = innerWidth - 该值。读不到（返回 0 / 与整幅同宽）就退到 148px。
     量错的后果很实在：钮会压在顶栏右边的控件上面。 */
  var probe = null;
  function overlayPad() {
    if (!probe) {
      probe = document.createElement('div');
      probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText = 'position:absolute;left:0;top:0;width:env(titlebar-area-width,0px);' +
        'height:1px;visibility:hidden;pointer-events:none';
      (document.body || root).appendChild(probe);
    }
    var aw = probe.getBoundingClientRect().width;
    var iw = window.innerWidth;
    var pad = (aw > 0 && aw < iw) ? Math.round(iw - aw) : 0;
    DIAG.pad = pad || 148;
    DIAG.padSrc = pad ? 'env(titlebar-area-width)' : 'fallback-148';
    root.style.setProperty('--hollow-ovf-pad', DIAG.pad + 'px');
  }

  var lastOvf = '';
  function overlayColor(bar) {
    if (!bar) bar = findBar() || document.body;
    if (!bar) return;
    var canvas = resolveVar('--pw-canvas') || colOf(document.body || root, 'background-color') ||
                 { r: 28, g: 28, b: 30, a: 1 };
    var panel = resolveVar('--pw-panel');
    var barBg = colOf(bar, 'background-color');
    var bg;
    if (barBg && barBg.a >= .97) bg = barBg;                 // 不透明栏：直接用它
    else if (panel) bg = mix(panel, canvas, .92);            // 玻璃栏：按顶部渐变配比压成实色
    else if (barBg && barBg.a > 0) bg = blend(barBg, canvas);
    else bg = canvas;
    bg = { r: bg.r, g: bg.g, b: bg.b, a: 1 };

    var ink = resolveVar('--pw-ink') || colOf(bar, 'color') || { r: 245, g: 245, b: 247, a: 1 };
    /* 墨色与底色的对比低于 3.2:1 就强制换成黑/白——宁可朴素，也不要“黑键黑底”。 */
    if (contrast(bg, ink) < 3.2) {
      ink = lum(bg) > .5 ? { r: 24, g: 24, b: 26, a: 1 } : { r: 245, g: 245, b: 247, a: 1 };
    }
    DIAG.color = hex(bg);
    DIAG.symbol = hex(ink);
    DIAG.ovfH = Math.max(28, Math.round(bar.getBoundingClientRect().height) || 48);
    var key = DIAG.color + '|' + DIAG.symbol + '|' + DIAG.ovfH;
    if (key === lastOvf) return;                            // 没变就不惊动主进程
    lastOvf = key;
    H.invoke('setOverlay', { color: DIAG.color, symbolColor: DIAG.symbol, height: DIAG.ovfH })
      .catch(function (e) { fail('setOverlay', e); });
  }
  /* 配色是在运行时换的（设置页色卡 / 顶栏色卡），没有现成事件能覆盖全部入口：
     hollow-theme-change 之外，再盯 html 的 class 与 data-apple-mode。60ms 防抖，
     比 500ms 轮询快、也比它省。 */
  var ovfTimer = 0;
  function scheduleOverlay() {
    clearTimeout(ovfTimer);
    ovfTimer = setTimeout(function () {
      if (!document.body) return;
      overlayPad();
      overlayColor(findBar());
    }, 60);
  }
  document.addEventListener('hollow-theme-change', scheduleOverlay);
  try {
    new MutationObserver(scheduleOverlay).observe(root, {
      attributes: true, attributeFilter: ['class', 'data-apple-mode']
    });
  } catch (e) { fail('overlay-observer', e); }

  /* ======================= frameless 档 ======================= */
  var maxOn = false;
  function lampsMarkup() {
    return '<button type="button" class="lb" data-op="minimize" title="最小化" aria-label="最小化">' + svg('minimize') + '</button>' +
           '<button type="button" class="lb" data-op="toggleMaximize" title="最大化" aria-label="最大化">' + svg('maximize') + '</button>' +
           '<button type="button" class="lb" data-op="close" title="关闭窗口" aria-label="关闭窗口">' + svg('close') + '</button>';
  }
  function syncMaxLamp(box) {
    var b = box.querySelector('[data-op="toggleMaximize"]');
    if (!b) return;
    b.innerHTML = svg(maxOn ? 'restore' : 'maximize');
    b.title = maxOn ? '向下还原' : '最大化';
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-pressed', maxOn ? 'true' : 'false');
  }
  function ensureLamps(bar) {
    var box = bar.querySelector('.hollow-lamps');
    if (!box) {
      box = document.createElement('span');
      box.className = 'hollow-lamps';
      box.innerHTML = lampsMarkup();
      bar.appendChild(box);                                   // 挂在这条栏的最右端
      box.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('.lb') : null;
        if (!b) return;
        H.invoke(b.dataset.op).catch(function (e2) { fail('invoke ' + b.dataset.op, e2); });
      });
      DIAG.lampsMountedAt = 'header';
    }
    DIAG.barFound = true;
    syncMaxLamp(box);
    /* 页面某些分支会重画顶栏内容（例如换筛选态时 innerHTML 赋值），灯会被连带抹掉。
       这里不信任任何一次渲染，只盯 DOM：一旦不在就补回去。 */
    if (box.parentNode !== bar || bar.lastElementChild !== box) bar.appendChild(box);
    return box;
  }

  /* 下拉逃逸：滚动容器 overflow:hidden 会把里面的列表切掉半边。
     这里不改 pw-select：只在打开后量一次矩形，若列表超出最近的裁剪祖先，
     就临时改成视口定位（fixed）；关闭后把内联样式还回去。
     select 的值、change 事件、键盘与 ARIA 全部仍由原实现管。 */
  function patchFloatEscape() {
    try {
      if (root.__hollowFloatEscape) return;
      root.__hollowFloatEscape = true;
      var recs = [], raf = 0;

      function clipOf(el) {
        for (var p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          var c = getComputedStyle(p);
          if (c.overflowX !== 'visible' || c.overflowY !== 'visible') return p;
        }
        return null;
      }
      function restore(rec) {
        if (!rec.portal) return;
        rec.portal = false;
        rec.list.classList.remove('art-portal');
        rec.list.style.cssText = rec.orig || '';
      }
      function place(rec) {
        var wrap = rec.wrap, list = rec.list, btn = rec.btn;
        if (!wrap || !list || !btn || !wrap.isConnected) return;
        if (!wrap.classList.contains('on')) {
          if (rec.portal) {
            clearTimeout(rec.t);
            rec.t = setTimeout(function () {
              if (!wrap.classList.contains('on')) restore(rec);
            }, 240);
          }
          return;
        }
        clearTimeout(rec.t);
        var lr = list.getBoundingClientRect();
        if (!lr.width || !lr.height) return;
        var clip = clipOf(wrap), over = false;
        if (clip) {
          var cr = clip.getBoundingClientRect();
          over = lr.left < cr.left - .5 || lr.right > cr.right + .5 ||
                 lr.top < cr.top - .5 || lr.bottom > cr.bottom + .5;
        }
        over = over || lr.left < 6 || lr.right > innerWidth - 6 ||
               lr.top < 6 || lr.bottom > innerHeight - 6;
        if (!over) { restore(rec); return; }

        var br = btn.getBoundingClientRect();
        var w = Math.min(lr.width, innerWidth - 16);
        var h = Math.min(lr.height, innerHeight - 16);
        var right = list.classList.contains('right') ||
                    (br.left + br.right) / 2 > innerWidth / 2;
        var left = right ? br.right - w : br.left;
        left = Math.max(8, Math.min(left, innerWidth - w - 8));
        var top = br.bottom + 5;
        if (top + h > innerHeight - 8 && br.top - h - 5 > 8) top = br.top - h - 5;
        top = Math.max(8, top);

        if (!rec.portal) rec.orig = list.getAttribute('style') || '';
        list.classList.add('art-portal');
        list.style.position = 'fixed';
        list.style.left = left + 'px';
        list.style.top = top + 'px';
        list.style.right = 'auto';
        list.style.bottom = 'auto';
        list.style.width = w + 'px';
        list.style.minWidth = '0';
        list.style.maxWidth = 'none';
        list.style.zIndex = '120';
        rec.portal = true;
      }
      function syncAll() {
        raf = 0;
        for (var i = 0; i < recs.length; i++) place(recs[i]);
      }
      function schedule() { if (!raf) raf = requestAnimationFrame(syncAll); }
      function bind(wrap) {
        if (!wrap || wrap.__hollowFloat) return;
        var list = wrap.querySelector('.psel-list');
        var btn = wrap.querySelector('button.pselect');
        if (!list || !btn) return;
        wrap.__hollowFloat = true;
        var rec = { wrap: wrap, list: list, btn: btn, portal: false, orig: '', t: 0 };
        recs.push(rec);
        rec.mo = new MutationObserver(schedule);
        rec.mo.observe(wrap, { attributes: true, attributeFilter: ['class'] });
        rec.mo.observe(list, { childList: true });
      }
      function scan() {
        var all = document.querySelectorAll('.psel');
        for (var i = 0; i < all.length; i++) bind(all[i]);
        /* 换页会重建一批控件：把已经离场的记账清掉，观察者和数组都不越攒越多 */
        for (var j = recs.length - 1; j >= 0; j--) {
          if (recs[j].wrap.isConnected) continue;
          try { recs[j].mo.disconnect(); } catch (e) { }
          recs.splice(j, 1);
        }
      }
      scan();
      setTimeout(scan, 600);
      setTimeout(scan, 1800);
      setInterval(scan, 4000);
      document.addEventListener('scroll', schedule, true);
      window.addEventListener('resize', schedule);
      DIAG.floatEscape = true;
    } catch (e) { fail('patchFloatEscape', e); }
  }

  /* ---------- 宿主能力递到页面手上 ----------
     页面只用 PW.*，不直接碰 HollowHost：这样同一份页面在没有宿主的浏览器里也能跑，
     最多是拿不到原生对话框（回退成一条 toast 说明）。 */
  function handCapabilities() {
    var PW = window.PW;
    if (!PW) return;
    /* 通道主体（isHost / PW.ui / PW.onPush）已由 hollow-boot.js 在文档脚本阶段建好；
       这里补注入侧才有的东西，并再兜一次幂等调用。 */
    if (typeof PW.handHostCaps === 'function') { try { PW.handHostCaps(); } catch (e) { } }
    PW.isHost = true;
    PW.hostInfo = DIAG.host || null;
    PW.pickDir = function (opt) {
      return H.invoke('pickDir', opt || {}).then(function (dir) {
        DIAG.lastPickDir = { dir: dir || null, at: Date.now() };
        return dir;
      });
    };
    /* 导出之后在资源管理器里选中它：真正干活的是 pw-dialog 的 PW.revealExport，
       这里只负责在没有宿主时给一个说得过去的回退说法。 */
    if (!PW.revealExport) {
      PW.revealExport = function () { return Promise.resolve({ ok: false, skipped: true }); };
    }
    DIAG.capabilities = true;
  }

  /* ======================= 主流程 ======================= */
  function start(info) {
    var mode = (info && info.mode) === 'frameless' ? 'frameless' : 'overlay';
    DIAG.mode = mode;
    DIAG.host = info || null;
    root.dataset.hollowHost = '1';
    root.dataset.hollowMode = mode;
    root.style.setProperty('--hollow-bar-h', (info.barH || 48) + 'px');
    patchFloatEscape();
    /* pw-* 三个脚本在 DOMContentLoaded 里建 PW，注入跑在 did-finish-load，
       通常已经建好；没建好就补看两次，别把能力交付押在一次时序上。 */
    handCapabilities();
    setTimeout(handCapabilities, 300);
    setTimeout(handCapabilities, 1200);

    var tries = 0;
    (function waitBar() {
      var bar = findBar();
      if (!bar) {
        if (++tries > 240) { fail('bar', '没等到 header.pbar'); return; }  // 8 秒兜底
        setTimeout(waitBar, 30);
        return;
      }
      DIAG.barFound = true;   // 两种模式都算找到了（原来只 frameless 的 ensureLamps 会置 true）
      if (mode === 'frameless') {
        ensureLamps(bar);
        var mo = new MutationObserver(function () { ensureLamps(bar); });
        mo.observe(bar, { childList: true });
        H.invoke('isMaximized').then(function (on) { maxOn = !!on; ensureLamps(bar); }).catch(function () { });
        H.onMaxChanged(function (on) { maxOn = !!on; ensureLamps(bar); });
        /* 拖区双击 = 最大化/还原（frameless 没有系统标题栏，这条得自己补） */
        bar.addEventListener('dblclick', function (e) {
          var t = e.target;
          if (t && t.closest && t.closest('button, a, input, select, textarea, .pseg, .more, .mpop, .hollow-lamps')) return;
          H.invoke('toggleMaximize').catch(function (e2) { fail('dblclick maximize', e2); });
        });
      } else {
        overlayPad();
        overlayColor(bar);
        window.addEventListener('resize', function () { overlayPad(); overlayColor(bar); });
        /* 事件已经在上面挂好；这里只留一条低频兜底，防止极端情况下漏掉一次改色。 */
        setInterval(function () {
          if (!document.body) return;
          overlayColor(findBar());
        }, 1200);
      }
      /* 几何读数是给验收用的：overlay 档 outerHeight-innerHeight 应当≈0（内容顶到窗沿） */
      setInterval(function () {
        DIAG.geom = { outerH: window.outerHeight, innerH: window.innerHeight,
                      innerW: window.innerWidth, dpr: window.devicePixelRatio };
      }, 1000);
      DIAG.geom = { outerH: window.outerHeight, innerH: window.innerHeight,
                    innerW: window.innerWidth, dpr: window.devicePixelRatio };
      root.dataset.hollowReady = '1';
    })();
  }

  H.invoke('info').then(start).catch(function (e) { fail('info', e); });
})();
