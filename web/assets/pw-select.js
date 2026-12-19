/* ==========================================================================
 * pw-select.js —— 把 <select class="pselect"> 换成一套能画、能动的下拉（历史批次立的规矩）
 *
 * 为什么 appearance:none 不够：它只换掉**闭合态**那张脸。展开的那个列表是操作系统
 * 画的——Windows/Chrome 上永远是白底黑字加一条系统高亮，跟我们两套主题、平台语言、
 * 动效档位全都没关系，而且开合是瞬的。这就是「下拉栏没有做好（颜色，动画）」的根。
 *
 * 做法（关键约束：页内脚本一行都不改）：
 *   native select 留在 DOM 里当**唯一数据源**，只是视觉隐藏；
 *   旁边放一个同尺寸的 button 当触发器，再放一个 role=listbox 的浮层。
 *   .value / .options / .selectedIndex / onchange 全部照旧可用：
 *     · 读值：还是读那个 select；
 *     · 写值：给实例覆写 value / selectedIndex 的 setter，写完顺手重画标签；
 *     · 选项被 JS 重新填（#sampleSel 就是后端回来才填的）：MutationObserver 兜住。
 *
 * 键盘（拿掉原生控件最容易丢掉的就是这一段）：
 *   Enter/Space 开；开着的时侯 ↑↓ 移动、Home/End 首尾、Enter/Space 选中、
 *   Esc 关闭并把焦点还给触发器、直接打字做首字母跳转；Tab 关闭。
 *   焦点始终留在 button 上，用 aria-activedescendant 指向当前项（combobox 的标准做法），
 *   这样不需要管理浮层里的 tabindex。
 * ==========================================================================*/
