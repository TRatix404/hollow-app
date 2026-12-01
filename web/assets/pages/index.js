(function () {
  'use strict';
  var PW = window.PW;

  function rows(pairs) {
    var host = document.getElementById('hostReadout');
    host.innerHTML = '';
    pairs.forEach(function (p) {
      var dt = document.createElement('dt'); dt.textContent = p[0];
      var dd = document.createElement('dd'); dd.textContent = p[1] == null ? '—' : String(p[1]);
      host.appendChild(dt); host.appendChild(dd);
    });
  }

  function readout() {
    var H = window.HollowHost;
    var d = window.__HOLLOW_DIAG || {};
    if (!H) {
      rows([['运行环境', '不在宿主里（普通浏览器）'],
            ['艺术层', '注入层只在 Electron 里跑，这里看不到'],
            ['配色方案', PW ? String(PW.scheme) : '—'],
            ['明暗档', PW ? String(PW.mode) : '—'],
            ['减弱动效', PW && PW.reducedMotion ? '开（系统级）' : '关']]);
      return;
    }
    H.invoke('info').then(function (i) {
      var gpu = i && i.gpu ? Object.keys(i.gpu).filter(function (k) {
        return /unavailable|disabled|blocked/i.test(String(i.gpu[k]));
      }) : [];
      rows([
        ['外壳模式', i.mode + '（barH ' + i.barH + '）'],
        ['静态服务', i.url],
        ['Electron / Chromium', i.electron + ' / ' + i.chrome],
        ['艺术层', H.art ? '开（早班车 ' + (window.__hollowArtEarly || 0) + ' 次，' +
                    (window.__hollowArtAt || 0) + 'ms 挂上）' : '关'],
        ['跨页转场', H.vt ? '开' : '关'],
        ['顶栏是否被接管', d.barFound ? '是（灯 ' + (d.lamps || 0) + '，留白 ' +
                    (d.padSrc || '-') + ' ' + (d.pad || 0) + 'px）' : '没等到 header.pbar'],
        ['标题栏配色', d.color ? d.color + ' / 符号 ' + d.symbol + ' / 高 ' + d.ovfH : 'frameless 档不需要'],
        ['窗口几何', d.geom ? d.geom.innerW + '×' + d.geom.innerH + '，外高 ' + d.geom.outerH +
                    '，dpr ' + d.geom.dpr : '—'],
        ['GPU 被关的特性', gpu.length ? gpu.join('、') : '无'],
        ['注入层报错', d.err || '无']
      ]);
    }).catch(function (e) { rows([['读取失败', String(e.message || e)]]); });
  }

  document.getElementById('btnReloadDiag').onclick = readout;
  document.getElementById('btnCopyDiag').onclick = function () {
    var t = Array.prototype.map.call(document.querySelectorAll('#hostReadout dt'), function (n, i) {
      return n.textContent + '\t' + document.querySelectorAll('#hostReadout dd')[i].textContent;
    }).join('\n');
    try {
      navigator.clipboard.writeText(t).then(function () { PW.toast('读数已复制到剪贴板'); },
        function () { PW.toast('浏览器不让写剪贴板', { err: true }); });
    } catch (e) { PW.toast('这一档浏览器没有剪贴板 API', { err: true }); }
  };

  readout();
  Hollow.bootPage({ ready: true });
})();
