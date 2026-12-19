/* shell 程序的路由声明（唯一实现见 hollow-routes.js）
 * 加一页 = 这里加一行 + 同目录放一个 html 文件（或去 example/web/ 抄一份改）。
 * 字段：id/url/html/nav/tool/name/gate/bare/home，含义见 docs/07-upgrade-plan.md §1.3。 */
(function (g) {
  'use strict';
  var DEFS = {
    routes: [
      { id: 'home', url: '/', html: 'index.html', nav: '', name: '外壳首页', gate: true, bare: true, home: true }
    ]
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = DEFS;
  else g.HOLLOW_ROUTE_DEFS = DEFS;
})(typeof window !== 'undefined' ? window : this);
