(function () {
  'use strict';
  var PW = window.PW, HB = window.Hollow;

  PW.mountSchemeGrid(document.getElementById('schemeGrid'));
  PW.mountAppearance(document.getElementById('appearanceRow'));
  HB.bindToggles(document);

  /* 当前读数：scheme 是字符串字段（apply() 同步），不是函数 */
  function paintCur() {
    var cur = PW.schemeCards.filter(function (s) { return s.id === PW.scheme })[0];
    document.getElementById('curScheme').textContent = '当前方案 ' + (cur ? cur.name : PW.scheme);
    document.getElementById('curMode').textContent = '当前档位 ' + PW.mode + '（偏好 ' + PW.appearance + '）';
  }
  paintCur();
  document.addEventListener('hollow-theme-change', paintCur);

  HB.bootPage();
})();
