(function () {
  'use strict';
  var PW = window.PW, HB = window.Hollow;

  /* ---- 样例交互：这一页的按钮大多没有业务，只把“状态变化”真的做出来 ----
     规则都写在文案里，代码只负责让规则可验证：点了就得看见状态换掉。 */

  // 1) 通用开关（.on + 文案 / aria 双通道）
  document.querySelectorAll('[data-toggle]').forEach(function (b) {
    b.addEventListener('click', function () {
      var on = !b.classList.contains('on');
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (b.classList.contains('pbtn')) {
        var t = b.childNodes, keep = [];
        for (var i = 0; i < t.length; i++) if (t[i].nodeType === 3) keep.push(t[i]);
        keep.forEach(function (n) { n.textContent = on ? '开关：开' : '开关：关'; });
      }
      if (b.tagName === 'BUTTON' && !b.classList.contains('pbtn')) { /* chip 不需要改字 */ }
    });
  });

  // 2) 开关（.pswitch）：class + aria-checked 必须同时改
  document.querySelectorAll('[data-switch]').forEach(function (s) {
    s.addEventListener('click', function () {
      var on = !s.classList.contains('on');
      s.classList.toggle('on', on);
      s.setAttribute('aria-checked', on ? 'true' : 'false');
      var lab = s.closest('.box').querySelector('.pnum');
      if (lab) lab.textContent = on ? '开' : '关';
    });
  });

  // 3) 分段控件：换 .on 之后让药丸弹簧滑过去（PW.layoutPills 是唯一实现）
  document.querySelectorAll('[data-seg]').forEach(function (b) {
    b.addEventListener('click', function () {
      var seg = b.closest('.pseg');
      seg.querySelectorAll('[data-seg]').forEach(function (x) { x.classList.toggle('on', x === b); });
      PW.layoutPills(true);
    });
  });

  // 4) 页签：选中态 + 一句读数（页签内容本页没有，所以只证明“状态确实换了”）
  document.querySelectorAll('[data-tabset]').forEach(function (b) {
    b.addEventListener('click', function () {
      var set = b.closest('.tabset');
      set.querySelectorAll('.tab').forEach(function (x) { x.classList.toggle('on', x === b); });
      var hint = document.getElementById('tabset-demo-hint');
      if (hint) hint.querySelector('b').textContent = b.textContent.trim();
    });
  });

  // 5) 独立分段（.seg）：互斥
  document.querySelectorAll('[data-seg2]').forEach(function (b) {
    b.addEventListener('click', function () {
      var row = b.parentElement;
      row.querySelectorAll('.seg').forEach(function (x) { x.classList.toggle('on', x === b); });
    });
  });

  // 6) .more 弹出：点触发开、点外面/按 Esc 关
  document.querySelectorAll('[data-more]').forEach(function (m) {
    var trig = m.querySelector('button');
    trig.addEventListener('click', function (e) {
      e.stopPropagation();
      var on = !m.classList.contains('on');
      document.querySelectorAll('[data-more].on').forEach(function (o) { o.classList.remove('on'); });
      m.classList.toggle('on', on);
    });
    document.addEventListener('click', function (e) { if (on_escape_free(m, e)) m.classList.remove('on'); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') m.classList.remove('on');
    });
  });
  function on_escape_free(m, e) { return !m.contains(e.target); }

  // 7) 菜单项：单选（radio）与多选（checkbox）两种语义
  document.querySelectorAll('.pmenu-item[role="menuitemradio"]').forEach(function (b) {
    b.addEventListener('click', function () {
      var p = b.parentElement;
      p.querySelectorAll('.pmenu-item').forEach(function (x) { x.classList.toggle('on', x === b); });
    });
  });
  document.querySelectorAll('[data-check]').forEach(function (b) {
    b.addEventListener('click', function () {
      var on = b.getAttribute('aria-checked') !== 'true';
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.classList.toggle('on', on);
    });
  });

  // 8) 拖放层：整页注册一次，落文件后只报数（模板没有后端，不假装“已导入”）
  if (PW.dropZone) {
    PW.dropZone({ accept: ['.png', '.json', '.txt'], label: '松手就收下',
      hint: '这一页只认 .png / .json / .txt',
      onFiles: function (ok, rejected) {
        PW.toast('收到 ' + ok.length + ' 个文件：' + (ok[0].name || '') +
          (rejected ? '（拒收 ' + rejected + ' 个）' : ''));
      } });
    document.getElementById('demoDrop').addEventListener('click', function () {
      PW.toast('把文件拖到窗口里：会盖上一层全屏提示');
    });
  }

  // 9) 图标清单：从 sprite 里现取，不手抄（手抄的那份一定会过期）
  (function () {
    var host = document.getElementById('iconList');
    var ids = Array.prototype.map.call(document.querySelectorAll('symbol[id^="i-"]'), function (s) {
      return s.id.slice(2);
    }).sort();
    host.textContent = ids.length + ' 个：' + ids.join('、');
  })();

  HB.mountRoleTable(document.getElementById('roleGrid'));
  HB.bootPage();
})();
