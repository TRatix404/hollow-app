(function () {
  'use strict';
  var PW = window.PW, HB = window.Hollow;
  var $ = function (s) { return document.querySelector(s); };

  PW.mountAppearance($('#appearanceRow'));
  HB.mountSchemeGrid($('#schemeGrid'));

  var busy = false, artOn = !!(window.HollowHost && window.HollowHost.art);
  var vtOn = !!(window.HollowHost && window.HollowHost.vt);

  function say(msg, kind) {
    var el = $('#artResult');
    if (!el) return;
    el.className = 'result' + (kind ? ' ' + kind : '');
    el.textContent = msg || '';
  }
  function paintArt(v) {
    artOn = !!v;
    var sw = $('#artSw');
    if (!sw) return;
    sw.classList.toggle('on', artOn);
    sw.setAttribute('aria-checked', artOn ? 'true' : 'false');
  }
  paintArt(artOn);

  function paintVt() {
    var b = $('#chipVt');
    if (!b) return;
    b.classList.toggle('on', vtOn);
    b.setAttribute('aria-pressed', vtOn ? 'true' : 'false');
    b.disabled = true;
  }
  paintVt();

  var artSw = $('#artSw');
  if (!window.HollowHost || !PW.ui) {
    artSw.disabled = true;
    artSw.title = '只在桌面宿主里可改';
  }
  artSw.addEventListener('click', function () {
    if (busy || !PW.ui) {
      if (!PW.ui) PW.toast('不在宿主里：背景动效开关只有桌面程序能写盘');
      return;
    }
    busy = true;
    PW.ui.setArt(!artOn).then(function (r) {
      var got = !!(r && r.art);
      paintArt(got);
      if (!r || r.ok === false) {
        say('没能保存到本地：' + ((r && r.error) || '程序未响应'), 'err');
        return;
      }
      say(got ? '背景动效已开启' : '背景动效已关闭', 'ok');
    }, function (e) {
      say('切换失败：' + ((e && e.message) || e), 'err');
    }).then(function () { busy = false; });
  });

  $('#chipVt').addEventListener('click', function () {
    if (!window.HollowHost) { PW.toast('不在宿主里：转场开关要跑 Electron 才有'); return; }
    PW.toast('转场是启动档（--vt=0/1），这一页只显示读数');
  });

  /* 外壳读数：读 /api/ping 拿实时偏好，再 invoke('info') 拿宿主细节 */
  function readShell() {
    var H = window.HollowHost, d = window.__HOLLOW_DIAG || {};
    if (!H) {
      paintShell([
        ['运行环境', '不在宿主里（普通浏览器打开）'],
        ['静态服务', location.origin + '（由内置服务器或你的开发服务器提供）'],
        ['注入层', '浏览器里不跑，所以这里看不到']
      ]);
      return;
    }
    fetch('/api/ping', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j) return;
      paintArt(!!j.art);
      vtOn = !!j.vt;
      paintVt();
    }, function () { });
    H.invoke('info').then(function (i) {
      paintShell([
        ['程序', i.app + '（' + i.title + '）'],
        ['模式', i.mode + '（barH ' + i.barH + '）'],
        ['静态服务', i.url],
        ['程序目录', i.base],
        ['Electron / Chromium', i.electron + ' / ' + i.chrome],
        ['艺术层', i.art ? '开' : '关'],
        ['跨页转场', i.vt ? '开' : '关'],
        ['当前配色', i.scheme],
        ['标题栏取色', d.color ? d.color + ' / 符号 ' + d.symbol : 'frameless 档不需要'],
        ['右端留白', d.pad ? d.pad + 'px（来源 ' + (d.padSrc || '-') + '）' : '—']
      ]);
    }).catch(function (e) { paintShell([['读取失败', String(e.message || e)]]); });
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

  $('#demoPickDir').addEventListener('click', function () {
    if (!PW.pickDir) { PW.toast('原生目录选择框只在桌面宿主里有'); return; }
    PW.pickDir({ title: '选一个目录' }).then(function (dir) {
      PW.toast(dir ? '已选：' + dir : '没选目录，已取消');
    }).catch(function () { PW.toast('宿主没回话', { err: true }); });
  });
  $('#demoReveal').addEventListener('click', function () {
    if (!PW.canReveal || !PW.canReveal()) { PW.toast('这一条要在桌面宿主里才有：浏览器里没有资源管理器'); return; }
    PW.revealExport(window.HOLLOW_OUT || '.').then(function (d) {
      PW.toast((PW.revealWords && PW.revealWords(d)) || '没找到可显示的文件', { err: !!(d && d.error) });
    });
  });

  /* 程序记忆：读一遍 hollow.*，清除走 confirm（不可逆） */
  $('#btnMemRead').addEventListener('click', function () {
    var out = $('#memResult'), keys = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (/^hollow\.(ui|scheme|appearance)/.test(k || '')) keys.push(k + '=' + String(localStorage.getItem(k)).slice(0, 60));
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
