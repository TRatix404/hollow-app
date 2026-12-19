/* ===== hollow-app · 程序记忆 =====
 *
 * 这一层管三件事，和页面内容无关，任何空壳页面都能直接用：
 *   1) 把本页的**界面形状**存进 localStorage（键 `hollow.ui.<页名>`）；
 *   2) 记一笔**最后动过哪一页**（`hollow.ui.last` = 页名 + 一句人话 + 时间）；
 *   3) 开机时说给你听：还是那一页 → 接上并公告；换了页 → 给一个能点过去的行内提示条。
 *
 * 存什么、不存什么（口径定死在这里，以后别随手加）：
 * · **存**界面形状：面板开合、视图、显示档位（角标/列数/区域宽/大小）、滚动位置。
 * · **不存**会改变数据或内容语义的输入：
 *     搜索词——开机第一眼「内容怎么少了一半」是最难查的那种假故障；
 *     表单正文——它们是内容，本来就该有自己的落盘通道。
 * · **不存**模态与浮层：编辑抽屉、「⋯」菜单。
 *     Apple 官方原文 **"Avoid showing an alert when your app starts."**；
 *     同口径：模态必须由用户的动作触发，不能自己冒出来。
 *
 * 提示渠道：这里用的是 **行内提示条 PW.banner**（本体在 pw-dialog.js），不是 alert——
 * Apple 明确禁止「用 alert 提供资讯」，给的正面例子就是 Mail 的行内指示器。
 * 行内条不打断、能动手、会自己走。
 *
 * 只在**新会话**说话（sessionStorage 里没打过标记）：同一次浏览里两页来回切，
 * 每次都播一遍「上次你在…」就是反面教材。状态照样恢复，只是不吭声。
 */
