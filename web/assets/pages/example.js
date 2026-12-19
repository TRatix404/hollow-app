/* 范例页：所有演示都集中在这一页；删掉 example.html 与本文件后，空壳仍可独立运行。 */
(function () {
  'use strict';
  var PW = window.PW;
  if (!PW) return;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  /* ---- 页内子页面：上沿页签切换内容，当前页签记进程序记忆 ---- */
  var tabs = PW.tabs('.wrap-wide');

  /* ---- 通用交互：开关 / 过滤标签 / 独立分段 / 单选菜单 ---- */
  $$('.pswitch').forEach(function (sw) {
    sw.addEventListener('click', function () {
      var on = !sw.classList.contains('on');
      sw.classList.toggle('on', on);
      sw.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  });
  $$('.chip[data-chip]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var on = !chip.classList.contains('on');
      chip.classList.toggle('on', on);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  });
  $$('.seg[data-seg]').forEach(function (seg) {
    seg.addEventListener('click', function () {
      var row = seg.parentElement;
      $$('.seg', row).forEach(function (x) { x.classList.toggle('on', x === seg); });
    });
  });
  $$('.pmenu-item[role="menuitemradio"]').forEach(function (item) {
    item.addEventListener('click', function () {
      var menu = item.parentElement;
      $$('.pmenu-item', menu).forEach(function (x) {
        var on = x === item;
        x.classList.toggle('on', on);
        if (x.hasAttribute('aria-checked')) x.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    });
  });

  /* ---- 工作台：左右侧栏折叠/拖宽落盘，选中条目联动主区与属性栏 ---- */
  PW.workbench('#wbDemo', {
    storageKey: 'demo',
    onChange: function (list) {
      var parts = [];
      list.forEach(function (x) {
        parts.push((x.id === 'left' ? '左 ' : '右 ') + (x.collapsed ? '收起' : Math.round(x.width) + 'px'));
      });
      var size = $('#wbSize');
      if (size) size.textContent = parts.join(' · ');
    }
  });

  $$('.pside .prow[data-pick]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      $$('.pside .prow[data-pick]').forEach(function (x) { x.classList.toggle('on', x === btn); });
      var name = btn.dataset.pick || '';
      var title = $('#wbMainTitle'), prop = $('#wbPropName'), status = $('#wbStatus');
      if (title) title.textContent = name;
      if (prop) prop.textContent = name;
      if (status) status.textContent = '已选择：' + name;
    });
  });

  var tray = $('#wbTray'), trayBtn = $('#wbTrayBtn');
  function setTray(open) {
    if (!tray) return;
    tray.hidden = !open;
    if (trayBtn) {
      trayBtn.classList.toggle('on', open);
      trayBtn.setAttribute('aria-pressed', open ? 'true' : 'false');
    }
  }
  if (trayBtn) trayBtn.addEventListener('click', function () { setTray(!!tray && tray.hidden); });
  var trayClose = $('#wbTrayClose');
  if (trayClose) trayClose.addEventListener('click', function () { setTray(false); });

  /* ---- 抽屉：Esc / 焦点陷阱 / 焦点归还；遮罩与抽屉同开同合 ---- */
  var drawer = PW.drawer({ panel: '#demoDrawer', mask: '#demoMask' });
  var openDrawer = $('#demoOpenDrawer');
  if (openDrawer && drawer) openDrawer.addEventListener('click', function () { drawer.open(openDrawer); });
  var openDrawer2 = $('#wbDrawerBtn');
  if (openDrawer2 && drawer) openDrawer2.addEventListener('click', function () { drawer.open(openDrawer2); });
  var demoSave = $('#demoSave');
  if (demoSave) demoSave.addEventListener('click', function () { PW.toast('已保存'); });

  /* ---- 分组菜单 ---- */
  PW.menus();

  /* ---- 表格：点表头排序（键盘 Enter/Space 也行），分页每次三行 ---- */
  var DATA = [
    { name: 'alpha', count: 12, state: '就绪' },
    { name: 'beta', count: 5, state: '等待' },
    { name: 'gamma', count: 24, state: '就绪' },
    { name: 'delta', count: 8, state: '搁置' },
    { name: 'epsilon', count: 17, state: '就绪' },
    { name: 'zeta', count: 3, state: '等待' }
  ];
  var rows = DATA.slice(), page = 1, perPage = 3;
  var sortKey = '', sortAsc = true;
  var tbody = $('#demoRows'), pgInfo = $('#pgInfo'), pgPrev = $('#pgPrev'), pgNext = $('#pgNext');
  function renderTable() {
    if (!tbody) return;
    var list = rows.slice();
    if (sortKey) {
      list.sort(function (a, b) {
        var x = a[sortKey], y = b[sortKey];
        if (typeof x === 'number' && typeof y === 'number') return (x - y) * (sortAsc ? 1 : -1);
        return String(x).localeCompare(String(y)) * (sortAsc ? 1 : -1);
      });
    }
    var pages = Math.max(1, Math.ceil(list.length / perPage));
    if (page > pages) page = pages;
    if (page < 1) page = 1;
    var chunk = list.slice((page - 1) * perPage, page * perPage);
    tbody.innerHTML = '';
    chunk.forEach(function (r) {
      var tr = document.createElement('tr');
      [r.name, String(r.count), r.state].forEach(function (v, idx) {
        var td = document.createElement('td');
        if (idx === 1) td.className = 'num';
        td.textContent = v;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    if (pgInfo) pgInfo.textContent = '第 ' + page + ' / ' + pages + ' 页';
    if (pgPrev) pgPrev.disabled = page <= 1;
    if (pgNext) pgNext.disabled = page >= pages;
  }
  $$('#demoTable th.sortable').forEach(function (th) {
    function toggleSort() {
      var key = th.dataset.sort;
      if (sortKey === key) sortAsc = !sortAsc;
      else { sortKey = key; sortAsc = true; }
      $$('#demoTable th.sortable').forEach(function (x) {
        var on = x === th;
        x.classList.toggle('on', on);
        var arw = x.querySelector('.arw');
        if (arw) arw.textContent = on ? (sortAsc ? '▲' : '▼') : '↕';
      });
      page = 1;
      renderTable();
    }
    th.addEventListener('click', toggleSort);
    th.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSort(); }
    });
  });
  if (pgPrev) pgPrev.addEventListener('click', function () { page--; renderTable(); });
  if (pgNext) pgNext.addEventListener('click', function () { page++; renderTable(); });
  renderTable();

  /* ---- 提示层：成功走 toast，告知与决策走统一对话框 ---- */
  if ($('#demoToast')) $('#demoToast').addEventListener('click', function () { PW.toast('已保存'); });
  if ($('#demoBanner')) $('#demoBanner').addEventListener('click', function () {
    if (!PW.banner) return;
    PW.banner({
      title: '行内提示',
      text: '这条提示不打断操作，会自己收起。',
      ms: 6000,
      actions: [{ label: '知道了', primary: true }]
    });
  });
  if ($('#demoAlert')) $('#demoAlert').addEventListener('click', function () {
    PW.alert('已同步', '这是一条告知型提示。', '好');
  });
  if ($('#demoConfirm')) $('#demoConfirm').addEventListener('click', function () {
    PW.confirm('删除这一项？', '删除后无法恢复。', '删除', { danger: true }).then(function (yes) {
      if (yes) PW.toast('已删除');
    });
  });
  if ($('#demoPrompt')) $('#demoPrompt').addEventListener('click', function () {
    PW.prompt('名称', '输入一个新名称。', '', '保存').then(function (v) {
      if (v != null && v !== '') PW.toast('已改为：' + v);
    });
  });

  /* ---- 拖放层：整页注册一次，落文件只报数 ---- */
  if (PW.dropZone) {
    PW.dropZone({
      accept: ['.png', '.json', '.txt'],
      label: '松手就收下',
      hint: '只认 .png / .json / .txt',
      onFiles: function (ok, rejected) {
        PW.toast('收到 ' + ok.length + ' 个文件：' + (ok[0].name || '') +
          (rejected ? '（拒收 ' + rejected + ' 个）' : ''));
      }
    });
    if ($('#demoDrop')) $('#demoDrop').addEventListener('click', function () {
      PW.toast('把文件拖到窗口里：会盖上一层全屏提示');
    });
  }

  /* ---- 起手：当前页签与主滚动位置随程序记忆恢复 ---- */
  PW.bootPage({
    collect: function () {
      var main = $('main');
      return {
        tab: tabs ? tabs.current() : 'controls',
        scroll: main ? main.scrollTop : 0
      };
    },
    apply: function (st) {
      if (tabs && st && st.tab) tabs.show(st.tab, false);
      if (st && st.scroll && PW.mem) PW.mem.setScroll('main', st.scroll);
    }
  });
})();
