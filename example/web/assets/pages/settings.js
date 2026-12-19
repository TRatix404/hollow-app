(function () {
  'use strict';
  var PW = window.PW, HB = window.Hollow;
  var $ = function (s) { return document.querySelector(s); };

  PW.mountAppearance($('#appearanceRow'));
  HB.mountSchemeGrid($('#schemeGrid'));

  /* 两颗开关胶囊：只读数，不可改（改了要重启，能改不能改都要说实话） */
  function paintChips() {
    var H = window.HollowHost;
    var art = $('#chipArt'), vt = $('#chipVt');
    art.classList.toggle('on', !!(H && H.art));
    vt.classList.toggle('on', !!(H && H.vt));
    art.setAttribute('aria-pressed', art.classList.contains('on') ? 'true' : 'false');
    vt.setAttribute('aria-pressed', vt.classList.contains('on') ? 'true' : 'false');
    if (!H) { art.disabled = vt.disabled = true; }
  }
  [$('#chipArt'), $('#chipVt')].forEach(function (b) {
    b.addEventListener('click', function () {
      if (!window.HollowHost) { PW.toast('不在宿主里：这两条要跑 Electron 才有'); return; }
      PW.toast('这一档是只读读数：要改请关程序后用 ' + (b === $('#chipArt') ? '--art=0 / --art=1' : '--vt=0 / --vt=1'));
    });
  });

  /* 外壳读数 */
  function readShell() {
    var H = window.HollowHost, d = window.__HOLLOW_DIAG || {};
    var rows = [];
    if (!H) {
      rows = [['运行环境', '不在宿主里（普通浏览器打开）'],
        ['静态服务', location.origin + '（由 dev 服务器或 file:// 提供）'],
        ['艺术层 / 转场', '注入层不跑，所以这里看不到']];
    } else {
      H.invoke('info').then(function (i) {
        rows = [['模式', i.mode], ['顶栏高', i.barH + 'px（注入层量到的那一条）'],
          ['静态服务', i.url], ['Electron / Chromium', i.electron + ' / ' + i.chrome],
          ['艺术层', H.art ? '开' : '关'], ['跨页转场', H.vt ? '开' : '关'],
          ['标题栏取色', d.color ? d.color + ' / 符号 ' + d.symbol : 'frameless 不需要'],
          ['右端留白', d.pad ? d.pad + 'px（来源 ' + (d.padSrc || '-') + '）' : '—']];
        paintShell(rows);
      }).catch(function (e) { paintShell([['读取失败', String(e.message || e)]]); });
      paintChips();
      return;
    }
    paintShell(rows); paintChips();
  }
  function paintShell(rows) {
    var host = $('#shellReadout');
    host.innerHTML = '';
    rows.forEach(function (p) {
      var dt = document.createElement('dt'); dt.textContent = p[0];
      var dd = document.createElement('dd'); dd.textContent = p[1] == null ? '—' : String(p[1]);
      host.appendChild(dt); host.appendChild(dd);
    });
  }
  readShell();

  /* 记忆：读一遍 ps.state.*，清除走 confirm（不可逆） */
  $('#btnMemRead').addEventListener('click', function () {
    var out = $('#memResult'), keys = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (/^ps\.(ui|scheme|appearance)/.test(k || '')) keys.push(k + '=' + String(localStorage.getItem(k)).slice(0, 60));
      }
    } catch (e) { out.textContent = '读不到 localStorage（隐私模式？）'; out.className = 'result err'; return; }
    out.className = 'result' + (keys.length ? ' ok' : '');
    out.textContent = keys.length ? keys.join('　|　') : '目前没有任何记忆键';
  });
  $('#btnForget').addEventListener('click', function () {
    PW.confirm('清掉工作状态？', '各页的滚动位置和「上次在哪」会没，外观与配色方案保留。', '清掉', { danger: true })
      .then(function (yes) {
        if (!yes) return;
        PW.mem.forget();
        $('#memResult').textContent = '已清除，正在重开这一页…';
        $('#memResult').className = 'result ok';
        setTimeout(function () { location.reload(); }, 420);
      });
  });

  HB.bootPage();
})();
