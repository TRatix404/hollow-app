/* ===== hollow-app · 统一提示层 =====
 *
 * 这个文件是全站**唯一**的「打断用户」出口。
 *
 * 为什么非要有它：页面里直接写 window.alert / confirm / prompt，
 * 浏览器把提示画成「127.0.0.1:端口 显示」那种系统栏——不是本程序的字体、不是本程序的
 * 颜色与圆角、没有任何过渡，也谈不上本地化。
 *
 * 所以这一层的每一条规格都有出处，写在用到处；查不到出处的值一律标 [WEB]（自己近似）。
 * 出处是 Apple Human Interface Guidelines（见 docs/02-design-system.md）：
 *   模态：一次只显示一个 alert、模态内部只允许一条路径
 *   渠道分工表 + 「撤销优于确认」+ 文案与按钮规则
 *   alert 材质 / 圆角 / ≤2 按钮 / 「成功不需要对话框」
 *   alert 里不放 ×（退出语义由按钮承担）
 *   入场 opacity+scale .95→1、出场只淡出、spring .5 bounce 0
 *   Esc / 焦点陷阱 / 滚动锁 / 焦点归还，四件缺一不可
 */
(function () {
  'use strict';
  var PW = window.PW;
  if (!PW) return;                    // hollow-boot.js 必须先加载（window.PW 在那儿建）

  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(s) {
    return (s == null ? '' : String(s)).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }

  /* ---- 队列：HIG 口径「you never want to display more than one alert at the same time」历史批次同一条。上一版每个提示各弹各的，两个 confirm 撞在一起时后面那个直接吞掉。 */
  var QUEUE = [];
  var CUR = null;
  var LAST_FOCUS = null;
  var SCROLL_LOCK = null;

  /* 遮罩与面板一一对应：不复用同一个 #pwScrim 节点，否则「上一个还在 340ms 的离场里、
     队列下一个已经把它抢过来当自己的遮罩」，到点会被上一张的定时器摘掉。 */
  function scrim() {
    var s = document.createElement('div');
    s.id = 'pwScrim';
    s.className = 'pw-scrim';
    /* 遮罩本体不接点击：alert 必须做一次决策才能走（HIG 口径「只有 Done 是反模式」讲的是
       要给出口，出口是按钮，不是「点外面就当作取消」）。 */
    document.body.appendChild(s);
    return s;
  }

  /* ---- 滚动锁（历史批次四件套之一）。RB AnnouncementModal 那版的简化等价物：
     存下 html/body 上的原值，关掉时逐个还原，不用 scrollTo（本程序滚的是内层容器）。 */
  function lockScroll() {
    if (SCROLL_LOCK) return;
    var h = document.documentElement, b = document.body;
    SCROLL_LOCK = { ho: h.style.overflow, bo: b.style.overflow, to: b.style.touchAction };
    h.style.overflow = 'hidden';
    b.style.overflow = 'hidden';
  }
  function unlockScroll() {
    if (!SCROLL_LOCK) return;
    document.documentElement.style.overflow = SCROLL_LOCK.ho;
    document.body.style.overflow = SCROLL_LOCK.bo;
    document.body.style.touchAction = SCROLL_LOCK.to;
    SCROLL_LOCK = null;
  }

  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),' +
    'select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  function focusables(root) {
    return Array.prototype.filter.call(root.querySelectorAll(FOCUSABLE), function (el) {
      return el.tabIndex >= 0 && (el.offsetWidth || el.offsetHeight || el.getClientRects().length);
    });
  }

  /* ---- 关闭：先播离场再摘元素。历史批次的 exit 只有 opacity（缩放只进不出）；离场比入场短一档的口径同历史批次
     （实证 animata/text/bottom-up-letters.tsx:14-38，exit ≈ enter 的 0.7 倍）。
     时长写在 pw-components.css 的 --pw-alert-out 上，这里只等它播完。 */
  function drop(node, sc) {
    if (!node || node.classList.contains('out')) return;
    node.classList.add('out');
    /* 遮罩摘 .on、面板留下 [data-open]：面板的打开态只写在
       `.pw-scrim.on .pw-alert[data-open]` 这一条里，遮罩一摘 .on 它就不再生效，
       面板于是回到 `.pw-alert` 基态（opacity 0 + 离场 transition）——
       两个元素走同一条离场，不需要额外的 `.out` 样式，也不会出现
       「遮罩淡了但面板还亮着」的半成品。 */
    if (sc) sc.classList.remove('on');
    setTimeout(function () {
      if (node.parentNode) node.remove();
      if (sc && sc.parentNode) sc.remove();
      /* 400 > 离场 transition 的 350ms（--pw-dur）：宁可元素多挂 50ms，
         也不能把动画截断（与本页菜单 dropMenu 留 290ms 同一个理由）。 */
    }, 400);
  }

  function onKey(ev) {
    if (!CUR) return;
    if (ev.key === 'Tab') {                       /* 焦点陷阱：历史批次 */
      var list = focusables(CUR.panel);
      if (!list.length) { ev.preventDefault(); CUR.panel.focus(); return; }
      var first = list[0], last = list[list.length - 1], cur = document.activeElement;
      if (ev.shiftKey && (cur === first || cur === CUR.panel)) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && cur === last) { ev.preventDefault(); first.focus(); }
      return;
    }
    /* Esc = 走「取消」那一条；纯告知型 alert 没有取消，Esc 就等于 OK。
       绝不因为 Esc 而什么都不做——历史批次：模态必须有退出路径。
       stopPropagation 是必须的：模态内部只允许一条路径（历史批次），而两页自己在
       document 上都挂了一个 Esc 处理（卡片页关抽屉、首页关右栏/解锁定）。
       不拦下来就是按一次 Esc 同时关掉对话框和背后的面板。 */
    if (ev.key === 'Escape') {
      ev.preventDefault(); ev.stopPropagation();
      CUR.pick(CUR.cancelKey || CUR.defaultKey);
    }
  }

  /* opt = {
       title, message,                  // 标题说问题，正文说补救（DM:492）
       kind: 'alert'|'confirm'|'prompt',
       value, placeholder, inputType,   // prompt 用
       ok: '确定', cancel: '取消',      // 按钮文字 1–2 词、用动词（历史批次）
       danger: false                    // 红只用于「用户并非主动选择」的破坏动作（历史批次）
     }
     返回 Promise：alert → resolve()；confirm → true/false；prompt → 字符串或 null */
  function open(opt, done) {
    QUEUE.push({ opt: opt, done: done });
    if (QUEUE.length === 1) next();
  }
  function next() {
    var job = QUEUE[0];
    if (!job) { CUR = null; return; }
    var opt = job.opt;
    /* 浮层与模态不成对：历史批次写的就是「popover 之上只允许 alert」——
       alert 一开，正挂着的按钮浮窗必须走，否则两个提示叠在同一块地方（本批浏览器实测到）。 */
    btHide();
    /* 焦点归还的锚点必须在动任何东西之前记：动完之后 activeElement 已经是面板了。 */
    if (!LAST_FOCUS) {
      var ae = document.activeElement;
      if (ae && ae !== document.body && ae !== document.documentElement) LAST_FOCUS = ae;
    }
    var s = scrim();

    var p = document.createElement('div');
    p.className = 'pw-alert';
    /* role：需要用户做决定的用 alertdialog（历史批次那份修法里就是这么定的） */
    p.setAttribute('role', 'alertdialog');
    p.setAttribute('aria-modal', 'true');
    p.tabIndex = -1;
    p.setAttribute('aria-labelledby', 'pwAlertTitle');

    var t = document.createElement('div');
    t.className = 'pw-alert-t'; t.id = 'pwAlertTitle';
    t.textContent = opt.title || '';
    p.appendChild(t);

    if (opt.message) {
      var m = document.createElement('div');
      m.className = 'pw-alert-m';
      m.innerHTML = String(opt.message).replace(/[&<>]/g, function (c) {
        return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c];
      }).replace(/\n/g, '<br>');                    // 只放文本与换行，不放进可执行标记
      p.appendChild(m);
      p.setAttribute('aria-describedby', 'pwAlertMsg');
      m.id = 'pwAlertMsg';
    }

    var field = null;
    if (opt.kind === 'prompt') {
      var wrap = document.createElement('div');
      wrap.className = 'pw-alert-f';
      field = document.createElement('input');
      field.type = opt.inputType || 'text';
      field.className = 'pfield';
      field.value = opt.value == null ? '' : String(opt.value);
      if (opt.placeholder) field.placeholder = opt.placeholder;
      wrap.appendChild(field);
      p.appendChild(wrap);
    }

    /* 按钮排布：DM:492「iOS ≤2 个动作」。HIG 口径「Cancel 放在开头/顶部，默认按钮放在
       末尾/堆叠底部，绝不让 Cancel 当默认」。所以堆叠顺序固定：取消在上、动作在下。 */
    var bs = document.createElement('div');
    bs.className = 'pw-alert-b';
    var cancelKey = null, defaultKey = 'ok';
    function mk(label, key, primary) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pbtn xl pw-alert-btn' + (primary ? ' primary' : '') +
        (primary && opt.danger ? ' danger filled' : '');
      b.textContent = label;
      b.addEventListener('click', function () { pick(key); });
      bs.appendChild(b);
      return b;
    }
    if (opt.kind !== 'alert') { mk(opt.cancel || '取消', 'cancel', false); cancelKey = 'cancel'; }
    var defBtn = mk(opt.ok || (opt.kind === 'alert' ? '好' : '确定'), 'ok', true);
    p.appendChild(bs);

    function pick(key) {
      if (!CUR || CUR.done) return;
      CUR.done = true;
      document.removeEventListener('keydown', onKey, true);
      unlockScroll();
      drop(p, s);
      var v;
      if (key === 'ok') v = opt.kind === 'prompt' ? (field ? field.value.trim() : '') : true;
      else v = opt.kind === 'prompt' ? null : false;
      if (opt.kind === 'alert') v = undefined;
      /* 焦点归还给打开它的那个控件（历史批次第四件），否则键盘用户被丢了位置 */
      if (LAST_FOCUS && document.contains(LAST_FOCUS)) LAST_FOCUS.focus({ preventScroll: true });
      LAST_FOCUS = null;
      QUEUE.shift();
      job.done(v);
      setTimeout(next, 0);                          // 队列里还有下一个：等这一张摘干净再上
    }
    CUR = { panel: p, pick: pick, cancelKey: cancelKey, defaultKey: defaultKey };

    lockScroll();
    document.addEventListener('keydown', onKey, true);
    s.appendChild(p);
    requestAnimationFrame(function () {
      /* 下一帧再挂 .on / [data-open]：同一帧里挂 class，浏览器只会看到最终态，
         入场就没有过程了（历史批次抓过的同一个坑）。
         ⚠ 但光「下一帧」仍不够（本批浏览器实测）：插元素与挂 class 落在同一个
         rendering opportunity 里时，浏览器拿不到「变更前样式」，transition 根本不启动，
         实测入场 opacity 从头到尾都是 1。void offsetWidth 强制读一次布局把它刷出来，
         这一步不是玄学：它就是 CSS transition 能开始的必要条件。
         prompt 直接把光标落到输入框——用户点这颗按钮的下一动作就是填字。 */
      void s.offsetWidth;
      s.classList.add('on');
      p.setAttribute('data-open', '1');
      if (field) { field.focus(); field.select(); }
      /* 先聚焦面板本体而不是第一个按钮，role=alertdialog 的名字才念得出来（历史批次） */
      else p.focus({ preventScroll: true });
    });
    if (field) {
      field.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); pick('ok'); }
      });
      /* 空字符串不算填完：给确定按钮一个禁用态，而不是等用户点完再弹一次「请输入名称」 */
      var sync = function () { defBtn.disabled = !field.value.trim(); };
      field.addEventListener('input', sync); sync();
    }
  }

  /* ---------- 对外 API ---------- */
  PW.alert = function (title, message, ok) {
    return new Promise(function (res) {
      open({ kind: 'alert', title: title, message: message, ok: ok || '好' },
        function () { res(); });
    });
  };
  PW.confirm = function (title, message, ok, extra) {
    var o = { kind: 'confirm', title: title, message: message, ok: ok || '确定', cancel: '取消' };
    if (extra) { if (extra.cancel) o.cancel = extra.cancel; if (extra.danger) o.danger = true; }
    return new Promise(function (res) { open(o, res); });
  };
  PW.prompt = function (title, message, value, ok) {
    return new Promise(function (res) {
      open({ kind: 'prompt', title: title, message: message, value: value, ok: ok || '好' }, res);
    });
  };

  /* ---- toast：唯一的「临时小信息」通道（历史批次的 popover 档，落到桌面浏览器上就是浮层提示）。
     DM:493-495「成功不需要对话框」= 成功只配一行会自己消失的字；
     HIG 口径「可撤销的动作不该弹确认」= 该用「做了 + 能撤销」替代确认的地方全走这里。 */
  PW.toast = function (msg, opt) {
    opt = opt || {};
    var t = $('#pwToast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'pwToast';
      t.className = 'pw-toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');        /* 历史批次 SwipeRow 的通道之一：文字播报 */
      document.body.appendChild(t);
    }
    /* 第一次建出来时同样有「同帧挂 class = 没动画」这个问题（上面刚说的），
       读一次 offsetWidth 把初始态（opacity 0）刷成「变更前样式」，淡入才真能播。 */
    void t.offsetWidth;
    t.classList.add('on');
    t.classList.toggle('err', !!opt.err);
    t.innerHTML = msg == null ? '' : String(msg);
    if (opt.action) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pbtn small';
      b.textContent = opt.action.label || '撤销';
      b.addEventListener('click', function () {     /* 历史批次的反例：两个按钮做同一件事 = 没有决策。
                                                       撤销按钮只负责撤销，关闭交给超时。 */
        PW.hideToast();
        opt.action.run();
      });
      t.appendChild(b);
    }
    clearTimeout(t._h);
    /* 会消失是这个通道的基本义务（历史批次的硬要求）。带动作的给 8s，纯提示给 4.2s；
       没有 opt.ms 时绝不留常驻不走的提示。 */
    var ms = opt.ms == null ? (opt.action ? 8000 : 4200) : opt.ms;
    if (ms > 0) t._h = setTimeout(PW.hideToast, ms);
    return t;
  };
  PW.hideToast = function () {
    var t = $('#pwToast');
    if (!t) return;
    clearTimeout(t._h);
    t.classList.remove('on');                        /* 离场同样要有过程（历史批次口径） */
  };

  /* ---------- 行内提示条（历史批次立的规矩「程序有记忆」）----------
     为什么不是 alert：历史批次官方原文 **"Avoid showing an alert when your app starts."**；
     而它要说又只是「我做了什么 / 你可以去哪儿」这种常规信息，历史批次明确禁止用 alert 提供资讯，
     Apple 给的正面例子就是 Mail 的**行内指示器**——所以这是「行内」那一档：不打断、能动手、会自己走。
     为什么不复用 toast：历史批次给这一档的口径是「一次一个、只带一句」，而开机这一条要放
     **两个动作**（历史批次：1–2 个按钮；「跳过去」与「不用了」是两个真决策），还得让人有时间读完再动手。
     位置仍贴 toast（底部中央）：同一个程序里「会走的浮层」只该有一套空间语言；
     两者同时出现时 toast 往上抬一档（见 pw-components.css 的 body.has-banner），不叠成一坨。
     z-index 296：低于遮罩（300）与 toast（310）——对话框开着时它必须让路（历史批次）。 */
  var BN = null, bnTimer = 0;
  function bnEl() {
    if (BN) return BN;
    BN = document.createElement('div');
    BN.id = 'pwBanner';
    BN.className = 'pw-banner';
    /* role=status + polite：它是「告知」不是「命令」，读屏不能抢现有语音（历史批次同一通道口径） */
    BN.setAttribute('role', 'status');
    BN.setAttribute('aria-live', 'polite');
    document.body.appendChild(BN);
    return BN;
  }
  PW.hideBanner = function () {
    clearTimeout(bnTimer);
    document.body.style.removeProperty('--pw-banner-h');
    if (!BN) return;
    BN.classList.remove('on');
    document.body.classList.remove('has-banner');
  };
  /* o = { title, text, actions:[{label, run, primary}], ms }；ms<=0 = 不自动走（默认 12s） */
  PW.banner = function (o) {
    o = o || {};
    var e = bnEl();
    e.innerHTML = '';
    var tx = document.createElement('div');
    tx.className = 'bb-txt';
    var h = document.createElement('b');
    h.className = 'bb-t';
    h.textContent = o.title || '';
    tx.appendChild(h);
    if (o.text) {
      var s = document.createElement('span');
      s.className = 'bb-s';
      s.textContent = o.text;
      tx.appendChild(s);
    }
    e.appendChild(tx);
    var acts = (o.actions || []).slice(0, 2);        /* DM:492：≤2 个动作，多一个就是没决策 */
    if (acts.length) {
      var bx = document.createElement('div');
      bx.className = 'bb-a';
      /* 历史批次：次要的放前面、默认按钮放末尾（横向排列时同一条规则落在右端） */
      acts.forEach(function (a) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'pbtn' + (a.primary ? ' primary' : '');
        b.textContent = a.label || '好';
        b.addEventListener('click', function () {
          PW.hideBanner();
          if (a.run) a.run();
        });
        bx.appendChild(b);
      });
      e.appendChild(bx);
    }
    void e.offsetWidth;                              /* 同一个 rendering opportunity 里加 class = 没动画 */
    e.classList.add('on');
    document.body.classList.add('has-banner');
    /* 条子多高就往上抬多高：窄屏会折行（文案长、按钮掉到第二行），
       写死一个 bottom 迟早与它叠在一起（实测固定抬到 86px 时两条正好压 3px） */
    document.body.style.setProperty('--pw-banner-h', e.offsetHeight + 'px');
    clearTimeout(bnTimer);
    /* 会消失仍是基本义务（历史批次的硬要求）：这一档给 12s，比 toast 长，因为它要人读完再决定 */
    var ms = o.ms == null ? 12000 : o.ms;
    if (ms > 0) bnTimer = setTimeout(PW.hideBanner, ms);
    return e;
  };
  document.addEventListener('keydown', function (ev) {
    /* Esc 是这一层的退出路径（历史批次：不能只留一条“等它自己走”的路） */
    if (ev.key === 'Escape' && BN && BN.classList.contains('on')) PW.hideBanner();
  }, true);

  /* ---------- 在资源管理器里选中一个文件 ----------
     只把路径写成一句话给用户看是不够的：那是把用户引到一个他必须自己去找的东西上。
     手机与纯浏览器里没有资源管理器：跳过，不要把提示写成一个做不到的动作。
     阈值与注入层里的 isPhone() 同一把尺子（innerWidth<=880），两边不能各定一个。
     Electron 宿主里走 HollowHost.invoke('revealPath')；没有宿主（普通浏览器打开）就返回 skipped。 */
  PW.canReveal = function () {
    return !!window.HollowHost && window.innerWidth > 880;
  };
  PW.revealExport = function (path) {
    if (!PW.canReveal()) return Promise.resolve({ ok: false, skipped: true });
    return window.HollowHost.invoke('revealPath', path || '').then(function (d) {
      return d || { ok: false, error: '宿主没回话' };
    }).catch(function (e) { return { ok: false, error: String((e && e.message) || e) }; });
  };
  /* ---------- 读数怎么说成人话（各页共用，避免同一件事三种措辞）---------- */
  PW.fmtBytes = function (n) {
    var v = Number(n || 0);
    if (v < 1024) return v + ' B';
    var u = ['KB', 'MB', 'GB', 'TB'], i = -1;
    do { v /= 1024; i++; } while (v >= 1024 && i < u.length - 1);
    return (v >= 100 ? Math.round(v) : v.toFixed(1)) + ' ' + u[i];
  };
  PW.fmtDur = function (s) {
    var v = Math.max(0, Math.round(Number(s || 0)));
    if (!v) return '';
    if (v < 60) return v + ' 秒';
    if (v < 3600) return Math.round(v / 60) + ' 分钟';
    return (v / 3600).toFixed(1) + ' 小时';
  };

  /* 把上面那个结果说成一句人话（三处导出共用，不各自编一套措辞） */
  PW.revealWords = function (d) {
    if (!d) return '';
    if (d.skipped) return '';
    if (d.error) return '资源管理器没打开：' + d.error;
    if (d.mode === 'select') return '已在资源管理器里选中它';
    if (d.mode === 'folder') return '已打开导出目录';
    return '';
  };

  /* 外观模式换档时，正开着的对话框不需要重画：全部颜色走 token，CSS 变量自己会跟着换。 */

  /* ---------- 拖文件进来（历史批次立的规矩）----------
     全站共用一份：谁需要接文件，谁调 PW.dropZone 传自己的 accept 与回调。
     只认从资源管理器拖进来的那一种（dataTransfer 里有 Files），页内自己拖卡不会触发。
     动画走与本层其它开合同一把尺子：进 .35s 减速、出 .25s 加速，visibility 带 delay。
     这一层 pointer-events:none——它是提示不是靶子，拖放目标始终是 document。 */
  var DV = null, dvDeep = 0, dvTimer = 0;
  function dvEl() {
    if (DV) return DV;
    DV = document.createElement('div');
    DV.id = 'pwDrop';
    DV.className = 'pw-drop';
    DV.setAttribute('role', 'status');
    DV.setAttribute('aria-live', 'polite');
    DV.innerHTML = '<div class="dvc"><svg class="ic" aria-hidden="true">' +
      '<use href="#i-inbox"></use></svg><b class="dvt">松手导入</b>' +
      '<span class="dvh"></span></div>';
    document.body.appendChild(DV);
    return DV;
  }
  function dvShow(text, hint) {
    var e = dvEl();
    e.querySelector('.dvt').textContent = text || '松手导入';
    e.querySelector('.dvh').textContent = hint || '';
    void e.offsetWidth;                              /* 同一个 rendering opportunity 里加 class = 没动画 */
    e.classList.add('on');
  }
  function dvHide() {
    dvDeep = 0;
    if (DV) DV.classList.remove('on');
  }
  PW.dropZone = function (opt) {
    opt = opt || {};
    var exts = opt.accept || [];
    var hit = function (name) {
      var n = String(name || '').toLowerCase();
      return !exts.length || exts.some(function (x) { return n.slice(-x.length) === x; });
    };
    function hasFiles(e) {
      var t = e.dataTransfer && e.dataTransfer.types;
      if (!t) return false;
      for (var i = 0; i < t.length; i++) if (t[i] === 'Files') return true;
      return false;
    }
    document.addEventListener('dragenter', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      clearTimeout(dvTimer);
      dvDeep++;
      dvShow(opt.label, opt.hint);
    });
    document.addEventListener('dragover', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!dvDeep) { dvDeep = 1; dvShow(opt.label, opt.hint); }
    });
    document.addEventListener('dragleave', function (e) {
      if (!hasFiles(e) || !dvDeep) return;
      dvDeep--;
      if (dvDeep > 0) return;
      /* 拖过子元素时也会发一次 dragleave：留 120ms 给紧跟的 dragenter，
         否则那一层会一闪一闪的。 */
      dvTimer = setTimeout(dvHide, 120);
    });
    document.addEventListener('drop', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      clearTimeout(dvTimer);
      dvHide();
      var all = Array.prototype.slice.call(e.dataTransfer.files || []);
      if (!all.length) return;
      var ok = all.filter(function (f) { return hit(f.name); });
      if (!ok.length) {
        PW.toast('这个文件收不了：只认 ' + (exts.join(' / ') || '文件'), { err: true });
        return;
      }
      opt.onFiles(ok, all.length - ok.length);
    });
  };

  /* ---------- 按钮浮窗（历史批次上收到共用层）----------
     原来这套引擎容易只长在某一个页面里，别的目标还是浏览器原生的 title 提示
     （系统字体、不跟白天/黑夜、也不是本程序的圆角）。
     「整个程序的提示都要统一」，所以把它放在所有页面共用的这一层。
     规则不变：悬停满 500ms 才弹（扫过不误弹）；移开 / 按下 / 滚动 / 改窗口 / Tab 走 / Esc
     全都会收（历史批次的硬要求）。收起同样有过程，靠 pw-components.css 里成对的 transition。 */
  var BT = null, btTimer = null, btNode = null;
  function btEl() {
    if (!BT) {
      BT = document.createElement('div');
      BT.id = 'pwBtip';
      BT.className = 'pw-btip';
      BT.setAttribute('role', 'tooltip');
      document.body.appendChild(BT);
    }
    return BT;
  }
  function btText(node) {
    /* 浏览器原生 title 必须扫到就摘：它比这一层晚几百毫秒自己会弹一个小黄框，
       两个提示同时冒 = 又回到「像网站」的样子（历史批次的硬要求）。
       上一版只在「没有 data-tip、只有 title」时才摘，于是同时写了两样的按钮
       （退出服务就是）一直还挂着原生提示。 */
    var ti = node.getAttribute('title');
    if (ti != null && ti.trim()) node.setAttribute('data-tip', ti);
    if (ti != null) node.removeAttribute('title');
    var t = node.getAttribute('data-tip');
    return t && t.trim() ? t : null;
  }
  function btShow(node) {
    var txt = btText(node);
    if (!txt) return;
    var el = btEl();
    /* 只当纯文本处理（与对话框正文同一口径）：允许 <b>/<strong>/<code>/<br> 这类
       现文案里已有的轻标记，其余尖括号先转义，不让 data-tip 变成注入口。 */
    el.innerHTML = String(txt).replace(/[<>]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c];
    }).replace(/&lt;(\/?(?:b|strong|code|em|br|span|div|p|ul|li|hr|i|u))[^&gt;]*&gt;/gi, '<$1>')
      .replace(/\n/g, '<br>');
    var r = node.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    var l = r.left, t = r.bottom + 6;
    if (l + w > window.innerWidth - 6) l = window.innerWidth - w - 6;
    if (l < 6) l = 6;
    if (t + h > window.innerHeight - 6) t = r.top - h - 6;      // 下面放不下就贴上面
    if (t < 6) t = 6;
    el.style.left = l + 'px'; el.style.top = t + 'px';
    el.classList.add('on');
  }
  function btHide() {
    if (btTimer) { clearTimeout(btTimer); btTimer = null; }
    btNode = null;
    if (BT) BT.classList.remove('on');
  }
  function btNodeOf(t) { return (t && t.closest) ? t.closest('[data-tip],[title]') : null; }
  /* 另一个临时层已经搭起来了：⋯ 菜单、自定义下拉、自绘的右键菜单、外观三档菜单。历史批次的口径是“临时小信息一次一个”，本批实测到：鼠标停在 ⋯ 上超过 500ms，
     浮窗会在菜单已经展开的情况下再盖一层，正好糊住第一项菜单动作。 */
  function surfaceUp() {
    return !!document.querySelector('.more.on, .psel.on, .pmenu, .menu');
  }
  function btConsider(node) {
    if (CUR || surfaceUp()) return;                          /* 模态/临时层开着就不再起新浮窗（历史批次） */
    if (!node || node === btNode) return;                 /* 同一颗不重计时的 */
    if (btTimer) clearTimeout(btTimer);
    btNode = node;
    btTimer = setTimeout(function () { if (btNode === node && !surfaceUp()) btShow(node); }, 500);
  }
  /* 捕获阶段监听：合成事件（自动化 hover 用的 dispatchEvent）通常 bubbles:false，
     冒泡监听收不到，捕获收得到；真人鼠标两种都走，行为不变 */
  document.addEventListener('mouseover', function (e) { btConsider(btNodeOf(e.target)); }, true);
  document.addEventListener('mousemove', function (e) { btConsider(btNodeOf(e.target)); }, true);
  document.addEventListener('mouseout', function (e) {
    if (!btNode) return;
    if (btNodeOf(e.target) !== btNode) return;             /* 离开的不是当前这颗，别动它的计时 */
    if (btNodeOf(e.relatedTarget) === btNode) return;      /* 还在同一颗内部挪 */
    btHide();
  }, true);
  document.addEventListener('focusin', function (e) { btConsider(btNodeOf(e.target)); }, true);
  document.addEventListener('focusout', function (e) { if (btNodeOf(e.target) === btNode) btHide(); }, true);
  document.addEventListener('mousedown', btHide);
  window.addEventListener('scroll', btHide, true);
  window.addEventListener('resize', btHide);
  PW.hideButtonTip = btHide;
})();