(function (global) {
  'use strict';

  var CHEV = '<svg class="pcv" aria-hidden="true" viewBox="0 0 24 24" fill="none" ' +
             'stroke="currentColor" stroke-width="1.75" stroke-linecap="round" ' +
             'stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
  var CHK = '<svg class="pck" aria-hidden="true" viewBox="0 0 24 24" fill="none" ' +
            'stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
            'stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
  var W = [];
  var seq = 0;

  function optList(sel) {
    var out = [];
    for (var i = 0; i < sel.options.length; i++) {
      var o = sel.options[i];
      var og = (o.parentNode && o.parentNode.tagName === 'OPTGROUP') ? o.parentNode : null;
      out.push({
        i: i,
        value: o.value,
        text: (o.textContent || '').trim(),
        disabled: !!o.disabled,
        group: og ? (og.label || '') : ''
      });
    }
    return out;
  }

  function selectedIdx(sel) {
    var n = sel.selectedIndex;
    return n >= 0 ? n : 0;
  }

  function close(w) {
    if (!w.open) return;
    w.open = false;
    w.wrap.classList.remove('on');
    w.btn.setAttribute('aria-expanded', 'false');
    w.btn.removeAttribute('aria-activedescendant');
  }

  function closeAll(except) {
    for (var i = 0; i < W.length; i++) if (W[i] !== except) close(W[i]);
  }

  function paint(w) {
    var sel = w.sel, o = sel.options[selectedIdx(sel)];
    var txt = o ? (o.textContent || '').trim() : '';
    w.lab.textContent = txt;
    w.btn.disabled = !!sel.disabled;
    /* select 的 title 可能在建好之后被页面改写（例如解释「为什么点不开」），
       跟着 paint 走，不能只在 build 里搬一次。 */
    if (sel.title) w.btn.title = sel.title; else w.btn.removeAttribute('title');
    /* 历史批次：原来名字缺失时也会拼出「：难度：全部」这种开头带个冒号的标签
     * （读屏先念一个标点）。没有名字就只报当前值，两边都空就把属性摘掉。 */
    var nm = (sel.getAttribute('aria-label') || sel.title || '').trim();
    var al = nm ? (txt ? nm + '：' + txt : nm) : txt;
    if (al) w.btn.setAttribute('aria-label', al); else w.btn.removeAttribute('aria-label');
    if (w.open) fill(w);
  }

  /* 每次打开都从 select 现取一遍选项：#sampleSel 是异步填的，缓存必然过期 */
  function fill(w) {
    var list = w.list, items = optList(w.sel);
    list.innerHTML = '';
    var lastGroup = null;
    items.forEach(function (it) {
      if (it.group && it.group !== lastGroup) {
        lastGroup = it.group;
        var h = document.createElement('div');
        h.className = 'pog';
        h.textContent = it.group;
        list.appendChild(h);
      }
      var b = document.createElement('div');
      b.className = 'po';
      b.setAttribute('role', 'option');
      b.setAttribute('id', w.list.id + '-o' + it.i);
      b.dataset.i = String(it.i);
      /* 文字直接给行本身：.po 已经是 block + nowrap + overflow:hidden +
         text-overflow:ellipsis + text-align:left，再套一层 span 只会多一层
         裁切（上一版就是那层 span 让长选项在低分辨率下看着“从头被切”）。 */
      b.textContent = it.text;
      if (it.disabled) b.setAttribute('aria-disabled', 'true');
      if (it.i === selectedIdx(w.sel)) b.setAttribute('aria-selected', 'true');
      list.appendChild(b);
      if (it.group) lastGroup = it.group;
    });
    w.items = items;
    mark(w, w.act);
  }

  function mark(w, i) {
    var kids = w.list.children;
    for (var k = 0; k < kids.length; k++) {
      if (kids[k].classList.contains('po')) kids[k].classList.remove('act');
    }
    var el = w.list.querySelector('.po[data-i="' + i + '"]');
    if (el) {
      el.classList.add('act');
      /* 只纵对齐：scrollIntoView 会连横向一起滚，长选项会把整张表横向推进去半截，
         每行字都从左边被切掉（历史批次实测）。高度只算列表自己的。 */
      var top = el.offsetTop, bh = el.offsetHeight;
      if (top < w.list.scrollTop) w.list.scrollTop = top;
      else if (top + bh > w.list.scrollTop + w.list.clientHeight) {
        w.list.scrollTop = top + bh - w.list.clientHeight;
      }
      w.list.scrollLeft = 0;
      w.btn.setAttribute('aria-activedescendant', el.id);
    }
    w.act = i;
  }

  function move(w, delta) {
    var items = w.items || [];
    var i = w.act < 0 ? selectedIdx(w.sel) : w.act;
    for (var step = 0; step < items.length; step++) {
      i += delta;
      if (i < 0) i = 0;
      if (i >= items.length) i = items.length - 1;
      if (!items[i].disabled) break;
    }
    mark(w, i);
  }

  function jump(w, ch) {
    var items = w.items || [];
    var start = w.act < 0 ? selectedIdx(w.sel) : w.act;
    for (var k = 1; k <= items.length; k++) {
      var i = (start + k) % items.length;
      if ((items[i].text || '').charAt(0).toLowerCase() === ch) { mark(w, i); return; }
    }
  }

  function open(w) {
    if (w.open) return;
    closeAll(w);
    fill(w);
    w.open = true;
    w.wrap.classList.add('on');
    w.btn.setAttribute('aria-expanded', 'true');
    /* 下面量宽度时列表已经 .on：开合 transition 不带延迟，offsetWidth 当场就是定宽 */
    /* 下方放不下就朝上开：两页的顶栏与右栏都可能出现列表贴到窗口下缘 */
    var r = w.btn.getBoundingClientRect();
    var roomDown = global.innerHeight - r.bottom;
    var need = Math.min(w.list.scrollHeight || 268, 268) + 12;
    w.list.classList.toggle('up', roomDown < need && r.top > roomDown);
    /* 横向锚点只看触发器本身：触发器在窗口右半边就右对齐（right:0），
       否则左对齐（left:0）。不拿列表宽度去算落点——宽度跟着选项长短变
       （载入预设前后能差 170px），算出来的落点会在“用过一次之后”整张表横跳。
       左半边也可能放不下（长选项），那时再改成右对齐。 */
    var mid = (r.left + r.right) / 2;
    var right = mid > global.innerWidth / 2;
    if (!right) {
      var lw = w.list.offsetWidth || 0;
      if (lw && r.left + lw > global.innerWidth - 10) right = true;
    }
    w.list.classList.toggle('right', right);
    w.list.style.left = '';
    mark(w, selectedIdx(w.sel));
  }

  function choose(w, i) {
    var it = (w.items || [])[i];
    if (!it || it.disabled) return;
    setSelIndex(w, i);
    close(w);
    w.btn.focus();
  }

  /* 写回 native select 并补发 change：原生控件由用户改值时浏览器会发，
     我们程序化赋值就得自己发，否则页内 onchange 全部不响应。 */
  function setSelIndex(w, i) {
    var sel = w.sel;
    if (sel.selectedIndex === i) { paint(w); return; }
    sel.selectedIndex = i;
    try {
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      sel.dispatchEvent(new Event('input', { bubbles: true }));
    } catch (e) { /* 老浏览器没有 Event 构造器：那就没有监听者，忽略 */ }
    paint(w);
  }

  function build(sel) {
    if (sel.__psel) return sel.__psel;
    var host = sel.parentNode;
    if (!host) return null;
    var wrap = document.createElement('span');
    wrap.className = 'psel';
    /* select 上常写着 style="width:88px"：宽度归外层，按钮才能填满并跟着变 */
    if (sel.style.width) { wrap.style.width = sel.style.width; sel.style.width = ''; }
    if (sel.style.maxWidth) { wrap.style.maxWidth = sel.style.maxWidth; sel.style.maxWidth = ''; }
    host.insertBefore(wrap, sel);
    sel.classList.add('pnative');
    /* 视觉隐藏不等于从无障碍树移掉：opacity:0 + clip-path 的原生 select 仍然会被
       读屏报一遍（实测快照里多出一个 combobox 带着 option 子节点）。真正的控件
       是旁边那颗 button，所以这里把 select 从 a11y 树与 tab 序里拿掉；
       aria-hidden 只能配不上焦：pointer-events:none 已在 CSS 里，再加 tabindex=-1。 */
    sel.setAttribute('aria-hidden', 'true');
    sel.tabIndex = -1;
    wrap.appendChild(sel);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pselect';
    btn.setAttribute('role', 'combobox');
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    var lab = document.createElement('span');
    lab.className = 'pv';
    btn.appendChild(lab);
    btn.insertAdjacentHTML('beforeend', CHEV);
    wrap.appendChild(btn);

    var list = document.createElement('div');
    list.className = 'psel-list';
    list.id = 'psel-list-' + (++seq);
    list.setAttribute('role', 'listbox');
    wrap.appendChild(list);
    btn.setAttribute('aria-controls', list.id);

    var w = { sel: sel, btn: btn, lab: lab, list: list, wrap: wrap,
              act: -1, open: false, items: [] };
    sel.__psel = w;
    W.push(w);

    /* JS 里 sel.value = 'x' 不会触发任何事件，标签就会停在旧值上。
       给这个实例覆写 value / selectedIndex 两个 setter，写完顺手重画。 */
    ['value', 'selectedIndex'].forEach(function (k) {
      var d = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, k);
      if (!d || !d.set) return;
      try {
        Object.defineProperty(sel, k, {
          configurable: true,
          get: function () { return d.get.call(sel); },
          set: function (v) { d.set.call(sel, v); paint(w); }
        });
      } catch (e) { /* 拿不到描述符就退回 MutationObserver 之外的手动 sync */ }
    });

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (w.open) close(w); else { open(w); btn.focus(); }
    });
    btn.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowDown' || k === 'ArrowUp') {
        e.preventDefault();
        if (!w.open) { open(w); return; }
        move(w, k === 'ArrowDown' ? 1 : -1);
      } else if (k === 'Home' || k === 'End') {
        if (!w.open) return;
        e.preventDefault();
        var items = w.items || [];
        mark(w, k === 'Home' ? 0 : items.length - 1);
      } else if (k === 'Enter' || k === ' ' || k === 'Spacebar') {
        e.preventDefault();
        if (!w.open) open(w); else choose(w, w.act);
      } else if (k === 'Escape') {
        if (w.open) { e.preventDefault(); close(w); }
      } else if (k === 'Tab') {
        close(w);
      } else if (w.open && k && k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        jump(w, k.toLowerCase());
      }
    });
    list.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('.po') : null;
      if (!t) return;
      e.stopPropagation();
      choose(w, Number(t.dataset.i));
    });
    list.addEventListener('mousemove', function (e) {
      var t = e.target.closest ? e.target.closest('.po') : null;
      if (t && !t.classList.contains('act')) mark(w, Number(t.dataset.i));
    });

    /* 选项被 JS 重填（#sampleSel 就是后端回来才填的）时跟着重画 */
    if (global.MutationObserver) {
      w.mo = new MutationObserver(function () { paint(w); });
      w.mo.observe(sel, {
        childList: true, subtree: true, attributes: true,
        attributeFilter: ['disabled', 'selected']
      });
    }
    paint(w);
    return w;
  }

  /* W 里只该装着还活在页面上的实例。宿主重画了一批 select（比如「规则编辑器」
     抽屉就是每次打开重建整列行），上一代的 wrap 已经从文档里摘了，但 W、事件、
     MutationObserver 还挂着：不扫就会越攒越多，而 document 上一次点击都要遍历它们一遍。 */
  function prune() {
    for (var i = W.length - 1; i >= 0; i--) {
      var w = W[i];
      if (w.wrap && w.wrap.isConnected) continue;
      if (w.mo) { try { w.mo.disconnect(); } catch (e) { /* 断不掉就随它去，不能因此停止清账 */ } }
      W.splice(i, 1);
    }
  }

  function upgradeAll(root) {
    prune();
    var sels = (root || document).querySelectorAll('select.pselect:not(.pnative)');
    for (var i = 0; i < sels.length; i++) build(sels[i]);
  }

  document.addEventListener('click', function () { closeAll(null); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeAll(null);
  });

  global.PWsel = {
    upgradeAll: upgradeAll,
    /* 后端/脚本直接改了 select 而没走 value setter 时，手动同步一次外观 */
    sync: function (sel) {
      if (sel && sel.__psel) paint(sel.__psel);
      else upgradeAll();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { upgradeAll(); });
  } else {
    upgradeAll();
  }
})(window);
