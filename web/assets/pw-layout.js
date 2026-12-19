/* ===== hollow-app · 版式原语交互（子页面页签 / 工作台侧栏 / 抽屉 / 菜单） =====
 *
 * 版式 CSS 在 pw-layout.css；这里只做交互，口径沿原型里踩过的几条：
 *   tabs       页内子页面，切页播 .pw-swap-in，方向键在页签间移动。
 *   workbench  侧栏折叠与拖宽，宽度与开合落盘到 hollow.layout.<key>；拖宽时关过渡。
 *   drawer     Esc / 焦点陷阱 / 焦点归还；本体带 aria-modal，开合对称。
 *   menus      .more 分组菜单，点外面或 Esc 收起。
 * 依赖：hollow-boot.js（window.PW、PW.settleSwapIn）先加载。 */
(function () {
  'use strict';
  var PW = window.PW;
  if (!PW) return;

  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),' +
    'select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';

  function resolve(target) {
    return typeof target === 'string' ? document.querySelector(target) : target;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  PW.tabs = function (host, opt) {
    host = resolve(host);
    if (!host) return null;
    opt = opt || {};
    var tabs = Array.prototype.slice.call(host.querySelectorAll('.tab[data-tab]'));
    var pages = Array.prototype.slice.call(host.querySelectorAll('.tabpage[data-page]'));
    if (!tabs.length) return null;
    var cur = null, seq = 0;

    function paintTabs(id) {
      for (var i = 0; i < tabs.length; i++) {
        var on = tabs[i].dataset.tab === id;
        tabs[i].classList.toggle('on', on);
        tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
        tabs[i].tabIndex = on ? 0 : -1;
      }
    }

    function reveal(id, animate, mySeq) {
      for (var i = 0; i < pages.length; i++) {
        var pg = pages[i], visible = pg.dataset.page === id;
        pg.hidden = !visible;
        pg.classList.remove('pw-swap-out');
        if (visible) {
          pg.classList.remove('pw-swap-in');
          if (animate) {
            void pg.offsetWidth;
            pg.classList.add('pw-swap-in');
            if (PW.settleSwapIn) PW.settleSwapIn(pg, function () {
              return !pg.hidden && (mySeq == null || mySeq === seq);
            });
          }
        }
      }
    }

    function show(id, animate) {
      var found = false, i;
      for (i = 0; i < tabs.length; i++) if (tabs[i].dataset.tab === id) found = true;
      if (!found) id = tabs[0].dataset.tab;
      cur = id;
      paintTabs(id);
      var my = ++seq;
      var old = null, target = null;
      for (i = 0; i < pages.length; i++) {
        if (!pages[i].hidden) old = pages[i];
        if (pages[i].dataset.page === id) target = pages[i];
      }
      if (!animate || PW.reducedMotion || !old || !target) {
        reveal(id, !!(animate && target), my);
        if (opt.onChange) opt.onChange(id, !!animate);
        return;
      }
      if (old === target) {
        reveal(id, true, my);
        if (opt.onChange) opt.onChange(id, true);
        return;
      }
      /* 同一屏换内容：先让旧面板压暗微收，再换入新面板从下方淡入（原型 setView 的口径） */
      old.classList.remove('pw-swap-in');
      old.classList.remove('pw-swap-out');
      void old.offsetWidth;
      old.classList.add('pw-swap-out');
      setTimeout(function () {
        if (my !== seq) return;
        reveal(id, true, my);
        if (opt.onChange) opt.onChange(id, true);
      }, 120);
    }

    tabs.forEach(function (t) {
      t.addEventListener('click', function () { show(t.dataset.tab, true); });
      t.addEventListener('keydown', function (e) {
        var idx = tabs.indexOf(t), next = -1;
        if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next < 0) return;
        e.preventDefault();
        tabs[next].focus();
        show(tabs[next].dataset.tab, true);
      });
    });

    var init = opt.initial;
    if (!init) {
      for (var j = 0; j < tabs.length; j++) {
        if (tabs[j].classList.contains('on')) { init = tabs[j].dataset.tab; break; }
      }
    }
    show(init || tabs[0].dataset.tab, false);
    return {
      show: show,
      current: function () { return cur; },
      tabs: tabs,
      pages: pages
    };
  };

  PW.workbench = function (root, opt) {
    root = resolve(root);
    if (!root) return null;
    opt = opt || {};
    var storeKey = 'hollow.layout.' + (opt.storageKey || 'workbench');
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem(storeKey) || '{}') || {}; } catch (e) { saved = {}; }
    function save() { try { localStorage.setItem(storeKey, JSON.stringify(saved)); } catch (e) { } }

    var sides = Array.prototype.slice.call(root.querySelectorAll('.pside'));
    var api = { sides: [] };

    function notify() {
      if (!opt.onChange) return;
      opt.onChange(api.sides.map(function (x) {
        return { id: x.id, width: x.st.w || x.defW, collapsed: !!x.st.min };
      }));
    }

    sides.forEach(function (side) {
      var id = side.dataset.pside || (side.classList.contains('left') ? 'left' : 'right');
      var grip = side.querySelector('.pside-grip');
      var toggle = side.querySelector('.pside-toggle');
      var defW = parseInt(side.dataset.width || '', 10) || 260;
      var minW = parseInt(side.dataset.min || '', 10) || 180;
      var maxW = parseInt(side.dataset.max || '', 10) || 560;
      if (!saved[id] || typeof saved[id] !== 'object') saved[id] = {};
      var st = saved[id];
      if (typeof st.w === 'number' && st.w > 0) st.w = clamp(st.w, minW, maxW);

      function setCollapsed(on, instant) {
        on = !!on;
        side.classList.toggle('collapsed', on);
        if (on) side.style.width = '';
        else side.style.width = clamp(st.w || defW, minW, maxW) + 'px';
        if (toggle) {
          toggle.setAttribute('aria-expanded', on ? 'false' : 'true');
          toggle.setAttribute('aria-label', on ? '展开侧栏' : '收起侧栏');
        }
        st.min = on;
        if (!instant) save();
        notify();
      }
      function setWidth(w, write) {
        w = clamp(w, minW, maxW);
        st.w = w;
        if (!side.classList.contains('collapsed')) side.style.width = w + 'px';
        if (write) save();
        notify();
      }

      if (st.w) side.style.width = st.w + 'px';
      else if (!st.min) side.style.width = clamp(defW, minW, maxW) + 'px';
      if (st.min) setCollapsed(true, true);
      else if (toggle) {
        toggle.setAttribute('aria-expanded', 'true');
        toggle.setAttribute('aria-label', '收起侧栏');
      }
      if (toggle) {
        toggle.addEventListener('click', function () {
          setCollapsed(!side.classList.contains('collapsed'));
        });
      }

      if (grip) {
        var dragging = false, startX = 0, startW = 0;
        var dir = side.classList.contains('right') ? -1 : 1;
        grip.setAttribute('title', '拖动调整宽度，双击复位');
        grip.addEventListener('pointerdown', function (e) {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          dragging = true;
          startX = e.clientX;
          startW = side.getBoundingClientRect().width || st.w || defW;
          side.classList.add('resizing');
          grip.classList.add('on');
          if (grip.setPointerCapture) {
            try { grip.setPointerCapture(e.pointerId); } catch (err) { }
          }
        });
        grip.addEventListener('pointermove', function (e) {
          if (!dragging) return;
          setWidth(startW + dir * (e.clientX - startX), false);
        });
        function endDrag() {
          if (!dragging) return;
          dragging = false;
          side.classList.remove('resizing');
          grip.classList.remove('on');
          save();
        }
        grip.addEventListener('pointerup', endDrag);
        grip.addEventListener('pointercancel', endDrag);
        grip.addEventListener('lostpointercapture', endDrag);
        grip.addEventListener('dblclick', function () { setWidth(defW, true); });
        grip.addEventListener('keydown', function (e) {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          var step = e.shiftKey ? 32 : 8;
          var cur = side.getBoundingClientRect().width || st.w || defW;
          var delta = (e.key === 'ArrowRight' ? 1 : -1) * dir * step;
          setWidth(cur + delta, true);
        });
      }

      api.sides.push({
        id: id, side: side, st: st, defW: defW,
        width: function () { return st.w || defW; },
        collapsed: function () { return !!st.min; },
        collapse: function (on) { setCollapsed(on); }
      });
    });

    api.sizes = function () {
      return api.sides.map(function (x) {
        return { id: x.id, width: x.width(), collapsed: x.collapsed() };
      });
    };
    notify();
    return api;
  };

  PW.drawer = function (opt) {
    opt = opt || {};
    var panel = resolve(opt.panel);
    var mask = resolve(opt.mask);
    if (!panel) return null;
    var lastFocus = null;

    function focusables(root) {
      return Array.prototype.filter.call(root.querySelectorAll(FOCUSABLE), function (el) {
        return el.tabIndex >= 0 && (el.offsetWidth || el.offsetHeight || el.getClientRects().length);
      });
    }
    function isOpen() { return !panel.hidden; }
    function open(trigger) {
      if (!isOpen()) {
        var ae = trigger || document.activeElement;
        if (ae && ae !== document.body && ae !== document.documentElement) lastFocus = ae;
      }
      panel.hidden = false;
      if (mask) mask.hidden = false;
      panel.tabIndex = -1;
      try { panel.focus({ preventScroll: true }); } catch (err) { panel.focus(); }
      document.addEventListener('keydown', onKey, true);
    }
    function close() {
      if (!isOpen()) return;
      panel.hidden = true;
      if (mask) mask.hidden = true;
      document.removeEventListener('keydown', onKey, true);
      if (panel.contains(document.activeElement) && document.activeElement.blur) document.activeElement.blur();
      if (lastFocus && document.contains(lastFocus)) {
        try { lastFocus.focus({ preventScroll: true }); } catch (err) { }
      }
      lastFocus = null;
    }
    function onKey(e) {
      if (!isOpen()) return;
      if (document.querySelector('.pw-alert')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
        return;
      }
      if (e.key !== 'Tab') return;
      var list = focusables(panel);
      if (!list.length) { e.preventDefault(); panel.focus({ preventScroll: true }); return; }
      var first = list[0], last = list[list.length - 1], cur = document.activeElement;
      if (e.shiftKey && (cur === first || cur === panel)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus(); }
    }

    if (mask) mask.addEventListener('click', close);
    var closers = panel.querySelectorAll('[data-drawer-close]');
    for (var i = 0; i < closers.length; i++) closers[i].addEventListener('click', close);
    return { open: open, close: close, isOpen: isOpen, panel: panel, mask: mask };
  };

  PW.menus = function (root) {
    root = root ? resolve(root) : document;
    if (!root) return null;
    var list = Array.prototype.slice.call(root.querySelectorAll('[data-more]'));

    function setOpen(m, on) {
      m.classList.toggle('on', !!on);
      var t = m.querySelector('button, [role="button"]');
      if (t) t.setAttribute('aria-expanded', on ? 'true' : 'false');
    }
    function closeAll(except) {
      list.forEach(function (m) {
        if (m !== except && m.classList.contains('on')) setOpen(m, false);
      });
    }
    list.forEach(function (m) {
      var t = m.querySelector('button, [role="button"]');
      if (!t) return;
      t.setAttribute('aria-haspopup', 'true');
      t.setAttribute('aria-expanded', m.classList.contains('on') ? 'true' : 'false');
      t.addEventListener('click', function (e) {
        e.stopPropagation();
        var on = !m.classList.contains('on');
        closeAll(m);
        setOpen(m, on);
      });
    });
    document.addEventListener('click', function (e) {
      list.forEach(function (m) {
        if (m.classList.contains('on') && !m.contains(e.target)) setOpen(m, false);
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeAll(null);
    });
    return { closeAll: function () { closeAll(null); } };
  };
})();
