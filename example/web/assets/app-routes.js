/* example 程序的路由声明（唯一实现见共享的 /assets/hollow-routes.js）
 * 设置不占顶栏药丸：tool 非空会画到右上角齿轮（见 pages/nav.js）。 */
(function (g) {
  'use strict';
  var DEFS = {
    routes: [
      { id: 'index',    url: '/',         html: 'index.html',    nav: '总览', name: '总览',     gate: false, home: true },
      { id: 'gallery',  url: '/gallery',  html: 'gallery.html',  nav: '控件', name: '控件样例', gate: true },
      { id: 'motion',   url: '/motion',   html: 'motion.html',   nav: '动效', name: '动画样例', gate: true },
      { id: 'themes',   url: '/themes',   html: 'themes.html',   nav: '配色', name: '配色方案', gate: true },
      { id: 'blank',    url: '/blank',    html: 'blank.html',    nav: '空白', name: '空白页',   gate: true },
      { id: 'settings', url: '/settings', html: 'settings.html', nav: '', tool: '设置', name: '设置', gate: true }
    ]
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = DEFS;
  else g.HOLLOW_ROUTE_DEFS = DEFS;
})(typeof window !== 'undefined' ? window : this);
