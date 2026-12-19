/* hollow-boot.js —— hollow-app 的 Apple 平台引导层（所有页面共用）
 *
 * 负责三件事：
 *   1) 外观（自动/白天/黑夜）：默认 **auto = 跟随系统**；
 *      Apple 本身不鼓励 App 内做外观开关（HIG 口径「系统开了 Dark Mode 就不要在 App 里
 *      再问一遍」、HIG 口径「不要做 App 自己的外观切换开关」），但明确要求可切换，
 *      而且历史批次的教训是「任何依赖环境的效果必须从第一天就提供用户出口」
 *      ——所以做成：默认不打扰（auto），需要时显式退出。
 *   2) 无障碍出口：prefers-reduced-motion / reduced-transparency / contrast:more
 *      全部落到 <html> 属性上，CSS 侧负责具体降级。
 *   3) 运动引擎 PW.spring：Apple 的模型是 damping+response，不是 duration
 *      （历史批次：duration 在被打断时会产生速度断层，破坏可中断性）。
 *
 * 依赖：先加载 apple-tokens.css（本文件只写属性，不定义任何色值）。
 */
(function () {
  var html = document.documentElement;
  /* 首次进入程序：内容轻上浮接手，与启动层退场同一拍；同一窗口会话后续切页交给 View Transition */
  try {
    if (!window.sessionStorage.getItem('hollow.appSeen')) {
      html.classList.add('hollow-first');
      window.sessionStorage.setItem('hollow.appSeen', '1');
      var clearFirst = function () { html.classList.remove('hollow-first'); };
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { setTimeout(clearFirst, 650); });
      } else setTimeout(clearFirst, 650);
    }
  } catch (e) { }
  var mqDark = window.matchMedia('(prefers-color-scheme: dark)');
  var mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var mqTrans = window.matchMedia('(prefers-reduced-transparency: reduce)');
  var mqContrast = window.matchMedia('(prefers-contrast: more)');
  var STORE = 'hollow.appearance';                       // auto | light | dark
  /* 配色方案的记忆键与清单。'native' = 原生 iOS 档（html 不挂主题类）。
     主题 id 必须与 themes/*.css 里的 html.hollow-theme-<id> 逐字一致。 */
  var STORE_SCHEME = 'hollow.scheme';
  /* 方案清单的唯一来源是路由表（/assets/hollow-routes.js，先于本文件加载）。
     没加载路由表就只剩 native 一档：页面不崩，但配色切换不可用。 */
  var SCHEMES = (window.HollowRoutes && window.HollowRoutes.schemes)
    ? window.HollowRoutes.schemes.slice() : ['native'];

  function preference() {
    try { return window.localStorage.getItem(STORE) || 'auto'; } catch (e) { return 'auto'; }
  }
  /* 读配色方案：非法值一律回 native（没挂类 = 原生 iOS 档）。 */
  function schemeName() {
    try {
      var v = window.localStorage.getItem(STORE_SCHEME) || 'native';
      return SCHEMES.indexOf(v) >= 0 ? v : 'native';
    } catch (e) { return 'native'; }
  }
  /* 首屏以盘上那份为准（preload 注入 HollowHost.scheme，端口无关）。
     - 宿主给了合法值：盖写 localStorage 缓存，端口漂移换 origin 后那个空桶不会让配色重置。
     - 宿主没给（裸浏览器或从没写过 ui.json）但本地存过旧值：一次性回灌给宿主落盘。 */
  function bootScheme() {
    var hostV = (window.HollowHost && typeof window.HollowHost.scheme === 'string')
      ? window.HollowHost.scheme : null;
    if (hostV && SCHEMES.indexOf(hostV) >= 0) {
      try { window.localStorage.setItem(STORE_SCHEME, hostV); } catch (e) { }
      return;
    }
    if (hostV === null && window.HollowHost && window.HollowHost.invoke) {
      var legacy = null;
      try { legacy = window.localStorage.getItem(STORE_SCHEME); } catch (e) { }
      if (legacy && SCHEMES.indexOf(legacy) >= 0 && legacy !== 'native') {
        try {
          var p = window.HollowHost.invoke('setScheme', { scheme: legacy });
          if (p && p.catch) p.catch(function () { });
        } catch (e) { }
      }
    }
  }
  function resolved(mode) {
    return mode === 'auto' ? (mqDark.matches ? 'dark' : 'light') : mode;
  }

  /* 页面底色必须跟 --pw-canvas 的实际解析值走，否则手机顶栏与页面脱节。
     这里**不能写死十六进制**：历史批次的坑是写死 #000/#fff（旧 base 梯子的值），
     背景换成官方梯子之后切完档浏览器条还是纯黑/纯白，与页面判若两屏。
     改成量读根上的计算值；读不到才退回梯子常量（apple-tokens.css:179-188）。 */
  var CANVAS_FALLBACK = { dark: '#1c1c1e', light: '#f2f2f7' };

  function canvasColor(mode) {
    try {
      var v = getComputedStyle(html).getPropertyValue('--pw-canvas').trim();
      if (v && v !== ' ') return v;
    } catch (e) { /* 取不到就用常量 */ }
    return CANVAS_FALLBACK[mode] || CANVAS_FALLBACK.light;
  }

  function syncThemeColor(mode) {
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    var forced = preference() !== 'auto' || schemeName() !== 'native';
    if (!forced) {
      /* auto+原生 时按媒体查询分档——但主题切回原生时上一次调用
         可能已把两个 meta 收拢成一个，这里按原样恢复（常量与各页 head 写死的一致，
         也是 canvasColor 的兜底值）。 */
      var bare = 0;
      for (var k = 0; k < metas.length; k++) if (!metas[k].hasAttribute('media')) bare++;
      if (bare) {
        for (var m = metas.length - 1; m >= 0; m--) metas[m].remove();
        var mL = document.createElement('meta'), mD = document.createElement('meta');
        mL.name = 'theme-color'; mL.media = '(prefers-color-scheme: light)';
        mL.content = CANVAS_FALLBACK.light;
        mD.name = 'theme-color'; mD.media = '(prefers-color-scheme: dark)';
        mD.content = CANVAS_FALLBACK.dark;
        document.head.appendChild(mL); document.head.appendChild(mD);
      }
      return;
    }
    for (var i = 0; i < metas.length; i++) metas[i].removeAttribute('media');
    if (!metas.length) {
      var m = document.createElement('meta');
      m.name = 'theme-color';
      document.head.appendChild(m);
      metas = [m];
    }
    metas[0].content = canvasColor(mode);
    for (var j = 1; j < metas.length; j++) metas[j].remove();
  }

  /* 切档过渡（历史批次）：只在**真的换了档**的那 ~320ms 给 html 上 .theme-anim，
     让面板/卡片/菜单的底色与文字色淡入淡出而不是硬切（pw-base.css 4.6）。
     必须在写 data-apple-mode **之前**上类，否则颜色已经变了，过渡无从起算。 */
  var lastMode = null, lastScheme = null, animTimer = 0;

  function apply() {
    var mode = resolved(preference());
    var scheme = schemeName();
    var swapped = false;
    /* 方案切换走同一条 .theme-anim（320ms 淡变，pw-base.css 4.6）。
       动画类必须在改主题类**之前**上——颜色变了过渡才起算得到，与切档同一条坑；
       明暗档与方案同一次调用里只挂一次动画类，两个定时器互不重复。 */
    if (lastScheme != null && lastScheme !== scheme) {
      swapped = true;
      html.classList.add('theme-anim');
      if (animTimer) clearTimeout(animTimer);
      animTimer = setTimeout(function () { html.classList.remove('theme-anim'); animTimer = 0; }, 320);
    }
    lastScheme = scheme;
    for (var t = 0; t < SCHEMES.length; t++) {
      if (SCHEMES[t] !== 'native') {
        html.classList.toggle('hollow-theme-' + SCHEMES[t], SCHEMES[t] === scheme);
      }
    }
    if (lastMode && lastMode !== mode) {
      swapped = true;
      html.classList.add('theme-anim');
      if (animTimer) clearTimeout(animTimer);
      animTimer = setTimeout(function () { html.classList.remove('theme-anim'); animTimer = 0; }, 320);
    }
    lastMode = mode;
    html.setAttribute('data-apple-mode', mode);
    if (mqContrast.matches) html.setAttribute('data-apple-contrast', 'more');
    else html.removeAttribute('data-apple-contrast');
    if (mqTrans.matches) html.setAttribute('data-apple-transparency', 'reduced');
    else html.removeAttribute('data-apple-transparency');
    syncThemeColor(mode);
    PW.dark = mode === 'dark';
    PW.mode = mode;
    PW.appearance = preference();
    PW.scheme = scheme;
    PW.reducedMotion = mqMotion.matches;
    PW.reduceTransparency = mqTrans.matches;
    PW.increasedContrast = mqContrast.matches;
    var btns = document.querySelectorAll('[data-appearance-btn]');
    for (var i = 0; i < btns.length; i++) paintBtn(btns[i]);
    /* 真换了明暗档/配色方案才对外说一声（首帧不派）：拿 SVG 画图的页面
       （统计模式）颜色写在脚本里，不在 CSS 级联里，切完必须重画一遍才跟得上。 */
    if (swapped) {
      try {
        document.dispatchEvent(new CustomEvent('hollow-theme-change', { detail: { mode: mode, scheme: scheme } }));
      } catch (e) { /* 没有 CustomEvent 的浏览器：那一页不重绘而已 */ }
    }
  }

  var LABEL = { auto: '自动', light: '白天', dark: '黑夜' };
  var ICON = { auto: 'i-monitor', light: 'i-sun', dark: 'i-moon' };
  /* 循环顺序（历史批次立的规矩）：白天→黑夜→自动→白天。
     入口默认停在 auto，第一次点落在「白天」——这个顺序更符合直觉：先看到「变了」，再看到「跟着系统」。 */
  var NEXT = { light: 'dark', dark: 'auto', auto: 'light' };

  function paintBtn(btn) {
    var pref = preference();
    var ic = btn.querySelector('svg use');
    if (ic) ic.setAttribute('href', '#' + ICON[pref]);
    var lab = btn.querySelector('.ap-label');
    if (lab) lab.textContent = LABEL[pref];
    btn.setAttribute('aria-label', '外观：' + LABEL[pref] + '（当前' + LABEL[resolved(pref)] + '）');
    /* 提示写清循环关系：按钮内循环切换，不再弹菜单（历史批次的硬要求）。
       「自动 = 跟随系统」这句仍要留着（历史批次：说明放在位置上，不等用户点到才知道）。 */
    btn.title = '外观：' + LABEL[pref] + '（当前' + LABEL[resolved(pref)] + '）\n点一下切换：白天 → 黑夜 → 自动\n自动 = 跟随系统';
  }

  var PW = {
    dark: mqDark.matches,
    mode: mqDark.matches ? 'dark' : 'light',
    appearance: 'auto',
    scheme: 'native',
    reducedMotion: mqMotion.matches,
    reduceTransparency: mqTrans.matches,
    increasedContrast: mqContrast.matches,

    /* ---- 外观：三档，默认自动 ---- */
    setAppearance: function (v) {
      if (v !== 'auto' && v !== 'light' && v !== 'dark') v = 'auto';
      try { window.localStorage.setItem(STORE, v); } catch (e) { /* 隐私模式写不进就算了 */ }
      apply();
    },
    appearanceLabel: function (v) { return LABEL[v || preference()]; },

    /* ---- 配色方案----
     * 'native' = 原生 iOS 档；另十套官方主题包（themes/*.css）。
     * 记忆键 hollow.scheme；非法值回 native。切换动画复用 .theme-anim 320ms，
     * 在 apply() 里与明暗切换共用同一条 320ms 窗口。
     * ⚠ 当前值读 **PW.scheme 这个字符串字段**（apply() 每次同步），别把它当函数调
     *   ——上一版曾在这里同时放了一个 scheme() 方法，apply() 每次用字符串把它
     *   覆盖掉，设置页 paintScheme 一调就 TypeError，整个 boot 后半没挂上。 */
    schemeList: function () { return SCHEMES.slice(); },
    setScheme: function (v) {
      if (SCHEMES.indexOf(v) < 0) v = 'native';
      try { window.localStorage.setItem(STORE_SCHEME, v); } catch (e) { /* 同上 */ }
      // 落盘到宿主（端口无关的 ui.json）：本次会话立刻生效，下次开由 preload 首屏注入
      try {
        if (window.HollowHost && window.HollowHost.invoke) {
          var p = window.HollowHost.invoke('setScheme', { scheme: v });
          if (p && p.catch) p.catch(function () { });
        }
      } catch (e) { }
      apply();
    },

    /* 挂一个外观按钮到指定容器（三页共用，避免各写一套）。
       按历史批次 Norman 的可发现性批评：不用隐藏手势，按钮上带文字+图标，
       图标 weight 跟随相邻文字、20pt 图标包在 44pt 热区里（历史批次）。
       [历史批次立的规矩] 点击 = 在按钮内循环切档（白天→黑夜→自动），
       不再弹菜单选：三档就一个循环，弹菜单是把一步动作拆成两步。
       图标与文字由 paintBtn 随档位同步换，按钮本身就是读数。 */
    mountAppearance: function (host) {
      if (!host) return null;
      var b = document.createElement('button');
      /* 用带轨道的小按钮而不是 borderless：这一档是要紧的功能入口，
       * 只给蓝字会被当成状态文字（历史批次 Norman 的可发现性批评）；
       * 但不能拿 primary，全屏唯一主操作仍是「重新生成」（历史批次）。 */
      b.className = 'pbtn small';
      b.type = 'button';
      b.setAttribute('data-appearance-btn', '1');
      b.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-monitor"></use></svg>' +
        '<span class="ap-label">自动</span>';
      b.addEventListener('click', function () {
        PW.setAppearance(NEXT[preference()] || 'auto');
      });
      host.appendChild(b);
      paintBtn(b);
      return b;
    },
    /* openAppearanceMenu 已删（历史批次立的规矩）：外观改成按钮内循环后
       它没了调用者；三档弹菜单是把一步动作拆成两步。
       .pmenu 的样式仍留在 pw-components.css（其它下拉还在用）。 */

    /* ---- 运动：弹簧 ----
       预设语义（历史批次）：
         .smooth  bounce 0   临界阻尼，刚好不过冲 —— 内容切换、淡入淡出、列表重排，默认选它
         .snappy  bounce .2  轻微弹跳 —— 按钮、开关这类要"干脆"的反馈
         .bouncy  bounce .3  明显弹跳 —— 只给拖拽吸附/可玩场景，别用在常规导航
       时长档位 response=0.5s 取 [COMMUNITY] 实测；bounce 域 −1…1 [OFFICIAL]。
       Reduce Motion 时按 HIG 口径「收紧弹簧以减少弹跳」：bounce 归 0、response 缩短，
       而不是把反馈整条删掉（动效不能是唯一信息通道，历史批次）。 */
    SPRING: {
      smooth: { response: 0.5, bounce: 0 },
      snappy: { response: 0.5, bounce: 0.2 },
      bouncy: { response: 0.5, bounce: 0.3 },
      /* duration+bounce → 物理参数。**这是反解，不是 Apple 公布的公式**：
         用资料给的两个官方锚点双向校验过 ——
           T=.5,b=.3 → k=157.914 / c=17.593（官方 157.9 / 17.6，历史批次）
           k=100,c=10 → T=0.6283 / bounce=0.500（官方 .63 / .5，历史批次）
         误差量级 ≈0.014，止于官方值自身的舍入精度。 */
      toPhysical: function (duration, bounce) {
        var zeta = 1 - bounce;
        var omega = 2 * Math.PI / duration;
        return { stiffness: omega * omega, damping: 2 * zeta * omega };
      }
    },

    /* 一维弹簧。v 用当前速度续接 —— 这正是"可中断可重定向"的关键：
       中途改目标时把上一帧的位置与速度传进来重开，就不会有速度断层。

       ⚠ 带墙钟兜底：rAF 在后台标签页、被遮挡窗口、部分头显/投屏环境下
       会根本不再回调。上一版只靠 rAF，于是药丸的位移永远停在起点 ——
       而“选中态”全靠这颗药丸表达（.pseg 里的 .on 已不再刷背景），
       状态就会错报。历史批次的口径是“动效不能是唯一信息通道，
       不能砍掉反馈”，所以这里宁可“没动画也要到位”：
       超过 response+400ms 还没跑完（或一帧都没跑）就直接写到位。 */
    spring: function (opt) {
      var response = opt.response || 0.5;
      var bounce = opt.bounce == null ? 0 : opt.bounce;
      if (PW.reducedMotion) bounce = 0;              /* [OFFICIAL] 收紧弹跳，不是砍动画 */
      var ph = PW.SPRING.toPhysical(PW.reducedMotion ? Math.min(response, 0.2) : response, bounce);
      var k = ph.stiffness, c = ph.damping;
      var x = opt.from, v = opt.velocity || 0, target = opt.to;
      var raf = 0, last = 0, guard = 0, done = false;
      function finish(val) {
        if (done) return;
        done = true;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        if (guard) { clearTimeout(guard); guard = 0; }
        if (opt.onUpdate) opt.onUpdate(val, 0);
        if (opt.onEnd) opt.onEnd(val);
      }
      function step(ts) {
        if (done) return;
        if (!last) last = ts;
        /* dt 上限 1/30：标签页回来时那一大步不能当成真实时间积分 */
        var dt = Math.min(0.033, (ts - last) / 1000);
        last = ts;
        var a = k * (target - x) - c * v;
        v += a * dt;
        x += v * dt;
        if (opt.onUpdate) opt.onUpdate(x, v);
        if (Math.abs(target - x) < (opt.epsilon || 0.005) && Math.abs(v) < 0.01) {
          finish(target);
          return;
        }
        raf = requestAnimationFrame(step);
      }
      raf = requestAnimationFrame(step);
      guard = setTimeout(function () { finish(target); }, Math.max(140, response * 1000 + 400));
      return {
        stop: function () { if (raf) cancelAnimationFrame(raf); raf = 0; if (guard) { clearTimeout(guard); guard = 0; } },
        redirect: function (newTarget, curV) {      /* 中途改向：续接速度重开，不断层 */
          this.stop();
          /* 闭包里的 x / v 就是最后一帧的积分值，直接续接（这就是“可重定向”） */
          return PW.spring({
            from: x, to: newTarget, velocity: curV == null ? v : curV,
            response: response, bounce: bounce,
            onUpdate: opt.onUpdate, onEnd: opt.onEnd, epsilon: opt.epsilon
          });
        }
      };
    },

    /* ---- 分段控件的药丸（DM:471-474：选中不是“换个背景色”，是一块药丸滑过去）----
     * 位移用弹簧，不用写死 duration（历史批次）；Reduce Motion 时直接到位。
     * 两页共用，所以放在引导层而不是各页面脚本里。 */
    layoutPills: function (animate) {
      var segs = document.querySelectorAll('.pseg');
      for (var i = 0; i < segs.length; i++) {
        /* ⚠ 必须每个分段各开一层函数作用域：上一版把 seg/pill/on 全用 var 声明在
           这个 for 里，而弹簧的 onUpdate 是**延迟执行**的闭包，它读的是变量的当前值
           ——循环跑完时 pill 已经是最后一个分段的药丸，于是动画把位移写到了别的控件上，
           当前这个药丸永远停在原位（过滤器点了看不出选中的哪个）。
           这一行 var 改成 let，每轮迭代一个新绑定，闭包才拿得到自己那个 pill。 */
        let seg = segs[i], pill = seg.querySelector('.pill');
        if (!pill) continue;
        let on = seg.querySelector('.on');
        if (!on) { pill.style.opacity = '0'; continue; }
        /* 量四个数而不是两个：选项多到一行装不下时 .pseg 会换行（历史批次），
           只量 X 的话药丸会跨在两行上、并把“45 分钟”这种文字拆成两截。
           offsetTop 同样要减掉 clientTop（边框宽度），否则有边框的轨道会偏。 */
        let x = on.offsetLeft - seg.clientLeft, w = on.offsetWidth;
        let y = on.offsetTop - seg.clientTop, hh = on.offsetHeight;
        pill.style.opacity = '1';
        pill.style.width = w + 'px';
        pill.style.top = y + 'px';
        pill.style.height = hh + 'px';
        if (animate && !PW.reducedMotion && pill._x != null && Math.abs(pill._x - x) > 0.5) {
          if (pill._sp) pill._sp.stop();
          pill._sp = PW.spring({
            from: pill._x, to: x, response: 0.35, bounce: 0.2, epsilon: 0.4,
            onUpdate: function (v) { pill.style.transform = 'translateX(' + v.toFixed(2) + 'px)'; pill._x = v; },
            onEnd: function () { pill._sp = 0; }
          });
        } else {
          if (pill._sp) { pill._sp.stop(); pill._sp = 0; }
          pill.style.transform = 'translateX(' + x + 'px)'; pill._x = x;
        }
      }
    },

    /* ---- 「同一屏换一份内容」的入场收尾（历史批次）--------------
     * 内容区换完之后加 .pw-swap-in（@keyframes pwSwapIn，见 pw-components.css），
     * 动画自然播完才摘 class。
     * ⚠ 绝不能「rAF 两帧就摘」：那会把 .22s 的入场掐成 30ms，看上去仍是
     *   「瞬间切换」（上一版就是错在这里）。
     * ⚠ 也不能只靠 animationend：rAF 与动画事件在后台标签页 / 被遮挡窗口里都可能
     *   不回调（PW.spring 为同一个坑写过墙钟兜底），所以再加一条 600ms 的兜底。
     * isCurrent() 为假表示新一轮切换已接管，这时只摘自己的监听、不碰 class。
     * 两页共用，所以放在引导层而不是各页面脚本里。 */
    settleSwapIn: function (host, isCurrent) {
      var done = false;
      function clear() {
        if (done) return;
        done = true;
        host.removeEventListener('animationend', onEnd);
        if (!isCurrent || isCurrent()) host.classList.remove('pw-swap-in');
      }
      function onEnd(e) {
        if (e.target !== host || e.animationName !== 'pwSwapIn') return;
        clear();
      }
      host.addEventListener('animationend', onEnd);
      setTimeout(clear, 600);
    },

    /* ---- 每页起手：药丸定位 + 上次滚动位置 + 会话开场提示 ----
       平台层自带；样例层不再各写一份。opt.ready=true 时标 html 就绪
       （data-hollow-ready）给外部探针/自动化等入场结束。 */
    bootPage: function (opt) {
      opt = opt || {};
      try { if (PW.layoutPills) PW.layoutPills(false); } catch (e) { }
      if (PW.mem) {
        PW.mem.init({
          collect: opt.collect || function () {
            return { scroll: (document.querySelector('main') || {}).scrollTop || 0 };
          },
          apply: opt.apply || function (st) {
            if (st && st.scroll) PW.mem.setScroll('main', st.scroll);
          }
        });
        PW.mem.greet();
      }
      if (opt.ready) document.documentElement.dataset.hollowReady = '1';
    },

    /* [OFFICIAL] 手势滞后阈值 10pt：位移没超过这个数不算拖拽，别一碰就动 */
    HYSTERESIS: 10,
    /* [OFFICIAL] 双击意图判定窗口 0.5s */
    DOUBLE_TAP_MS: 500,
    /* [OFFICIAL] 触控目标：44 默认 / 28 绝对下限 */
    TAP: 44, TAP_MIN: 28
  };

  /* 浏览器真的会做跨文档转场（@view-transition，见 pw-components.css）时，
     页面自己那层“整屏淡入”（main / .layout 上的 pwPageIn）就多余了：
     两套淡入叠在一起，中间会“灰一下”。所以标记一下让 CSS 把页面自带的关掉。
     用 CSSViewTransitionRule 而不是 CSS.supports('view-transition-name')：后者从
     Chrome 111 就有（同文档转场），而@view-transition 的跨文档转场到 126 才落地，
     拿它判断会在 111–125 上误判成“支持”。 */
  try {
    if ("startViewTransition" in document && "CSSViewTransitionRule" in window) {
      html.classList.add("vt-ok");
    }
  } catch (e) { /* 不支持就当不支持，保留 pwPageIn 兜底 */ }

  /* ---- 点「当前分支」不再原地刷新（历史批次）--------------------------------
   * 两个分支是真页面，当前那一项的 href 指向它自己，点它就等于 location.reload()：
   * 页面闪一下、滚动位置回到顶部，而用户只是“又点了一下”。
   * 拦掉导航，给药丸一个很轻的亮度回弹表示“已经在这里了”（不新增任何颜色）。 */
  document.addEventListener("click", function (e) {
    var el = e.target;
    var a = el && el.closest ? el.closest(".branchnav .bn.on") : null;
    if (!a) return;
    e.preventDefault();
    var pill = a.parentElement ? a.parentElement.querySelector(".pill") : null;
    if (!pill || !pill.animate || PW.reducedMotion) return;
    pill.animate(
      [{ filter: "brightness(1)" }, { filter: "brightness(1.55)" }, { filter: "brightness(1)" }],
      { duration: 300, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
    );
  }, true);

  /* ---- 分支导航不再拿 href（历史批次立的规矩）------------------------------
   * 鼠标悬停时左下角弹「127.0.0.1:7788/gallery」那一排是浏览器的链接状态预览：
   * 它只在真 <a href> 上出现。本项目要的是独立程序的样子，所以 href 摘掉、
   * 地址改写在 data-nav 里，跳转由这一段接：点击/Enter/Space 都走 location.href。
   * 跨文档 View Transition 不会丢：@view-transition 的 navigation:auto 同样覆盖
   * 脚本发起的同源导航（规范如此，实测两页切换仍无白屏）。 */
  function navGo(a) {
    var to = a.getAttribute("data-nav");
    if (to) location.href = to;
    else if (a.getAttribute("href")) location.href = a.getAttribute("href");
  }
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest(".branchnav .bn[data-nav]") : null;
    if (!a || a.classList.contains("on")) return;      /* 当前项由上面那颗亮度回弹接手 */
    e.preventDefault();
    navGo(a);
  }, true);
  function navify() {
    var links = document.querySelectorAll(".branchnav .bn[data-nav]");
    for (var i = 0; i < links.length; i++) {
      (function (a) {
        if (a._navified) return;                        /* 函数体里用 return 守门，不是 continue */
        a._navified = 1;
        a.tabIndex = 0;                                 /* 没有 href 的 <a> 不可聚焦，键盘导航不能掉 */
        a.addEventListener("keydown", function (e) {
          if ((e.key === "Enter" || e.key === " ") && !a.classList.contains("on")) {
            e.preventDefault();
            navGo(a);
          }
        });
      })(links[i]);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", navify);
  else navify();
  PW.navify = navify;
  /* 药丸位置跟字号、宽度和换行强相关：窗口缩放、字体就绪后重新量一次（原型同款口径） */
  window.addEventListener("resize", function () {
    if (PW.layoutPills) PW.layoutPills(false);
  });
  if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
    document.fonts.ready.then(function () {
      if (PW.layoutPills) PW.layoutPills(false);
    });
  }

  /* ---- 通用跳页钮（历史批次立的规矩：设置入口）----------------------
   * 设置不是主分支导航里的一页，不能塞进 .branchnav；
   * 但同样不能拿 href（条 11：左下角不漏 127.0.0.1 地址）。所以开一个通用
   * [data-goto]：点击/Enter/Space 都走 location.href，与分支导航一套做法、不弹链接预览。 */
  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest ? e.target.closest("[data-goto]") : null;
    if (!el || el.classList.contains("on")) return;
    e.preventDefault();
    location.href = el.getAttribute("data-goto");
  }, true);
  function gotoify() {
    var els = document.querySelectorAll("[data-goto]");
    for (var i = 0; i < els.length; i++) {
      (function (el) {
        if (el._gotoified || el.tagName === "A") return;
        el._gotoified = 1;
        el.tabIndex = 0;
        el.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); location.href = el.getAttribute("data-goto"); }
        });
      })(els[i]);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", gotoify);
  else gotoify();

  /* ---- 一律不弹浏览器原生右键菜单（历史批次立的规矩）------------------
   * 对着程序空白区右键弹“为此页面创建 QR 代码 / 打印 / 检查…”那一排，是浏览器自己的菜单，
   * 它把“这是个网页”出卖得干净。独立程序不该有。全局捕获阶段 preventDefault；
   * 页面自己画的右键菜单先 preventDefault，就不会走到这条上。 */
  document.addEventListener("contextmenu", function (e) {
    e.preventDefault();
  });

  /* ---- 宿主能力：文档脚本阶段就交付，不等注入层 ----
     chrome/inject.js 跑在 did-finish-load，比页面自己的起手晚一步；preload 的
     HollowHost 在本文件第一行之前就位，所以宿主通道在这里建好。没有宿主的裸浏览器里
     HollowHost 不存在，一个通道都不建，页面照旧照常工作。inject 再调一次是幂等的。 */
  function handHostCaps() {
    var H = window.HollowHost;
    if (!H || typeof H.invoke !== 'function') return false;
    PW.isHost = true;
    PW.hostArt = !!H.art;
    /* 界面偏好：设置页的「背景动效」开关。宿主先写盘再现场挂/拆，回话以真实落盘值为准。 */
    PW.ui = {
      setArt: function (on) {
        return H.invoke('setArt', { on: !!on }).then(function (r) {
          if (r && r.ok !== false) PW.hostArt = !!(r && r.art);
          return r;
        });
      },
      setScheme: function (v) { return H.invoke('setScheme', { scheme: v }); }
    };
    PW.onPush = function (ch, fn) {
      if (typeof H.onPush !== 'function') return function () { };
      return H.onPush(ch, function (payload, c, at) { try { fn(payload, c, at); } catch (e) { } });
    };
    return true;
  }
  PW.handHostCaps = handHostCaps;
  handHostCaps();


  /* ---- 配色卡（设置 / 配色页那片色板）----
     11 套的官方 hex，id 与 SCHEMES 逐字对应；画的是每套自己的官方值（写 var(--sw-*)
     只能量到当前生效那一套，11 张会变同一张图）。原来住在样例层，真页依赖它就得搬进平台层。 */
  var SCHEME_UI = [
    { id: 'native', name: '原生',
      L: { canvas: '#F2F2F7', panel: '#FFFFFF', ink: '#000000', ink2: 'rgba(60,60,67,.60)',
           acc: '#007AFF', ok: '#34C759', warn: '#FF8D28', bad: '#FF3B30' },
      D: { canvas: '#1C1C1E', panel: '#2C2C2E', ink: '#FFFFFF', ink2: 'rgba(235,235,245,.60)',
           acc: '#0A84FF', ok: '#30D158', warn: '#FF9230', bad: '#FF453A' } },
    { id: 'everforest', name: '森林',
      L: { canvas: '#EFEBD4', panel: '#FDF6E3', ink: '#5C6A72', ink2: '#939F91',
           acc: '#3A94C5', ok: '#8DA101', warn: '#F57D26', bad: '#F85552' },
      D: { canvas: '#232A2E', panel: '#2D353B', ink: '#D3C6AA', ink2: '#859289',
           acc: '#7FBBB3', ok: '#A7C080', warn: '#E69875', bad: '#E67E80' } },
    { id: 'rosepine', name: '玫瑰木',
      L: { canvas: '#faf4ed', panel: '#fffaf3', ink: '#464261', ink2: '#797593',
           acc: '#286983', ok: '#286983', warn: '#ea9d34', bad: '#b4637a' },
      D: { canvas: '#232136', panel: '#2a273f', ink: '#e0def4', ink2: '#908caa',
           acc: '#3e8fb0', ok: '#3e8fb0', warn: '#f6c177', bad: '#eb6f92' } },
    { id: 'gruvbox', name: '炉火',
      L: { canvas: '#ebdbb2', panel: '#fbf1c7', ink: '#3c3836', ink2: '#7c6f64',
           acc: '#af3a03', ok: '#79740e', warn: '#b57614', bad: '#9d0006' },
      D: { canvas: '#1d2021', panel: '#282828', ink: '#ebdbb2', ink2: '#a89984',
           acc: '#fe8019', ok: '#b8bb26', warn: '#fabd2f', bad: '#fb4934' } },
    { id: 'ayu', name: '琥珀',
      L: { canvas: '#FAFAFA', panel: '#FFFFFF', ink: '#5C6773', ink2: '#828C99',
           acc: '#FF6A00', ok: '#86B300', warn: '#FF7733', bad: '#F07178' },
      D: { canvas: '#212733', panel: '#272D38', ink: '#D9D7CE', ink2: '#607080',
           acc: '#FFCC66', ok: '#BBE67E', warn: '#FFAE57', bad: '#F07178' } },
    { id: 'kanagawa', name: '浪墨',
      L: { canvas: '#dcd5ac', panel: '#f2ecbc', ink: '#545464', ink2: '#716e61',
           acc: '#4d699b', ok: '#6f894e', warn: '#e98a00', bad: '#c84053' },
      D: { canvas: '#181820', panel: '#1F1F28', ink: '#DCD7BA', ink2: '#C8C093',
           acc: '#7E9CD8', ok: '#98BB6C', warn: '#FF9E3B', bad: '#E82424' } },
    { id: 'claude', name: 'claude',
      L: { canvas: '#faf9f5', panel: '#efe9de', ink: '#141413', ink2: '#6c6a64',
           acc: '#d97757', ok: '#788c5d', warn: '#d4a017', bad: '#c64545' },
      D: { canvas: '#181715', panel: '#252320', ink: '#faf9f5', ink2: '#a09d96',
           acc: '#d97757', ok: '#5db872', warn: '#e8a55a', bad: '#c46686' } },
    { id: 'catppuccin', name: '暮紫',
      L: { canvas: '#e6e9ef', panel: '#eff1f5', ink: '#4c4f69', ink2: '#6c6f85',
           acc: '#1e66f5', ok: '#40a02b', warn: '#fe640b', bad: '#d20f39' },
      D: { canvas: '#181825', panel: '#1e1e2e', ink: '#cdd6f4', ink2: '#bac2de',
           acc: '#cba6f7', ok: '#a6e3a1', warn: '#fab387', bad: '#f38ba8' } },
    { id: 'nord', name: '极夜',
      L: { canvas: '#eceff4', panel: '#e5e9f0', ink: '#2e3440', ink2: '#434c5e',
           acc: '#5e81ac', ok: '#a3be8c', warn: '#d08770', bad: '#bf616a' },
      D: { canvas: '#2e3440', panel: '#3b4252', ink: '#eceff4', ink2: '#d8dee9',
           acc: '#88c0d0', ok: '#a3be8c', warn: '#d08770', bad: '#bf616a' } },
    { id: 'solarized', name: '青金',
      L: { canvas: '#eee8d5', panel: '#fdf6e3', ink: '#586e75', ink2: '#657b83',
           acc: '#6c71c4', ok: '#859900', warn: '#cb4b16', bad: '#dc322f' },
      D: { canvas: '#002b36', panel: '#073642', ink: '#839496', ink2: '#657b83',
           acc: '#268bd2', ok: '#859900', warn: '#cb4b16', bad: '#dc322f' } },
    { id: 'bamboo', name: 'bamboo',
      L: { canvas: '#fafae0', panel: '#eaead0', ink: '#3a4238', ink2: '#838781',
           acc: '#27850b', ok: '#188a9e', warn: '#df5926', bad: '#c72a3c' },
      D: { canvas: '#252623', panel: '#2f312c', ink: '#f1e9d2', ink2: '#838781',
           acc: '#8fb573', ok: '#70c2be', warn: '#ff9966', bad: '#e75a7c' } }
  ];
  PW.schemeCards = SCHEME_UI;

  function halfArt(p) {
    return '<span class="sa-bg" style="background:' + p.canvas + '">' +
      '<span class="sa-panel" style="background:' + p.panel + '">' +
      '<span class="sa-line" style="width:46%;top:4px;background:' + p.ink + '"></span>' +
      '<span class="sa-line" style="width:30%;top:10px;background:' + p.ink2 + '"></span>' +
      '<span class="sa-acc" style="background:' + p.acc + '"></span>' +
      '<span class="sa-dots"><i style="background:' + p.ok + '"></i>' +
      '<i style="background:' + p.warn + '"></i><i style="background:' + p.bad + '"></i></span>' +
      '</span></span>';
  }

  PW.mountSchemeGrid = function (grid, opt) {
    if (!grid) return function () { };
    opt = opt || {};
    SCHEME_UI.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'schemeopt';
      b.dataset.scheme = s.id;
      b.innerHTML = '<span class="scheme-art">' + halfArt(s.L) + halfArt(s.D) +
        '<span class="sa-chk"><svg class="ic" aria-hidden="true"><use href="#i-check"></use></svg></span>' +
        '</span><span class="scheme-name">' + s.name + '</span>';
      b.title = s.name + '：点击切换到这套配色（上白天 / 下黑夜预览；明暗照旧由外观按钮管）';
      b.setAttribute('aria-label', s.name);
      b.onclick = function () {
        if (PW.scheme === s.id) return;             /* 已经在这套上，点了不响 */
        PW.setScheme(s.id);
        paint();
        if (!opt.quiet) PW.toast('配色方案：' + s.name);
      };
      grid.appendChild(b);
    });
    function paint() {
      var cur = PW.scheme;
      var btns = grid.querySelectorAll('.schemeopt');
      for (var i = 0; i < btns.length; i++) {
        var on = btns[i].dataset.scheme === cur;
        btns[i].classList.toggle('on', on);
        btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    paint();
    document.addEventListener('hollow-theme-change', paint);
    return paint;
  };

  window.PW = PW;
  bootScheme();   // 首屏先从盘上那份把配色对齐（端口无关），再画
  apply();

  /* ---- 一律不弹浏览器自动填充 /「保存的信息」气泡（历史批次，你）----------
   * 这个程序不是网站。输入框聚焦时弹「保存的地址 / 自动填充」那种气泡、
   * 输完又问「要保存这条信息吗」，一眼就是浏览器。四条一起上：
   *  ① autocomplete/autocorrect/autocapitalize 全关；
   *  ② name 抹成 hollow-field（Chrome 靠 name 猜「姓名/地址/邮箱」）；
   *  ③ 主流密码管理器的忽略标记；
   *  ④ MutationObserver 盖住动态插入的输入框（抽屉/命名卡/选图器）。
   * 不监听 attributes 只监听 childList，不会自己触发自己。 */
  function noAutofill(root) {
    var list = (root || document).querySelectorAll ? (root || document).querySelectorAll('input, textarea') : [];
    for (var i = 0; i < list.length; i++) {
      var el = list[i], t = (el.type || '').toLowerCase();
      if (t === 'file' || t === 'range' || t === 'checkbox' || t === 'radio' || t === 'hidden') continue;
      el.setAttribute('autocomplete', 'off');
      el.setAttribute('autocorrect', 'off');
      el.setAttribute('autocapitalize', 'off');
      el.setAttribute('spellcheck', 'false');
      el.setAttribute('data-lpignore', 'true');
      el.setAttribute('data-1p-ignore', 'true');
      el.setAttribute('data-form-type', 'other');
      if (el.getAttribute('name') !== 'hollow-field') el.setAttribute('name', 'hollow-field');
    }
  }
  function scanAutofill() { noAutofill(document); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scanAutofill);
  else scanAutofill();
  if (window.MutationObserver) {
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) {
        var added = ms[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var n = added[j];
          if (n.nodeType !== 1) continue;
          if (n.matches && n.matches('input, textarea')) noAutofill(n.parentNode || document);
          else if (n.querySelectorAll) noAutofill(n);
        }
      }
      scheduleRanges();          /* 新建的滑条也得有进度 */
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  /* ---- 界面文字不许「划选」：把浏览器浮层的触发条件掐死（历史批次）----------
   * 症状：划选一段文字、鼠标一放，窗口上冒出一个小工具条（复制 / 搜索 /
   * Copilot）。那不是本程序画的，是 Edge/Chrome 内核自己的「迷你菜单」——
   * 网页脚本**关不掉**它，但可以不让它有机会出现：它只在「有文本选区」时触发。
   *
   * 所以两道闸：
   *   ① CSS（pw-base.css 4.7）：html,body 一律 user-select:none，只有输入控件放开；
   *   ② 本函数：万一某个角落（SVG 文字、被局部样式改回来的容器、浏览器自己的
   *      查找选中）还是选中了，只要选区不在输入控件里，就立刻清空。
   * 判断「在不在输入控件里」是必需的：textarea 里选中几个字是正常编辑，
   * 清了就没法替换/复制。anchorNode 可能是文本节点，所以先取父元素再 closest。
   * 不用 mouseup 单点监听：双击/三击/键盘 Shift 选择也走 selectionchange。 */
  function keepSelectionInFields() {
    var sel = window.getSelection && window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    var n = sel.anchorNode;
    var el = n && (n.nodeType === 1 ? n : n.parentNode);
    if (el && el.closest &&
        el.closest('input, textarea, select, [contenteditable="true"], [contenteditable="plaintext-only"]')) return;
    /* [历史批次] 不再拄一份“哪些容器可划选”的类名清单：user-select 本来就是继承属性，
       CSS（pw-base.css 4.7/4.8）说这块是 text，这里就放行——两处各拄一份必漏一份。 */
    try {
      if (el) {
        var cs = getComputedStyle(el);
        var us = cs.userSelect || cs.webkitUserSelect;
        if (us === 'text' || us === 'all' || us === 'auto') return;
      }
    } catch (e) { /* 拿不到计算样式就照旧清选区 */ }
    sel.removeAllRanges();
  }
  document.addEventListener('selectionchange', keepSelectionInFields);
  document.addEventListener('pointerup', function () {
    setTimeout(keepSelectionInFields, 0);       /* 某些版本 selectionchange 晚一拍 */
  }, true);

  /* ---- 滑条进度（.pw-range）：一条委托喂全站（历史批次）----------------
   * webkit 没有原生的“已走那一段”伪元素，进度只能喏 CSS 变量 --p。
   * 以前是各页自己写 rangeFill（首页两处、统计两处），新拖条忘了挂就永远是 0%
   * ——看起来像控件坏了。收到这里后，凡 input.pw-range 自动有进度，
   * 首屏、动态插入（抽屉/评价行/设置台）也一样。 */
  function paintRange(r) {
    var min = Number(r.min), max = Number(r.max), v = Number(r.value);
    if (!isFinite(min) || !isFinite(max) || max === min || !isFinite(v)) v = min;
    var pct = max === min ? 0 : (v - min) / (max - min) * 100;
    var s = Math.max(0, Math.min(100, pct)) + '%';
    r.style.setProperty('--p', s);
    /* .bare（凹槽与刻度尺画在外层节点上）的那两把：轨道是 input 的**兄弟**，
       拿不到 input 自己的内联变量，只能靠父级继承——所以同一份值也写给父元素，
       不然母本喂了 input，外面那根凹槽永远停在 0%（历史批次就是靠这条活的）。 */
    if (r.parentElement) r.parentElement.style.setProperty('--p', s);
  }
  function paintAllRanges() {
    var list = document.querySelectorAll('input.pw-range');
    for (var i = 0; i < list.length; i++) paintRange(list[i]);
  }
  PW.paintRanges = paintAllRanges;
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t && t.type === 'range' && t.classList && t.classList.contains('pw-range')) paintRange(t);
  }, true);
  var RANGE_PENDING = 0;
  function scheduleRanges() {
    if (RANGE_PENDING) return;
    RANGE_PENDING = 1;
    requestAnimationFrame(function () { RANGE_PENDING = 0; paintAllRanges(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paintAllRanges);
  else paintAllRanges();


  [mqDark, mqMotion, mqTrans, mqContrast].forEach(function (m) {
    if (m.addEventListener) m.addEventListener('change', apply);
    else if (m.addListener) m.addListener(apply);
  });
})();
