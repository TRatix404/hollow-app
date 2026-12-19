/* shell 程序的路由声明（唯一实现见 hollow-routes.js）
 * 加一页 = 这里加一行 + 同目录放一个 html 文件。
 * 字段：id/url/html/nav/tool/name/gate/bare/home，含义见 docs/05-extend.md。 */
(function (g) {
  'use strict';
  var DEFS = {
    routes: [
      { id: 'panels', url: '/', html: 'index.html', nav: '面板', name: '面板', gate: false, home: true },
      { id: 'controls', url: '/controls', html: 'controls.html', nav: '控件', name: '控件', gate: true },
      { id: 'blank', url: '/blank', html: 'blank.html', nav: '空白', name: '空白页', gate: false },
      { id: 'settings', url: '/settings', html: 'settings.html', nav: '', tool: '设置', name: '设置', gate: true }
    ]
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = DEFS;
  else g.HOLLOW_ROUTE_DEFS = DEFS;
})(typeof window !== 'undefined' ? window : this);
