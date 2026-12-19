/* hollow-routes.js —— 页面清单的唯一实现（浏览器与 Node 共用）
 *
 * 各程序的 assets/app-routes.js 只写一份纯声明（routes 数组），这份文件把声明变成：
 *   page(pathname)  认页（文件名 / 最长地址前缀 / 回 home）
 *   home()          标了 home 的那一行（开屏页与站根 /）
 *   navItems(path)  顶栏药丸（nav 非空；optional 原样带出，由 nav.js 探测页面是否存在）
 *   toolItems(path) 顶栏右上角工具簇（tool 非空，如设置）
 *   memTables()     pw-state 用的 URL_OF / NAME_OF
 *   gatePages()     pixcheck 默认采样的页面（gate: true）
 *   schemes         配色方案 id 清单（hollow-boot / pixcheck / 宿主共用一份）
 *
 * 加载顺序：app-routes.js → 本文件 → hollow-boot.js → pw-state.js。
 * Node 侧：require 本文件拿 { create }，再 create(require('<app>/assets/app-routes.js'))。
 */
(function (g) {
  'use strict';

  var SCHEMES = ['native', 'everforest', 'rosepine', 'gruvbox', 'ayu', 'kanagawa',
                 'claude', 'catppuccin', 'nord', 'solarized', 'bamboo'];

  function baseOf(pathname) {
    var p = String(pathname || '');
    try { p = decodeURIComponent(p); } catch (e) { }
    var seg = p.split('/').pop() || '';
    return seg.replace(/\.html?$/i, '');
  }

  function create(defs) {
    var list = (defs && Array.isArray(defs.routes)) ? defs.routes.slice() : [];
    var schemes = (defs && Array.isArray(defs.schemes) && defs.schemes.length) ? defs.schemes.slice() : SCHEMES.slice();

    function home() {
      for (var i = 0; i < list.length; i++) if (list[i].home) return list[i];
      return list[0];
    }

    /* 认页：先看文件名（file:// 直开 example/web/gallery.html 也算），再看地址前缀，
       最长前缀优先，都对不上就算 home——与旧版 pageNow() 的兜底口径一致。 */
    function page(pathname) {
      var base = baseOf(pathname);
      var i;
      if (base && base !== 'index') {
        for (i = 0; i < list.length; i++) {
          if (String(list[i].html || '').replace(/\.html?$/i, '') === base) return list[i];
        }
      }
      var p = String(pathname || '/');
      var best = null;
      for (i = 0; i < list.length; i++) {
        var u = list[i].url;
        if (!u || u === '/') continue;
        if (p === u || p.indexOf(u + '/') === 0) {
          if (!best || u.length > best.url.length) best = list[i];
        }
      }
      return best || home();
    }

    function navItems(pathname) {
      var cur = page(pathname), out = [];
      for (var i = 0; i < list.length; i++) {
        if (!list[i].nav) continue;
        out.push({ url: list[i].url, label: list[i].nav, on: list[i].id === cur.id, id: list[i].id, optional: !!list[i].optional });
      }
      return out;
    }

    function toolItems(pathname) {
      var cur = page(pathname), out = [];
      for (var i = 0; i < list.length; i++) {
        if (!list[i].tool) continue;
        out.push({ url: list[i].url, label: list[i].tool, on: list[i].id === cur.id, id: list[i].id });
      }
      return out;
    }

    function memTables() {
      var urlOf = {}, nameOf = {};
      for (var i = 0; i < list.length; i++) {
        urlOf[list[i].id] = list[i].url;
        nameOf[list[i].id] = list[i].name || list[i].nav || list[i].id;
      }
      return { URL_OF: urlOf, NAME_OF: nameOf };
    }

    function gatePages() {
      var out = [];
      for (var i = 0; i < list.length; i++) if (list[i].gate) out.push(list[i].url);
      return out;
    }

    return {
      routes: list,
      schemes: schemes,
      page: page,
      home: home,
      navItems: navItems,
      toolItems: toolItems,
      memTables: memTables,
      gatePages: gatePages
    };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { create: create, SCHEMES: SCHEMES };
    return;
  }
  g.HollowRoutes = create(g.HOLLOW_ROUTE_DEFS || { routes: [] });
})(typeof window !== 'undefined' ? window : globalThis);
