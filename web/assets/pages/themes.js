(function () {
  'use strict';
  var PW = window.PW, HB = window.Hollow;

  HB.mountSchemeGrid(document.getElementById('schemeGrid'));
  HB.mountSurfaceLadder(document.getElementById('surfaceLadder'));
  HB.mountRoleTable(document.getElementById('roleGrid'));
  PW.mountAppearance(document.getElementById('appearanceRow'));

  /* 当前读数：scheme 是字符串字段（apply() 同步），不是函数 */
  function paintCur() {
    var cur = HB.SCHEMES.filter(function (s) { return s.id === PW.scheme })[0];
    document.getElementById('curScheme').textContent = '当前方案 ' + (cur ? cur.name : PW.scheme);
    document.getElementById('curMode').textContent = '当前档位 ' + PW.mode + '（偏好 ' + PW.appearance + '）';
  }
  paintCur();
  document.addEventListener('hollow-theme-change', paintCur);

  /* 逐套性格表：色点用官方 hex，文字来自 chrome/art/10-tokens.css 的性格块 */
  var PERSONA = {
    native:     { name: '冷蓝极光', pat: '细密网点（默认）', ember: 'mote' },
    everforest: { name: '雾林', pat: '115° 斜向雨丝，13px', ember: 'mote（更慢、更绿）' },
    rosepine:   { name: '图书馆', pat: '90° 细竖纹（书脊），28px', ember: 'mote' },
    gruvbox:    { name: '余烬', pat: '45° 木纹，18px', ember: 'spark（上升火星）' },
    ayu:        { name: '熔金', pat: '同心暖环（圆心在下方），26px', ember: 'spark（最密）' },
    kanagawa:   { name: '海雾', pat: '0° 横向波纹，20px', ember: 'bubble' },
    claude:     { name: '陶土', pat: '极细纸纹网点，14px', ember: 'mote' },
    catppuccin: { name: '梦境', pat: '±60° 交叉成六边网格，24px', ember: 'mote（慢）' },
    nord:       { name: '雪原', pat: '稀疏点阵，34px', ember: 'snow（下落）' },
    solarized:  { name: '日晷', pat: '同心环（正中），30px', ember: 'mote' },
    bamboo:     { name: '竹影', pat: '90° 竖竹节，46px', ember: 'firefly' }
  };
  (function () {
    var tbody = document.getElementById('schemeTable');
    tbody.innerHTML = '';
    HB.SCHEMES.forEach(function (s) {
      var p = PERSONA[s.id] || { name: '—', pat: '—', ember: '—' };
      var tr = document.createElement('tr');
      tr.innerHTML = '<td><b>' + s.name + '</b><br><span class="note">' + s.id + '</span></td>' +
        '<td><span class="swdots"><i style="background:' + s.L.acc + '"></i>' +
        '<i style="background:' + s.D.acc + '"></i></span> ' +
        '<span class="k" style="font-family:var(--apple-font-mono);font-size:var(--pw-fs-caption2)">' +
        s.L.acc + ' / ' + s.D.acc + '</span></td>' +
        '<td>' + p.name + '</td><td class="note">' + p.pat + '</td><td class="k">' + p.ember + '</td>' +
        '<td class="note">' + (s.id === 'native' ? 'Apple HIG 官方系统色 [OFFICIAL]' : '主题包官方定义 [OFFICIAL]') + '</td>';
      tbody.appendChild(tr);
    });
  })();

  /* 自检：把两张实测表里的“不合格”挑出来报数，不写结论性形容词 */
  document.getElementById('btnTestScheme').addEventListener('click', function () {
    var bad = [], warn = [];
    document.querySelectorAll('#roleGrid .role, #surfaceLadder .role').forEach(function (r) {
      var t = r.querySelector('.ratio');
      if (!t || !/:\d/.test(t.textContent)) return;
      if (t.classList.contains('tag-bad')) bad.push(r.querySelector('b').textContent);
      if (t.classList.contains('tag-warn')) warn.push(r.querySelector('b').textContent);
    });
    var msg = bad.length ? '未达标：' + bad.join('、') : '文字角色全部达标';
    if (warn.length) msg += '　·　临界：' + warn.join('、');
    if (bad.length) PW.banner({ title: '配色自检：有问题', text: msg, ms: 14000,
      actions: [{ label: '知道了' }] });
    else PW.toast(msg);
  });

  HB.bootPage();
})();
