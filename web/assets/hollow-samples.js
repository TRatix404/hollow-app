/* ===== hollow-app / web/assets/hollow-samples.js =====
 * 样例页共用的小手：配色卡、角色对比度表、动效重播、提示层演示。
 *
 * 这一层的定位是「可删的参考实现」：新写页面时照着抄，抄完就可以整个文件删掉，
 * 页面仍能工作。真正要留下的是 PW.*（提示层/外观/弹簧）与 hollow-pages.css 的版式。
 *
 * 依赖顺序：hollow-boot.js（建 window.PW）→ pw-select → pw-dialog → 本文件。
 */
(function () {
  'use strict';
  var PW = window.PW;
  if (!PW) return;

  var HB = window.Hollow = window.Hollow || {};

  function $(s, r) { return (r || document).querySelector(s); }
  HB.$ = $;

  /* ---------- 11 套配色的官方 hex（明/暗两档）----------
     ⚠ 这里必须是「这一套自己的官方值」，不能写 var(--sw-*)：CSS 变量只解析当前
     生效的那一套，色卡会变成 11 张一模一样的图。溯源同 web/assets/themes/theme-*.css
     文件头，全部 [OFFICIAL]。 */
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
  HB.SCHEMES = SCHEME_UI;

  /* ---------- 颜色数学：WCAG 相对亮度与对比度 ----------
     规范页的「这一格过不过 4.5:1」全靠当场算，不写死结论——写死的数字会在下一次
     改配色时变成假话。alpha（rgba 的 ink2）先按给定底色压成实色再算。 */
  function parseCol(s) {
    s = String(s || '').trim();
    if (s[0] === '#') {
      var h = s.slice(1);
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      if (h.length < 6) return null;
      return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16),
               b: parseInt(h.slice(4, 6), 16), a: h.length >= 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
    }
    var m = /^rgba?\(([^)]+)\)$/.exec(s);
    if (!m) return parseSpaceCol(s);
    var p = m[1].replace(/\//g, ' ').replace(/,/g, ' ').trim().split(/\s+/).map(parseFloat);
    if (p.length < 3 || p.some(isNaN)) return null;
    var a = p.length >= 4 ? p[3] : 1;
    if (a > 1) a = a / 255;
    return { r: p[0], g: p[1], b: p[2], a: a };
  }
  /* 现代色彩语法：Chromium 对 color-mix() 与广色域值的 computed style 返回的是
     color(srgb .66 .36 .10 / .5) 这类字符串，上面那条正则吃不下——而本仓库的 token
     恰恰大量走 color-mix()，返回 null 就等于「这一档没测」，比测出来一个难看的数更坏。
     display-p3 走 3×3 矩阵转回 sRGB；其余色彩空间按 sRGB 近似（误差只在饱和红蓝上出现）。 */
  var P3_SDRGB = [.8225, .1776, -.0,
                  .0332, .9669, 0,
                  -.0171, .0724, 1.0332];
  function lin(v) { return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }
  function unlin(v) { return v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055; }
  function parseSpaceCol(s) {
    var m = /^color\(\s*([a-z0-9-]+)\s+([^)]+)\)$/i.exec(s);
    if (!m) return null;
    var sp = m[1].toLowerCase();
    var p = m[2].replace(/\//g, ' ').replace(/,/g, ' ').trim().split(/\s+/).map(parseFloat);
    if (p.length < 3 || p.some(isNaN)) return null;
    var a = p.length >= 4 ? p[3] : 1;
    var r = p[0], g = p[1], b = p[2];
    if (sp === 'display-p3') {
      var L = [lin(r), lin(g), lin(b)];
      r = P3_SDRGB[0] * L[0] + P3_SDRGB[1] * L[1] + P3_SDRGB[2] * L[2];
      g = P3_SDRGB[3] * L[0] + P3_SDRGB[4] * L[1] + P3_SDRGB[5] * L[2];
      b = P3_SDRGB[6] * L[0] + P3_SDRGB[7] * L[1] + P3_SDRGB[8] * L[2];
      r = unlin(r); g = unlin(g); b = unlin(b);
    }
    return { r: r * 255, g: g * 255, b: b * 255, a: a };
  }
  HB.parseCol = parseCol;
  function flatten(fg, bg) {
    if (!bg || fg.a >= 1) return fg;
    var a = fg.a;
    return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
  }
  function lum(c) {
    function f(v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }
    return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b);
  }
  function contrast(fg, bg) {
    var a = lum(flatten(fg, bg)), b = lum(flatten(bg, null));
    var hi = Math.max(a, b), lo = Math.min(a, b);
    return (hi + .05) / (lo + .05);
  }
  HB.contrast = contrast;
  HB.fmt = function (v) { return (Math.round(v * 100) / 100).toFixed(2) + ':1'; };
  HB.verdict = function (v, big) {          // 小字 4.5 / 大字（≥24px 或 ≥18.66px 粗体）3.0
    var need = big ? 3 : 4.5;
    return v >= need ? 'ok' : (v >= need - 1 ? 'warn' : 'bad');
  };

  /* 当前档实测：拿一块探针把 var(--pw-*) 算成真实 rgb，再两两算对比。
     为什么用探针：computed style 对 color-mix()/现代色彩函数可能返回非 rgb 字符串。 */
  var probe = null;
  /* scope 不是可有可无的修饰：27-contrast 的补丁把 --pw-* 重定义在 .card/.well/.pw-btip 这些
     信息面作用域里，而自定义属性在**声明处**参与替换——探针挂在 body 上量到的是没打补丁的裸值，
     数字会齐齐低一档，看着像方案崩了。所以量「字压在卡上」就得把探针放进卡里。 */
  function resolved(varName, scope) {
    if (!probe) {
      probe = document.createElement('div');
      probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText = 'position:fixed;left:-6px;top:-6px;width:1px;height:1px;' +
        'pointer-events:none;visibility:hidden;transition:none;animation:none';
      /* 后两条不是保险丝，是必须：pw-base.css 的 `html.theme-anim *` 在切配色那 320ms 里
         给全站元素挂上 background-color 过渡，探针也在其中。不掐掉的话每次写
         `var(--pw-x)` 再读 computed，拿到的是**上一帧的色**——梯子整片同色、
         color-mix 那些行被读成透明而显示「未定义」。数字没错，量法被动画骗了。 */
      document.body.appendChild(probe);
    }
    var host = !scope ? null : (scope.nodeType === 1 ? scope : document.querySelector(scope));
    var want = host || document.body;
    /* token 在这个作用域里没定义时，var() 让声明整体作废，探针拿到的是 transparent，
       而透明色算对比度正好得出 1.0:1——看着像配色崩了，其实是根本没测到。先问一句。 */
    if (!getComputedStyle(want).getPropertyValue(varName).trim()) return null;
    if (probe.parentElement !== want) want.appendChild(probe);
    probe.style.backgroundColor = '';
    probe.style.backgroundColor = 'var(' + varName + ')';
    var c = parseCol(getComputedStyle(probe).backgroundColor);
    return c && c.a > 0 ? c : null;
  }
  HB.resolved = resolved;

  /* ---------- 配色卡（点一下就换整套配色，记忆键 hollow.scheme）---------- */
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
  HB.mountSchemeGrid = function (grid, opt) {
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

  /* rgb → #rrggbb：探针给的是 rgb()，色卡与读数表要的是 hex */
  HB.hex = function (c) {
    function t(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }
    return '#' + t(c.r) + t(c.g) + t(c.b);
  };

  /* ---------- 角色表：把当前生效的 --pw-* 实测出来并判对比度 ---------- */
  /* at: 'canvas' 的这一行量的是**页面底**上的正文——字色要在 body 上读，卡片里的补丁够不着它，
     把探针塞进卡里量「卡里的字压画布」是自欺：那格根本不存在。其余行都在信息面里量。 */
  var ROLES = [
    { v: '--pw-ink', against: '--pw-canvas', label: '正文 / 画布', big: false, at: 'canvas' },
    { v: '--pw-ink', against: '--pw-panel', label: '正文 / 卡面', big: false },
    { v: '--pw-ink-2', against: '--pw-panel', label: '次级字 / 卡面', big: false },
    { v: '--pw-ink-3', against: '--pw-panel', label: '三级字 / 卡面', big: true },
    { v: '--pw-tx-accent', against: '--pw-panel', label: '功能字·强调', big: false },
    { v: '--pw-tx-success', against: '--pw-panel', label: '功能字·成功', big: false },
    { v: '--pw-tx-warning', against: '--pw-panel', label: '功能字·警示', big: false },
    { v: '--pw-tx-danger', against: '--pw-panel', label: '功能字·破坏', big: false },
    { v: '--pw-tx-code', against: '--pw-panel', label: '功能字·代码', big: false },
    { v: '--pw-on-accent', against: '--pw-accent', label: '主按钮上的字', big: false }
  ];
  HB.mountRoleTable = function (host) {
    if (!host) return function () { };
    /* 量在信息面里，不是量在 html 上：27-contrast 的补丁就作用在 .card/.well/.pw-btip 这一层，
       探针挂到 body 上量的是没打补丁的裸值，表就变成「全是红」的假警报。 */
    var scope = (host.closest && host.closest('.card, .well, .pw-btip')) || host;
    function paint() {
      host.innerHTML = '';
      ROLES.forEach(function (r) {
        var at = r.at === 'canvas' ? document.body : scope;
        var fg = resolved(r.v, at), bg = resolved(r.against, at);
        if (!fg || !bg) return;
        var v = contrast(fg, bg), w = HB.verdict(v, r.big);
        var e = document.createElement('div');
        e.className = 'role';
        e.innerHTML = '<i style="background:' + HB.hex(fg) + ';box-shadow:inset 0 0 0 100px ' +
          'rgba(0,0,0,0)' + '"></i><b>' + r.label + '</b>' +
          '<span class="ratio ' + (w === 'ok' ? 'tag-ok' : w === 'warn' ? 'tag-warn' : 'tag-bad') + '">' +
          HB.fmt(v) + '</span>';
        e.title = r.v + ' 压在 ' + r.against + ' 上（' + (r.at === 'canvas' ? '画布上下文' : '信息面内') +
          ' · 合成实色后）· 要求 ' + (r.big ? '3.0' : '4.5') + ':1';
        host.appendChild(e);
      });
    }
    HB.hex = function (c) {
      function t(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }
      return '#' + t(c.r) + t(c.g) + t(c.b);
    };
    paint();
    document.addEventListener('hollow-theme-change', paint);
    return paint;
  };

  /* ---------- 表面梯子：把当前生效的 --pw-* 表面色当场解析成 hex ----------
     用途是配色规范页与设置页的「现在到底是什么颜色」读数：CSS 里写的是
     color-mix() / rgba 混合，肉眼看不出层级，实测出来的 hex 才看得出梯子有没有断档。 */
  var SURFACES = [
    ['--pw-canvas', '页面底（最外一层）'],
    ['--pw-panel', '卡片面（浮在底上）'],
    ['--pw-row', '列表行 / 输入槽'],
    ['--pw-menu', '浮层菜单（带 alpha 的 vibrant）'],
    ['--pw-fill', '分段轨道 / 拇指底'],
    ['--pw-fill-2', '骨架高光'],
    ['--pw-fill-3', '浅槽 / 选中行'],
    ['--pw-fill-4', '悬停面 / 分段轨道底'],
    ['--pw-line', '分隔线 / 内凹边'],
    ['--pw-thumb', '开关滑块面'],
    ['--pw-btn', '按钮脸（角色档混色的底）'],
    ['--pw-accent', '主强调（实心块用色）'],
    ['--pw-on-accent', '实心块上的字'],
    ['--pw-success', '开关轨道 / good 档'],
    ['--pw-gold', 'gold 档 / 星标'],
    ['--pw-danger', 'danger 档 / 破坏']
  ];
  HB.mountSurfaceLadder = function (host) {
    if (!host) return function () { };
    function paint() {
      host.innerHTML = '';
      SURFACES.forEach(function (s) {
        var c = resolved(s[0]);
        var e = document.createElement('div');
        e.className = 'role';
        e.innerHTML = '<i style="background:' + (c ? HB.hex(c) : 'transparent') + '"></i>' +
          '<b>' + s[0].replace('--pw-', '') + '</b>' +
          '<span class="ratio num">' + (c ? HB.hex(c) : '未定义') + '</span>';
        e.title = s[1];
        host.appendChild(e);
      });
    }
    paint();
    document.addEventListener('hollow-theme-change', paint);
    return paint;
  };

  /* ---------- 动效样张：一颗「重播」把所有轨道重新跑一遍 ---------- */
  HB.bindReplay = function (stage) {
    if (!stage) return;
    stage.querySelectorAll('.rail').forEach(function (t) {
      t.classList.remove('go', 'run-full');
      void t.offsetWidth;                     // 同一个渲染帧里改 class = 没有动画
      t.classList.add(t.dataset.full ? 'run-full' : 'go');
    });
    stage.querySelectorAll('.pop-in').forEach(function (p) {
      p.classList.remove('pop-in'); void p.offsetWidth; p.classList.add('pop-in');
    });
  };

  /* ---------- 提示层演示：每条都对应一个真实场景 ---------- */
  HB.bindFeedbackDemos = function (scope) {
    scope = scope || document;
    var map = {
      demoToast: function () { PW.toast('已保存'); },
      demoToastErr: function () { PW.toast('这一步没做成：目标目录不可写', { err: true }); },
      demoBanner: function () {
        PW.banner({ title: '发现了 3 个可合并的项', text: '合并后可以撤销，不影响原始数据',
          ms: 12000,
          actions: [{ label: '不用了' }, { label: '合并', primary: true,
                      run: function () { PW.toast('已合并 3 项'); } }] });
      },
      demoAlert: function () { PW.alert('只剩 2 个空位', '继续之前先清理一下，或者放弃这次操作。'); },
      demoConfirm: function () {
        PW.confirm('删除这一条？', '删掉之后没法从程序里找回。', '删除', { danger: true })
          .then(function (yes) { if (yes) PW.toast('已删除'); });
      },
      demoPrompt: function () {
        PW.prompt('给这份起个名字', '只影响你自己看到的这一份。', '未命名').then(function (v) {
          if (v != null) PW.toast('名字：' + v);
        });
      },
      demoReveal: function () {
        if (!PW.canReveal()) { PW.toast('这一条要在桌面宿主里才有：浏览器里没有资源管理器'); return; }
        PW.revealExport(window.HOLLOW_OUT || '.').then(function (d) {
          var w = PW.revealWords(d);
          PW.toast(w || '没找到可显示的文件', { err: !!d.error });
        });
      },
      demoPickDir: function () {
        if (!PW.pickDir) { PW.toast('原生目录选择框只在桌面宿主里有'); return; }
        PW.pickDir({ title: '选一个目录' }).then(function (dir) {
          PW.toast(dir ? '已选：' + dir : '没选目录，已取消');
        }).catch(function () { PW.toast('宿主没回话', { err: true }); });
      }
    };
    Object.keys(map).forEach(function (id) {
      var b = document.getElementById(id);
      if (b) b.addEventListener('click', map[id]);
    });
  };

  /* ---------- 顶栏药丸 + 程序记忆（每页一次）---------- */
  HB.bootPage = function (opt) {
    opt = opt || {};
    try { if (PW.layoutPills) PW.layoutPills(false); } catch (e) { }
    if (PW.mem) {
      PW.mem.init({ collect: function () { return { scroll: (document.querySelector('main') || {}).scrollTop || 0 }; },
                    apply: function (st) { if (st && st.scroll) PW.mem.setScroll('main', st.scroll); } });
      PW.mem.greet();
    }
    HB.bindFeedbackDemos(document);
    if (opt.ready) document.documentElement.dataset.hollowReady = '1';
  };
})();