(function () {
  'use strict';
  var PW = window.PW;
  if (!PW) return;                        // hollow-boot.js 必须先加载（window.PW 在那儿建）

  var PFX = 'hollow.ui.';
  var K_LAST = PFX + 'last';
  var K_SESS = PFX + 'session';
  var URL_OF = {
    index: '/', gallery: '/gallery', motion: '/motion', themes: '/themes', blank: '/blank', settings: '/settings'
  };
  var NAME_OF = {
    index: '总览', gallery: '控件样例', motion: '动画样例', themes: '配色方案', blank: '空白页', settings: '设置'
  };
  var MERGE_MS = 400;                     // 合并写：拖滑条/连续滚动的中途不落的盘
  var STALE_MS = 14 * 864e5;              // 两周前的那一页已经不算「上次」，不该当现在推给用户
  var SCROLL_BUDGET = 1200;               // 滚动恢复的等待上限（逐帧重试到内容画完）

  /* 每页认自己的路径，认不出来的算总览页。
     ⚠ 顺序有讲究：都是“包含”判据，将来加同名片段的新页要往下加。 */
  function pageNow() {
    var p = location.pathname || '';
    if (/\/gallery/.test(p)) return 'gallery';
    if (/\/motion/.test(p)) return 'motion';
    if (/\/themes/.test(p)) return 'themes';
    if (/\/blank/.test(p)) return 'blank';
    if (/\/settings/.test(p)) return 'settings';
    return 'index';
  }

  function get(k) {
    try { var s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  function put(k, v) {
    /* 隐私模式 / 配额写满：记忆是锦上添花，绝不允许因为它抛错打断正常操作 */
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { }
  }
  function del(k) { try { localStorage.removeItem(k); } catch (e) { } }

  var C = { page: pageNow(), collect: null, label: null, apply: null, timer: 0, hooked: false, dead: false };

  function labelText() {
    if (C.label) { try { return String(C.label() || ''); } catch (e) { } }
    return NAME_OF[C.page] || C.page;
  }

  /* 一次写两把键：本页的形状 + 全局「上次在哪」。
     last 里存的是**当时那句话**（label），不是页名——这样另一页开机时能直接念出来，
     不必等到跳转过去以后才知道自己丢了什么。 */
  function saveNow() {
    C.timer = 0;
    /* 「从头开始」按下去以后这一页不再落盘：否则抹完记忆紧跟着一个 beforeunload
       又把刚恢复的那一份写回去，用户看到的是“按了没反应” */
    if (C.dead || !C.collect) return;
    var st = null;
    try { st = C.collect(); } catch (e) { return; }
    if (!st || typeof st !== 'object') return;
    st._at = Date.now();
    put(PFX + C.page, st);
    put(K_LAST, { page: C.page, label: labelText(), at: Date.now() });
  }
  function saveLater() {
    clearTimeout(C.timer);
    if (C.dead) return;
    C.timer = setTimeout(saveNow, MERGE_MS);
  }

  function hook() {
    if (C.hooked) return;
    C.hooked = true;
    /* 捕获阶段挂在 document 上，一页只此几行：页面自己的 handler 一律不碰，
       也就不用挨个按钮去补一句「记得存一下」（补一遍必漏一处，历史批次已经吃过一次）。 */
    ['click', 'change', 'input', 'keyup', 'pointerup', 'wheel'].forEach(function (t) {
      document.addEventListener(t, saveLater, true);
    });
    /* scroll 不冒泡，只能靠捕获；passive 声明只读不拦，别给滚动加同步开销。
       ⚠ 为什么不止 click/change/input：牌堆的环是滚轮与拖拽转的（bindRingInput），
       键盘也能转（onCardKey）——浏览器实测过只挂那三个时，转完一整圈 localStorage 里还是 pos:0。
       keyup 而不是 keydown：按一次存一次会把手指压在键盘上那段全写成一堆无效盘。 */
    document.addEventListener('scroll', saveLater, { capture: true, passive: true });
    window.addEventListener('beforeunload', saveNow);
    document.addEventListener('visibilitychange', function () {
      /* 手机上切后台随时可能被直接回收，beforeunload 不一定有机会跑 */
      if (document.visibilityState === 'hidden') saveNow();
    });
  }

  /* 新会话判据：sessionStorage 只在当前标签页这一串导航里活着，
     关掉标签再开就是空的——正好用来区分「启动程序」与「本次已经在用」。 */
  function freshSession() {
    try {
      if (sessionStorage.getItem(K_SESS)) return false;
      sessionStorage.setItem(K_SESS, '1');
      return true;
    } catch (e) { return true; }          // 读不到就当新会话：宁可多说一句，不要少说一句
  }

  function fmtAgo(t) {
    var d = Date.now() - (t || 0);
    if (d < 0 || isNaN(d)) return '刚刚';
    var m = Math.floor(d / 60000);
    if (d < 60000) return '刚刚';
    if (m < 60) return m + ' 分钟前';
    var h = Math.floor(m / 60);
    if (h < 24) return h + ' 小时前';
    var day = Math.floor(h / 24);
    if (day <= 7) return day + ' 天前';
    var dt = new Date(t);
    return (dt.getMonth() + 1) + ' 月 ' + dt.getDate() + ' 日';
  }

  PW.mem = {
    page: C.page,

    /* 页面在脚本末尾调一次：init 只装钩子，说话留给 boot 结束时那句 greet */
    init: function (o) {
      o = o || {};
      if (o.page) C.page = o.page;
      this.page = C.page;              /* 不让这个字段停在模块加载时量到的那一份 */
      if (o.collect) C.collect = o.collect;
      if (o.label) C.label = o.label;
      if (o.apply) C.apply = o.apply;
      hook();
    },

    self: function () { return get(PFX + C.page); },
    last: function () { return get(K_LAST); },
    ago: fmtAgo,
    nameOf: function (p) { return NAME_OF[p] || p; },
    saveNow: saveNow,
    later: saveLater,

    /* 「从头开始」：各页的形状（滚动位置等）与「上次在哪」一起抹掉，然后重开这一页。
       外观与配色方案不在此列——那是偏好，不是工作状态。
       重开而不是当场逆向复原——复原要做一套和 apply 对称的「恢复默认」，
       那一套每加一个可记忆项就得跟着改一次，迟早漏。 */
    forget: function () {
      C.dead = true;
      Object.keys(URL_OF).forEach(function (p) { del(PFX + p); });
      del(K_LAST);
    },

    /* 开机：先悄悄把形状接上（说不说话是后面的事），再决定要不要开口。
       applyFn 失败不影响提示——记忆坏一次不该把整页拖成空白。 */
    greet: function (applyFn) {
      var st = PW.mem.self();
      if (st && (applyFn || C.apply)) {
        try { (applyFn || C.apply)(st); } catch (e) { console.warn('[程序记忆] 恢复失败', e); }
      }
      if (!freshSession()) return;
      var last = PW.mem.last();
      if (!last || !last.at) return;
      if (Date.now() - last.at > STALE_MS) return;
      var ago = fmtAgo(last.at);
      var sub = (last.label || NAME_OF[last.page] || '') + '　·　' + ago;
      if (last.page === C.page) {
        PW.banner({
          title: '已接上上次的工作状态',
          text: sub,
          ms: 8000,
          actions: [
            { label: '从头开始', run: function () { PW.mem.forget(); location.reload(); } },
            { label: '继续', primary: true }
          ]
        });
      } else {
        /* 正文只给“在哪 + 多久以前”一句：标题已经把“上次你在哪个页”说完了，
           再补一句“这边也摆好了”就是累赘，而且会把那条撑成三行压住更多内容 */
        PW.banner({
          title: '上次你在' + (NAME_OF[last.page] || last.page),
          text: sub,
          ms: 14000,
          actions: [
            { label: '不用了' },
            { label: '跳过去', primary: true, run: function () { location.href = URL_OF[last.page] || '/'; } }
          ]
        });
      }
    },

    /* 滚动位置必须在**内容画完**之后设：画之前 scrollHeight 不够，浏览器会把
       scrollTop 夹回 0（写进去读出来还是 0，看着就像「没恢复」）。
       所以逐帧重试，直到真落到那个值，或者到预算上限——内容迟迟不来就别硬等。
       axis='x' 给横的那类容器（收藏柜是一条横柜，滚的是 scrollLeft）。 */
    setScroll: function (node, want, axis) {
      var e = typeof node === 'string' ? document.querySelector(node) : node;
      if (!e || !want) return;
      var x = axis === 'x';
      var t0 = Date.now();
      (function once() {
        if (x) e.scrollLeft = want; else e.scrollTop = want;
        var got = x ? e.scrollLeft : e.scrollTop;
        if (Math.abs(got - want) <= 1 || Date.now() - t0 > SCROLL_BUDGET) return;
        requestAnimationFrame(once);
      })();
    }
  };
})();
