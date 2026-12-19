/* shell 程序的路由声明（唯一实现见 hollow-routes.js）
 * 加一页 = 这里加一行 + 同目录放一个 html 文件。
 * 字段：id/url/html/nav/tool/name/gate/bare/home/optional；
 * optional 的页面不在盘上时，顶栏自动不画入口，套用空壳只需删掉该页文件。 */
(function (g) {
  'use strict';
  var DEFS = {
    routes: [
      { id: 'blank', url: '/', html: 'index.html', nav: '空白', name: '空白页', gate: false, home: true },
      { id: 'example', url: '/example', html: 'example.html', nav: '范例', name: '范例', gate: true, optional: true },
      { id: 'settings', url: '/settings', html: 'settings.html', tool: '设置', name: '设置', gate: true }
    ]
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = DEFS;
  else g.HOLLOW_ROUTE_DEFS = DEFS;
})(typeof window !== 'undefined' ? window : this);
