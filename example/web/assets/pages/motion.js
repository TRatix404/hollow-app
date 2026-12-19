(function () {
  'use strict';
  var PW = window.PW, HB = window.Hollow;

  /* 重播：把每个陈列台里的 .rail / .pop-in 摘掉再贴回去（中间强制一次回流） */
  function replayAll() {
    document.querySelectorAll('.stage').forEach(function (st) { HB.bindReplay(st); });
    var l = document.getElementById('ladder');
    l.classList.remove('go'); void l.offsetWidth; l.classList.add('go');
  }
  document.getElementById('btnReplayAll').addEventListener('click', function () {
    replayAll(); PW.toast('已重播（只动了 transform 和 opacity）');
  });

  /* 系统动效开关：这里演示 PW.reduceMotion 的可编程出口（不是改系统设置） */
  document.getElementById('btnRevealMotion').addEventListener('click', function () {
    PW.toast(PW.reducedMotion ? '系统正在“减少动态效果”：位移已归零，淡变保留'
      : '系统未开减弱动效：可在 OS 无障碍设置里打开，这一页会立刻全部静止');
  });

  /* 弹簧样张：真的用 PW.spring 写位移，不用 CSS 动画 */
  var spState = {};
  function runSpring(railId, readId, preset) {
    var rail = document.getElementById(railId);
    var dot = rail.querySelector('.dot');
    var span = rail.clientWidth - 34;                       // 20 宽 + 左右各 7 的内缩
    var key = railId;
    var to = (spState[key] > span * 0.6) ? 0 : span;
    spState[key] = to;
    var p = PW.SPRING[preset];
    if (dot._sp) dot._sp.stop();
    dot._sp = PW.spring({
      from: spState[key + '_x'] || 0, to: to, response: p.response, bounce: p.bounce,
      onUpdate: function (v, vel) {
        dot.style.transform = 'translateX(' + v.toFixed(2) + 'px)';
        spState[key + '_x'] = v;
        var r = document.getElementById(readId);
        if (r) r.textContent = 'v ' + Math.abs(vel).toFixed(0) + ' px/s';
      },
      onEnd: function () { dot._sp = 0; }
    });
  }
  [['railSmooth', 'spRead', 'smooth'], ['railSnappy', 'spRead2', 'snappy'], ['railBouncy', 'spRead3', 'bouncy']]
    .forEach(function (t) {
      document.querySelector('[data-sp="' + t[2] + '"]').addEventListener('click', function () { runSpring(t[0], t[1], t[2]); });
      document.getElementById(t[0]).addEventListener('click', function () { runSpring(t[0], t[1], t[2]); });
    });

  /* 中途改向：跑一半换目标，看有没有速度断层 */
  document.getElementById('btnMid').addEventListener('click', function () {
    var dot = document.querySelector('#railMid .dot');
    var span = document.getElementById('railMid').clientWidth - 34;
    if (!dot._sp) {
      dot._sp = PW.spring({ from: 0, to: span, response: .5, bounce: .2,
        onUpdate: function (v, vel) { dot.style.transform = 'translateX(' + v.toFixed(2) + 'px)'; dot._v = vel; dot._x = v; },
        onEnd: function () { dot._sp = 0; } });
      return;
    }
    var cur = dot._sp;
    dot._sp = cur.redirect(dot._x > span / 2 ? 0 : span);   // 续接速度改向
    PW.toast('已改向：速度续接，不回抽');
  });

  /* 分段药丸 */
  document.querySelectorAll('#segMotion button').forEach(function (b) {
    b.addEventListener('click', function () {
      b.parentElement.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
      PW.layoutPills(true);
    });
  });

  /* 进度演示：拖滑条＝模拟进度推进，读数与轨道同一个值 */
  var pc = document.getElementById('progCtl');
  pc.addEventListener('input', function () {
    document.getElementById('pctRead').textContent = pc.value + '%';
  });

  /* 流光条旁的已用秒数：证明“不知道总量”时也能给用户一个可判断的东西 */
  var t0 = Date.now();
  setInterval(function () {
    document.getElementById('sweepSec').textContent = ((Date.now() - t0) / 1000).toFixed(1);
  }, 100);

  /* 面板行落位演示：点一下重播那四行 */
  document.getElementById('btnMenuDemo').addEventListener('click', function () {
    var rows = document.querySelectorAll('[data-more] .mpop .pbtn');
    rows.forEach(function (r) { r.style.animation = 'none'; void r.offsetWidth; r.style.animation = ''; });
    rows.forEach(function (r, i) {
      r.style.animation = 'pageMenuIn 240ms var(--pw-ease-out) both';
      r.style.animationDelay = (i * 18) + 'ms';
    });
  });

  /* 转场 / 艺术层状态：都读宿主，读不到就明说 */
  document.getElementById('btnVTState').addEventListener('click', function () {
    var H = window.HollowHost;
    var ok = typeof document.startViewTransition === 'function';
    var lines = ['浏览器支持跨页 View Transition：' + (ok ? '支持' : '不支持'),
      '外壳开关（H.vt）：' + (H ? (H.vt ? '开' : '关（页面侧被强制 navigation:none）') : '不在宿主里，按浏览器默认')];
    PW.banner({ title: '这台机器的转场状态', text: lines.join('　·　'), ms: 9000, actions: [{ label: '知道了' }] });
  });
  document.getElementById('btnArtState').addEventListener('click', function () {
    var H = window.HollowHost;
    PW.toast(H ? ('艺术层：' + (H.art ? '注入' : '未注入') + '（早班车 ' + (window.__hollowArtEarly || 0) +
      ' 次，' + (window.__hollowArtAt || 0) + 'ms）') : '不在宿主里：chrome/ 这一层不会跑', { err: !H });
  });
  document.getElementById('btnTilt').addEventListener('pointerleave', function () {
    this.classList.add('art-tilt-off');
  });
  document.getElementById('btnShine').addEventListener('click', function () {
    PW.toast('扫光是伪元素位移，底色没动');
  });

  /* 无障碍四读数 + 外观按钮 */
  (function () {
    function pair(id, on, txt) {
      var e = document.getElementById(id);
      e.textContent = txt + (on ? '开' : '关');
      e.classList.toggle('on', !!on);
    }
    function paint() {
      pair('amMotion', PW.reducedMotion, '减少动效 ');
      pair('amTrans', PW.reduceTransparency, '降透明 ');
      pair('amContrast', PW.increasedContrast, '增强对比 ');
      document.getElementById('amMode').textContent = '明暗 ' + PW.mode + '（偏好 ' + PW.appearance + '）';
    }
    paint();
    window.addEventListener('resize', paint);
    document.addEventListener('hollow-theme-change', paint);
    setInterval(paint, 2000);                     /* matchMedia 在部分平台不派发 change，兜一次轮询 */
  })();

  replayAll();
  HB.bootPage();
})();
