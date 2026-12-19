(function () {
  'use strict';
  var PW = window.PW;
  var $ = function (s) { return document.querySelector(s); };

  PW.mountAppearance($('#appearanceRow'));
  PW.mountSchemeGrid($('#schemeGrid'));

  var busy = false;
  var artOn = !!(window.HollowHost && window.HollowHost.art);
  var artSw = $('#artSw');

  function paintArt(v) {
    artOn = !!v;
    if (!artSw) return;
    artSw.classList.toggle('on', artOn);
    artSw.setAttribute('aria-checked', artOn ? 'true' : 'false');
  }
  paintArt(artOn);

  if (!window.HollowHost || !PW.ui) {
    if (artSw) artSw.disabled = true;
  } else if (artSw) {
    artSw.addEventListener('click', function () {
      if (busy || !PW.ui) return;
      busy = true;
      PW.ui.setArt(!artOn).then(function (r) {
        if (r && r.ok !== false) paintArt(!!(r && r.art));
        else PW.toast((r && r.error) || '保存失败', { err: true });
        readShell();
      }, function (e) {
        PW.toast((e && e.message) || '切换失败', { err: true });
      }).then(function () { busy = false; });
    });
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

  function readShell() {
    var H = window.HollowHost;
    if (!H) {
      paintShell([['运行环境', '浏览器'], ['地址', location.origin]]);
      return;
    }
    H.invoke('info').then(function (i) {
      paintShell([
        ['程序', i.app + ' · ' + i.title],
        ['模式', i.mode],
        ['地址', i.url],
        ['版本', i.electron + ' / ' + i.chrome],
        ['艺术层', artOn ? '开' : '关'],
        ['转场', i.vt ? '开' : '关']
      ]);
    }).catch(function (e) { paintShell([['读取失败', String(e.message || e)]]); });
  }
  readShell();

  $('#demoPickDir').addEventListener('click', function () {
    if (!PW.pickDir) { PW.toast('仅在桌面宿主可用'); return; }
    PW.pickDir({ title: '选择目录' }).then(function (dir) {
      PW.toast(dir ? dir : '已取消');
    }).catch(function () { PW.toast('宿主未响应', { err: true }); });
  });
  $('#demoReveal').addEventListener('click', function () {
    if (!PW.canReveal || !PW.canReveal()) { PW.toast('仅在桌面宿主可用'); return; }
    PW.revealExport(window.HOLLOW_OUT || '.').then(function (d) {
      PW.toast((PW.revealWords && PW.revealWords(d)) || '没有可显示的文件', { err: !!(d && d.error) });
    });
  });

  $('#btnMemRead').addEventListener('click', function () {
    var out = $('#memResult'), keys = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (/^hollow\.(ui|scheme|appearance)/.test(k || '')) keys.push(k + '=' + String(localStorage.getItem(k)).slice(0, 60));
      }
    } catch (e) { out.textContent = '不可用'; out.className = 'result err'; return; }
    out.className = 'result' + (keys.length ? ' ok' : '');
    out.textContent = keys.length ? keys.join('　|　') : '空';
  });
  $('#btnForget').addEventListener('click', function () {
    PW.confirm('清除状态？', '滚动位置与上次所在页会清除，外观与配色保留。', '清除', { danger: true })
      .then(function (yes) {
        if (!yes) return;
        PW.mem.forget();
        $('#memResult').textContent = '已清除';
        $('#memResult').className = 'result ok';
        setTimeout(function () { location.reload(); }, 420);
      });
  });

  PW.bootPage();
})();
