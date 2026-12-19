/* 顶栏：分支药丸 + 右上角工具簇，全部从路由表（window.HollowRoutes）生成。
 *
 * 页面只留 <nav class="branchnav pseg" aria-label="页面"><span class="pill"></span></nav>，
 * 条目由 HollowRoutes.navItems() 生成；optional 页面先用 HEAD 探测是否存在，
 * 页面删掉后入口自动消失。跳转、药丸定位、键盘可达仍归 hollow-boot.js 与 art.js，
 * 它们只认 .branchnav .bn[data-nav] 这个形状。
 * 载入位置：</body> 前、页面脚本之前。 */
(function () {
  'use strict';
  var HR = window.HollowRoutes;
  if (!HR) return;

  var ICON = { settings: 'i-settings' };
  function ic(id) {
    return '<svg class="ic ic-sm" aria-hidden="true"><use href="#' + id + '"></use></svg>';
  }

  function mounted(item) {
    if (!item.optional) return Promise.resolve(true);
    if (typeof fetch !== 'function') return Promise.resolve(true);
    return fetch(item.url, { method: 'HEAD', cache: 'no-store' })
      .then(function (r) { return r.ok; }, function () { return false; });
  }

  function build() {
    var nav = document.querySelector('.branchnav');
    if (!nav || nav.getAttribute('data-navbuilt')) return;
    nav.setAttribute('data-navbuilt', '1');

    var items = HR.navItems(location.pathname);
    Promise.all(items.map(mounted)).then(function (keep) {
      for (var i = 0; i < items.length; i++) {
        if (!keep[i]) continue;
        var a = document.createElement('a');
        a.className = items[i].on ? 'bn on' : 'bn';
        a.setAttribute('data-nav', items[i].url);
        if (items[i].on) a.setAttribute('aria-current', 'page');
        a.textContent = items[i].label;
        nav.appendChild(a);
      }
      /* 条目是路由表异步生成的，落地后补上键盘可达与药丸定位 */
      if (window.PW && window.PW.navify) window.PW.navify();
      if (window.PW && window.PW.layoutPills) window.PW.layoutPills(false);

      var tools = HR.toolItems(location.pathname);
      if (!tools.length) return;
      var bar = nav.parentNode;
      var cluster = document.createElement('div');
      cluster.className = 'toolnav';
      for (var k = 0; k < tools.length; k++) {
        var t = tools[k];
        var b = document.createElement('button');
        b.type = 'button';
        b.className = t.on ? 'pbtn icon borderless on' : 'pbtn icon borderless';
        if (t.on) b.setAttribute('aria-current', 'page');
        b.setAttribute('data-goto', t.url);
        b.setAttribute('aria-label', t.label);
        b.title = t.label;
        b.innerHTML = ic(ICON[t.id] || 'i-sliders-horizontal');
        cluster.appendChild(b);
      }
      /* .branchnav 后面已经有一根 .grow 吸走剩余空间；工具簇自己 margin-left:auto 没用，
         插在 .grow 之后才停在右上角 */
      if (bar.lastElementChild && bar.lastElementChild.classList.contains('grow')) bar.appendChild(cluster);
      else bar.appendChild(cluster);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
